import {
  BadRequestException,
  HttpStatus,
  ServiceUnavailableException,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  OrderStatus,
  PaymentKind,
  PaymentMethod,
  PaymentStatus,
} from '@prisma/client';
import * as crypto from 'crypto';
import {
  TURNSTILE_ACTION_TRACK,
  TURNSTILE_OPTIONS_KEY,
  TurnstileGuard,
} from '../../common/turnstile';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { EmailService } from '../email/email.service';
import { PaymentSessionTokenService } from '../payment/payment-session-token.service';
import { ReturnsService } from '../returns/returns.service';
import { TrackOrderRequestCodeDto, TrackOrderVerifyDto } from './dto';
import { OrderTrackingOtpService } from './order-tracking-otp.service';
import {
  ORDER_TRACK_OTP_COOLDOWN_SECONDS,
  ORDER_TRACK_OTP_DAILY_QUOTA,
  ORDER_TRACK_OTP_DAILY_QUOTA_TTL_SECONDS,
  ORDER_TRACK_OTP_MAX_ATTEMPTS,
  ORDER_TRACK_OTP_MIN_RESPONSE_MS,
  ORDER_TRACK_OTP_TTL_SECONDS,
  ORDER_TRACK_VERIFY_FAILED_MESSAGE,
} from './storefront.constants';
import { StorefrontController } from './storefront.controller';
import { STOREFRONT_TRACK_ORDER_SELECT } from './storefront.mappers';

describe('OrderTrackingOtpService (email OTP order tracking)', () => {
  const TEST_CUSTOMER_JWT_SECRET =
    'test-customer-jwt-secret-key-for-order-track-otp-32+';

  let service: OrderTrackingOtpService;
  let prisma: {
    order: { findFirst: jest.Mock };
    customer: { count: jest.Mock };
  };
  let redisStore: Map<string, string>;
  let redisTtls: Map<string, number>;
  let redisService: {
    isAvailable: jest.Mock;
    setIfNotExists: jest.Mock;
    get: jest.Mock;
    set: jest.Mock;
    del: jest.Mock;
    getJson: jest.Mock;
    setJson: jest.Mock;
    increment: jest.Mock;
    incrementWithExpire: jest.Mock;
    compareAndDelete: jest.Mock;
    expire: jest.Mock;
  };
  let emailService: { sendOrderTrackingOtp: jest.Mock };
  let returnsService: { getOrderReturnSummary: jest.Mock };
  let configService: { get: jest.Mock };
  let paymentSessionTokenService: { sign: jest.Mock };

  const computeExpectedLookupHash = (
    orderNumber: string,
    email: string,
    secret = TEST_CUSTOMER_JWT_SECRET,
  ): string => {
    const derivedKey = crypto
      .createHmac('sha256', secret)
      .update('order-track-otp:v1')
      .digest();
    return crypto
      .createHmac('sha256', derivedKey)
      .update(
        `key:${orderNumber.trim().toUpperCase()}|${email.trim().toLowerCase()}`,
      )
      .digest('hex');
  };

  const baseOrder = {
    id: 'ord-track-1',
    orderNumber: 'PM-20260824-14907',
    customerId: 'cust-track-1',
    status: OrderStatus.SHIPPED,
    paymentStatus: PaymentStatus.COMPLETED,
    totalAmount: 450,
    paidAmount: 450,
    reservationExpiresAt: null,
    cargoTrackingCode: 'TRK-99',
    cargoProvider: 'YURTICI',
    shippingAddress: { email: '  Ayse.Yilmaz@Example.COM  ' },
    customer: { id: 'cust-track-1', email: 'customer-alt@example.com' },
    payments: [
      {
        method: PaymentMethod.CREDIT_CARD,
        kind: PaymentKind.CHARGE,
        status: PaymentStatus.COMPLETED,
      },
    ],
    paymentAttempts: [],
    createdAt: new Date('2026-08-24T10:00:00.000Z'),
    items: [
      {
        variantId: 'var-1',
        quantity: 1,
        total: 450,
        variant: {
          size: 'M',
          color: 'Siyah',
          product: { name: 'Elbise', images: ['/img.jpg'] },
        },
      },
    ],
  };

  beforeEach(() => {
    redisStore = new Map<string, string>();
    redisTtls = new Map<string, number>();
    prisma = {
      order: {
        findFirst: jest.fn(),
      },
      customer: {
        count: jest.fn().mockResolvedValue(0),
      },
    };
    redisService = {
      isAvailable: jest.fn().mockReturnValue(true),
      setIfNotExists: jest.fn(
        async (key: string, value: string, ttlSeconds: number) => {
          if (redisStore.has(key)) return false;
          redisStore.set(key, value);
          redisTtls.set(key, ttlSeconds);
          return true;
        },
      ),
      get: jest.fn(async (key: string) => redisStore.get(key) ?? null),
      set: jest.fn(async (key: string, value: string, ttlSeconds?: number) => {
        redisStore.set(key, value);
        if (ttlSeconds !== undefined) redisTtls.set(key, ttlSeconds);
      }),
      del: jest.fn(async (key: string) => {
        redisStore.delete(key);
        redisTtls.delete(key);
      }),
      getJson: jest.fn(async (key: string) => {
        const raw = redisStore.get(key);
        return raw ? JSON.parse(raw) : null;
      }),
      setJson: jest.fn(
        async (key: string, value: unknown, ttlSeconds?: number) => {
          redisStore.set(key, JSON.stringify(value));
          if (ttlSeconds !== undefined) redisTtls.set(key, ttlSeconds);
        },
      ),
      increment: jest.fn(async (key: string) => {
        const next = Number(redisStore.get(key) ?? 0) + 1;
        redisStore.set(key, String(next));
        return next;
      }),
      incrementWithExpire: jest.fn(async (key: string, ttlSeconds: number) => {
        const next = Number(redisStore.get(key) ?? 0) + 1;
        redisStore.set(key, String(next));
        if (next === 1 || !redisTtls.has(key)) {
          redisTtls.set(key, ttlSeconds);
        }
        return next;
      }),
      compareAndDelete: jest.fn(
        async (key: string, expectedValue: string, extraDeleteKey?: string) => {
          const current = redisStore.get(key);
          if (!current || current !== expectedValue) {
            return false;
          }
          redisStore.delete(key);
          redisTtls.delete(key);
          if (extraDeleteKey) {
            redisStore.delete(extraDeleteKey);
            redisTtls.delete(extraDeleteKey);
          }
          return true;
        },
      ),
      expire: jest.fn().mockResolvedValue(undefined),
    };
    emailService = {
      sendOrderTrackingOtp: jest.fn().mockResolvedValue(true),
    };
    returnsService = {
      getOrderReturnSummary: jest
        .fn()
        .mockResolvedValue({ totalReturnableQuantity: 1, returns: [] }),
    };
    configService = {
      get: jest.fn((key: string) => {
        if (key === 'app.nodeEnv') return 'test';
        if (key === 'app.customerJwtSecret') return TEST_CUSTOMER_JWT_SECRET;
        return undefined;
      }),
    };
    paymentSessionTokenService = {
      sign: jest.fn((orderId: string) => `fresh-ps-token:${orderId}`),
    };

    service = new OrderTrackingOtpService(
      prisma as unknown as PrismaService,
      redisService as unknown as RedisService,
      emailService as unknown as EmailService,
      returnsService as unknown as ReturnsService,
      configService as unknown as ConfigService,
      paymentSessionTokenService as unknown as PaymentSessionTokenService,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('constants', () => {
    it('sets constant-time floor to 200ms and daily quota to 5 per 24h', () => {
      expect(ORDER_TRACK_OTP_MIN_RESPONSE_MS).toBe(200);
      expect(ORDER_TRACK_OTP_DAILY_QUOTA).toBe(5);
      expect(ORDER_TRACK_OTP_DAILY_QUOTA_TTL_SECONDS).toBe(24 * 60 * 60);
    });
  });

  describe('requestCode', () => {
    it('throws 503 BEFORE any DB lookup or input matching when Redis is unavailable', async () => {
      redisService.isAvailable.mockReturnValue(false);

      await expect(
        service.requestCode('PM-20260824-99999', 'unknown@example.com'),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);

      expect(prisma.order.findFirst).not.toHaveBeenCalled();
      expect(emailService.sendOrderTrackingOtp).not.toHaveBeenCalled();
    });

    it('always returns { ok: true } without sending email when order is missing or email does not match', async () => {
      prisma.order.findFirst.mockResolvedValueOnce(null);
      await expect(
        service.requestCode('PM-20260824-99999', 'unknown@example.com'),
      ).resolves.toEqual({ ok: true });

      prisma.order.findFirst.mockResolvedValueOnce(baseOrder);
      await expect(
        service.requestCode('PM-20260824-14907', 'other@example.com'),
      ).resolves.toEqual({ ok: true });

      expect(redisService.setJson).not.toHaveBeenCalled();
      expect(emailService.sendOrderTrackingOtp).not.toHaveBeenCalled();
    });

    it('keys OTP by HMAC(orderNumber|email), hashes code with server-secret HMAC-SHA256 (not plain SHA-256), and sends email', async () => {
      prisma.order.findFirst.mockResolvedValueOnce(baseOrder);

      const res = await service.requestCode(
        '  pm-20260824-14907 ',
        '  AYSE.YILMAZ@EXAMPLE.COM ',
      );
      expect(res).toEqual({ ok: true });

      const expectedLookupHash = computeExpectedLookupHash(
        'PM-20260824-14907',
        'ayse.yilmaz@example.com',
      );
      const expectedOtpKey = `order:track:otp:${expectedLookupHash}`;
      const expectedAttemptsKey = `order:track:otp:attempts:${expectedLookupHash}`;

      expect(redisService.setIfNotExists).toHaveBeenCalledWith(
        'order:track:otp:cooldown:ord-track-1',
        '1',
        ORDER_TRACK_OTP_COOLDOWN_SECONDS,
      );
      expect(redisService.setJson).toHaveBeenCalledWith(
        expectedOtpKey,
        {
          codeHash: expect.any(String),
          email: 'ayse.yilmaz@example.com',
          orderNumber: 'PM-20260824-14907',
        },
        ORDER_TRACK_OTP_TTL_SECONDS,
      );

      expect(emailService.sendOrderTrackingOtp).toHaveBeenCalledWith(
        'ayse.yilmaz@example.com',
        {
          orderNumber: 'PM-20260824-14907',
          code: expect.stringMatching(/^\d{6}$/),
          ttlMinutes: 10,
        },
      );

      const sentCode = emailService.sendOrderTrackingOtp.mock.calls[0][1]
        .code as string;
      const storedPayload = JSON.parse(redisStore.get(expectedOtpKey)!);
      const plainSha256 = crypto
        .createHash('sha256')
        .update(`ord-track-1:ayse.yilmaz@example.com:${sentCode}`)
        .digest('hex');

      expect(storedPayload.codeHash).not.toContain(sentCode);
      expect(storedPayload.codeHash).not.toBe(plainSha256);
      expect(storedPayload.codeHash).toHaveLength(64);
      expect(redisService.del).toHaveBeenCalledWith(expectedAttemptsKey);
    });

    it('matches customer.email when shippingAddress has a different or missing email', async () => {
      prisma.order.findFirst.mockResolvedValueOnce({
        ...baseOrder,
        shippingAddress: { email: 'recipient@example.com' },
        customer: { id: 'cust-track-1', email: 'Owner@Example.com' },
      });

      await expect(
        service.requestCode('PM-20260824-14907', 'owner@example.com'),
      ).resolves.toEqual({ ok: true });

      expect(emailService.sendOrderTrackingOtp).toHaveBeenCalledWith(
        'owner@example.com',
        {
          orderNumber: 'PM-20260824-14907',
          code: expect.stringMatching(/^\d{6}$/),
          ttlMinutes: 10,
        },
      );
    });

    it('enforces 60s per-order resend cooldown without consuming daily quota or overwriting active OTP', async () => {
      prisma.order.findFirst.mockResolvedValue(baseOrder);

      await expect(
        service.requestCode('PM-20260824-14907', 'ayse.yilmaz@example.com'),
      ).resolves.toEqual({ ok: true });

      const lookupHash = computeExpectedLookupHash(
        'PM-20260824-14907',
        'ayse.yilmaz@example.com',
      );
      const firstStored = redisStore.get(`order:track:otp:${lookupHash}`);

      // Second call within 60s cooldown
      await expect(
        service.requestCode('PM-20260824-14907', 'ayse.yilmaz@example.com'),
      ).resolves.toEqual({ ok: true });

      expect(emailService.sendOrderTrackingOtp).toHaveBeenCalledTimes(1);
      expect(redisStore.get(`order:track:otp:${lookupHash}`)).toBe(firstStored);
      expect(redisStore.get('order:track:otp:daily:order:ord-track-1')).toBe(
        '1',
      );
    });

    it('enforces max 5 codes per order and per orderNumber|email key per 24h, silently returning { ok: true } beyond quota', async () => {
      prisma.order.findFirst.mockResolvedValue(baseOrder);

      // Send 3 codes to shippingAddress.email and 2 codes to customer.email -> total 5 for the order
      for (let i = 0; i < 3; i += 1) {
        redisStore.delete('order:track:otp:cooldown:ord-track-1');
        await expect(
          service.requestCode('PM-20260824-14907', 'ayse.yilmaz@example.com'),
        ).resolves.toEqual({ ok: true });
      }
      for (let i = 0; i < 2; i += 1) {
        redisStore.delete('order:track:otp:cooldown:ord-track-1');
        await expect(
          service.requestCode('PM-20260824-14907', 'customer-alt@example.com'),
        ).resolves.toEqual({ ok: true });
      }

      expect(emailService.sendOrderTrackingOtp).toHaveBeenCalledTimes(
        ORDER_TRACK_OTP_DAILY_QUOTA,
      );
      expect(redisTtls.get('order:track:otp:daily:order:ord-track-1')).toBe(
        ORDER_TRACK_OTP_DAILY_QUOTA_TTL_SECONDS,
      );

      // 6th request after cooldown expires -> returns { ok: true } but sends nothing
      redisStore.delete('order:track:otp:cooldown:ord-track-1');
      await expect(
        service.requestCode('PM-20260824-14907', 'ayse.yilmaz@example.com'),
      ).resolves.toEqual({ ok: true });

      expect(emailService.sendOrderTrackingOtp).toHaveBeenCalledTimes(
        ORDER_TRACK_OTP_DAILY_QUOTA,
      );
    });
  });

  describe('verifyCode', () => {
    it('throws 503 BEFORE any DB lookup or input validation when Redis is unavailable', async () => {
      redisService.isAvailable.mockReturnValue(false);

      await expect(
        service.verifyCode(
          'PM-20260824-14907',
          'ayse.yilmaz@example.com',
          'abc',
        ),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);

      expect(prisma.order.findFirst).not.toHaveBeenCalled();
    });

    it('checks OTP in Redis WITHOUT querying DB first; rejects missing/wrong/malformed code with zero DB queries', async () => {
      // Missing OTP in Redis -> 0 DB calls
      await expect(
        service.verifyCode('PM-20260824-99999', 'nobody@example.com', '123456'),
      ).rejects.toThrow(
        new BadRequestException(ORDER_TRACK_VERIFY_FAILED_MESSAGE),
      );
      expect(prisma.order.findFirst).not.toHaveBeenCalled();

      // Malformed code -> 0 DB calls
      await expect(
        service.verifyCode(
          'PM-20260824-14907',
          'ayse.yilmaz@example.com',
          'abc',
        ),
      ).rejects.toThrow(
        new BadRequestException(ORDER_TRACK_VERIFY_FAILED_MESSAGE),
      );
      expect(prisma.order.findFirst).not.toHaveBeenCalled();

      // Issue valid code, then attempt wrong code -> 0 DB calls during verify
      prisma.order.findFirst.mockResolvedValueOnce(baseOrder);
      await service.requestCode('PM-20260824-14907', 'ayse.yilmaz@example.com');
      const sentCode = emailService.sendOrderTrackingOtp.mock.calls[0][1]
        .code as string;
      const wrongCode = sentCode === '000000' ? '111111' : '000000';
      prisma.order.findFirst.mockClear();

      await expect(
        service.verifyCode(
          'PM-20260824-14907',
          'ayse.yilmaz@example.com',
          wrongCode,
        ),
      ).rejects.toThrow(
        new BadRequestException(ORDER_TRACK_VERIFY_FAILED_MESSAGE),
      );
      expect(prisma.order.findFirst).not.toHaveBeenCalled();
    });

    it('verifies valid code, consumes it atomically (single-use even concurrently), loads order & re-checks email', async () => {
      prisma.order.findFirst.mockResolvedValue({
        ...baseOrder,
        userId: 'staff-secret',
        notes: 'internal-note',
        barcodeValue: 'BC-1',
      });

      await service.requestCode('PM-20260824-14907', 'ayse.yilmaz@example.com');
      const sentCode = emailService.sendOrderTrackingOtp.mock.calls[0][1]
        .code as string;
      prisma.order.findFirst.mockClear();

      // Concurrent verification with the exact same valid code: only ONE may succeed
      const [r1, r2] = await Promise.allSettled([
        service.verifyCode(
          'pm-20260824-14907',
          '  Ayse.Yilmaz@Example.COM ',
          sentCode,
        ),
        service.verifyCode(
          'pm-20260824-14907',
          '  Ayse.Yilmaz@Example.COM ',
          sentCode,
        ),
      ]);

      const fulfilled = [r1, r2].filter((r) => r.status === 'fulfilled');
      const rejected = [r1, r2].filter((r) => r.status === 'rejected');
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);

      const tracked = (fulfilled[0] as PromiseFulfilledResult<any>).value;
      expect(prisma.order.findFirst).toHaveBeenCalledTimes(1);
      expect(prisma.order.findFirst).toHaveBeenLastCalledWith({
        where: { orderNumber: 'PM-20260824-14907' },
        select: STOREFRONT_TRACK_ORDER_SELECT,
      });
      expect(tracked.orderNumber).toBe('PM-20260824-14907');
      expect(tracked.trackingNumber).toBe('TRK-99');
      expect(tracked).not.toHaveProperty('shippingAddress');
      expect(tracked).not.toHaveProperty('customer');
      expect(tracked).not.toHaveProperty('userId');
      expect(tracked).not.toHaveProperty('notes');
      expect(tracked).not.toHaveProperty('paymentSessionToken');

      const lookupHash = computeExpectedLookupHash(
        'PM-20260824-14907',
        'ayse.yilmaz@example.com',
      );
      expect(redisStore.has(`order:track:otp:${lookupHash}`)).toBe(false);
    });

    it('increments attempts atomically BEFORE comparing and rejects without comparing when attempts > 5', async () => {
      prisma.order.findFirst.mockResolvedValue(baseOrder);

      await service.requestCode('PM-20260824-14907', 'ayse.yilmaz@example.com');
      const sentCode = emailService.sendOrderTrackingOtp.mock.calls[0][1]
        .code as string;
      const wrongCode = sentCode === '000000' ? '111111' : '000000';
      const lookupHash = computeExpectedLookupHash(
        'PM-20260824-14907',
        'ayse.yilmaz@example.com',
      );
      const otpKey = `order:track:otp:${lookupHash}`;
      const attemptsKey = `order:track:otp:attempts:${lookupHash}`;

      for (let i = 1; i <= ORDER_TRACK_OTP_MAX_ATTEMPTS; i += 1) {
        await expect(
          service.verifyCode(
            'PM-20260824-14907',
            'ayse.yilmaz@example.com',
            wrongCode,
          ),
        ).rejects.toThrow(
          new BadRequestException(ORDER_TRACK_VERIFY_FAILED_MESSAGE),
        );
      }

      expect(redisTtls.get(attemptsKey)).toBe(ORDER_TRACK_OTP_TTL_SECONDS);
      expect(redisStore.has(otpKey)).toBe(false);

      // Even if a code were still present on attempt 6, attempts > 5 deletes it WITHOUT reading/comparing
      redisStore.set(
        otpKey,
        JSON.stringify({
          codeHash: 'x',
          email: 'ayse.yilmaz@example.com',
          orderNumber: 'PM-20260824-14907',
        }),
      );
      redisService.get.mockClear();

      await expect(
        service.verifyCode(
          'PM-20260824-14907',
          'ayse.yilmaz@example.com',
          sentCode,
        ),
      ).rejects.toThrow(
        new BadRequestException(ORDER_TRACK_VERIFY_FAILED_MESSAGE),
      );

      expect(redisService.get).not.toHaveBeenCalled();
      expect(redisStore.has(otpKey)).toBe(false);
    });

    it('applies constant-time floor to verifyCode outcomes outside test env', async () => {
      const prodConfig = {
        get: jest.fn((key: string) => {
          if (key === 'app.nodeEnv') return 'production';
          if (key === 'app.customerJwtSecret') return TEST_CUSTOMER_JWT_SECRET;
          return undefined;
        }),
      };
      const prodService = new OrderTrackingOtpService(
        prisma as unknown as PrismaService,
        redisService as unknown as RedisService,
        emailService as unknown as EmailService,
        returnsService as unknown as ReturnsService,
        prodConfig as unknown as ConfigService,
        paymentSessionTokenService as unknown as PaymentSessionTokenService,
      );

      const timeoutSpy = jest.spyOn(global, 'setTimeout').mockImplementation(((
        cb: () => void,
      ) => {
        cb();
        return 0 as unknown as NodeJS.Timeout;
      }) as typeof setTimeout);

      await expect(
        prodService.verifyCode(
          'PM-20260824-14907',
          'ayse.yilmaz@example.com',
          '000000',
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(timeoutSpy).toHaveBeenCalledWith(
        expect.any(Function),
        expect.any(Number),
      );
      const delayMs = timeoutSpy.mock.calls[0][1] as number;
      expect(delayMs).toBeGreaterThan(0);
      expect(delayMs).toBeLessThanOrEqual(ORDER_TRACK_OTP_MIN_RESPONSE_MS);
    });

    it('includes a fresh paymentSessionToken on verify ONLY for unpaid/pending guest card orders with non-expired reservation', async () => {
      const futureReservation = new Date(Date.now() + 60 * 60_000);
      const pendingGuestCardOrder = {
        ...baseOrder,
        id: 'ord-guest-resume-1',
        customerId: 'guest-cust-1',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        paidAmount: 0,
        reservationExpiresAt: futureReservation,
        payments: [
          {
            method: PaymentMethod.CREDIT_CARD,
            kind: PaymentKind.CHARGE,
            status: PaymentStatus.PENDING,
          },
        ],
      };

      // 1) Eligible guest unpaid pending card order with unexpired reservation -> returns paymentSessionToken
      prisma.order.findFirst.mockResolvedValue(pendingGuestCardOrder);
      prisma.customer.count.mockResolvedValueOnce(1);

      await service.requestCode('PM-20260824-14907', 'ayse.yilmaz@example.com');
      const code1 = emailService.sendOrderTrackingOtp.mock.calls[0][1]
        .code as string;

      const res1 = await service.verifyCode(
        'PM-20260824-14907',
        'ayse.yilmaz@example.com',
        code1,
      );
      expect(res1.paymentSessionToken).toBe(
        'fresh-ps-token:ord-guest-resume-1',
      );
      expect(prisma.customer.count).toHaveBeenCalledWith({
        where: {
          id: 'guest-cust-1',
          password: null,
          googleId: null,
        },
      });
      expect(paymentSessionTokenService.sign).toHaveBeenCalledWith(
        'ord-guest-resume-1',
      );

      // 2) Registered customer (count === 0 for password:null, googleId:null) -> NO paymentSessionToken
      redisStore.clear();
      paymentSessionTokenService.sign.mockClear();
      prisma.customer.count.mockResolvedValueOnce(0);

      await service.requestCode('PM-20260824-14907', 'ayse.yilmaz@example.com');
      const code2 = emailService.sendOrderTrackingOtp.mock.calls[1][1]
        .code as string;
      const res2 = await service.verifyCode(
        'PM-20260824-14907',
        'ayse.yilmaz@example.com',
        code2,
      );
      expect(res2).not.toHaveProperty('paymentSessionToken');
      expect(paymentSessionTokenService.sign).not.toHaveBeenCalled();

      // 3) Expired reservation -> NO paymentSessionToken
      redisStore.clear();
      prisma.order.findFirst.mockResolvedValue({
        ...pendingGuestCardOrder,
        reservationExpiresAt: new Date(Date.now() - 60_000),
      });
      await service.requestCode('PM-20260824-14907', 'ayse.yilmaz@example.com');
      const code3 = emailService.sendOrderTrackingOtp.mock.calls[2][1]
        .code as string;
      const res3 = await service.verifyCode(
        'PM-20260824-14907',
        'ayse.yilmaz@example.com',
        code3,
      );
      expect(res3).not.toHaveProperty('paymentSessionToken');

      // 4) Non-card payment method (CASH) -> NO paymentSessionToken
      redisStore.clear();
      prisma.order.findFirst.mockResolvedValue({
        ...pendingGuestCardOrder,
        payments: [
          {
            method: PaymentMethod.CASH,
            kind: PaymentKind.CHARGE,
            status: PaymentStatus.PENDING,
          },
        ],
      });
      await service.requestCode('PM-20260824-14907', 'ayse.yilmaz@example.com');
      const code4 = emailService.sendOrderTrackingOtp.mock.calls[3][1]
        .code as string;
      const res4 = await service.verifyCode(
        'PM-20260824-14907',
        'ayse.yilmaz@example.com',
        code4,
      );
      expect(res4).not.toHaveProperty('paymentSessionToken');
    });
  });

  describe('DTOs & Controller metadata', () => {
    it('validates TrackOrderRequestCodeDto and TrackOrderVerifyDto strictly', async () => {
      const pipe = new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      });

      const validReq = await pipe.transform(
        {
          orderNumber: ' pm-20260824-14907 ',
          email: '  test@example.com ',
          turnstileToken: 'cf-token',
        },
        { type: 'body', metatype: TrackOrderRequestCodeDto },
      );
      expect(validReq.orderNumber).toBe('PM-20260824-14907');
      expect(validReq.email).toBe('test@example.com');

      await expect(
        pipe.transform(
          { orderNumber: 'BAD-123', email: 'test@example.com' },
          { type: 'body', metatype: TrackOrderRequestCodeDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        pipe.transform(
          { orderNumber: 'PM-20260824-14907', email: 'not-an-email' },
          { type: 'body', metatype: TrackOrderRequestCodeDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      const validVerify = await pipe.transform(
        {
          orderNumber: 'pm-20260824-14907',
          email: 'test@example.com',
          code: ' 042819 ',
        },
        { type: 'body', metatype: TrackOrderVerifyDto },
      );
      expect(validVerify.code).toBe('042819');

      await expect(
        pipe.transform(
          {
            orderNumber: 'PM-20260824-14907',
            email: 'test@example.com',
            code: '12345',
          },
          { type: 'body', metatype: TrackOrderVerifyDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('applies TurnstileGuard with action="track" and throttle metadata to track OTP endpoints and removes old phone track endpoint', () => {
      expect(
        (StorefrontController.prototype as unknown as Record<string, unknown>)
          .trackOrder,
      ).toBeUndefined();

      const requestHandler =
        StorefrontController.prototype.requestOrderTrackCode;
      expect(
        Reflect.getMetadata('THROTTLER:LIMITdefault', requestHandler),
      ).toBe(5);
      expect(Reflect.getMetadata('THROTTLER:TTLdefault', requestHandler)).toBe(
        60000,
      );
      expect(Reflect.getMetadata('__httpCode__', requestHandler)).toBe(
        HttpStatus.OK,
      );
      const requestGuards = Reflect.getMetadata('__guards__', requestHandler);
      expect(requestGuards).toEqual(expect.arrayContaining([TurnstileGuard]));
      expect(
        Reflect.getMetadata(TURNSTILE_OPTIONS_KEY, requestHandler),
      ).toEqual({
        action: TURNSTILE_ACTION_TRACK,
      });

      const verifyHandler = StorefrontController.prototype.verifyOrderTrackCode;
      expect(Reflect.getMetadata('THROTTLER:LIMITdefault', verifyHandler)).toBe(
        10,
      );
      expect(Reflect.getMetadata('THROTTLER:TTLdefault', verifyHandler)).toBe(
        60000,
      );
      expect(Reflect.getMetadata('__httpCode__', verifyHandler)).toBe(
        HttpStatus.OK,
      );
    });
  });
});
