import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OrderStatus, PaymentMethod, PaymentStatus } from '@prisma/client';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { normalizeEmail, toCents } from '../../common/utils';
import { EmailService } from '../email/email.service';
import { PaymentSessionTokenService } from '../payment/payment-session-token.service';
import { ReturnsService } from '../returns/returns.service';
import {
  ORDER_TRACK_OTP_COOLDOWN_SECONDS,
  ORDER_TRACK_OTP_DAILY_QUOTA,
  ORDER_TRACK_OTP_DAILY_QUOTA_TTL_SECONDS,
  ORDER_TRACK_OTP_MAX_ATTEMPTS,
  ORDER_TRACK_OTP_MIN_RESPONSE_MS,
  ORDER_TRACK_OTP_TTL_SECONDS,
  ORDER_TRACK_SERVICE_UNAVAILABLE_MESSAGE,
  ORDER_TRACK_VERIFY_FAILED_MESSAGE,
} from './storefront.constants';
import {
  STOREFRONT_TRACK_ORDER_SELECT,
  resolveOrderPaymentMethod,
  toTrackedOrder,
} from './storefront.mappers';

interface StoredTrackOtpPayload {
  codeHash: string;
  email: string;
  orderNumber: string;
}

const SIX_DIGIT_OTP_REGEX = /^\d{6}$/;
const ORDER_TRACK_OTP_HMAC_DOMAIN = 'order-track-otp:v1';

@Injectable()
export class OrderTrackingOtpService {
  private readonly logger = new Logger(OrderTrackingOtpService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
    private readonly emailService: EmailService,
    private readonly returnsService: ReturnsService,
    private readonly configService: ConfigService,
    private readonly paymentSessionTokenService: PaymentSessionTokenService,
  ) {}

  private deriveHmacKey(): Buffer {
    const baseSecret =
      this.configService.get<string>('app.customerJwtSecret') ||
      this.configService.get<string>('CUSTOMER_JWT_SECRET');
    if (!baseSecret) {
      throw new Error('CUSTOMER_JWT_SECRET yapılandırılmamış');
    }
    return crypto
      .createHmac('sha256', baseSecret)
      .update(ORDER_TRACK_OTP_HMAC_DOMAIN)
      .digest();
  }

  private buildLookupKeyHash(
    normalizedOrderNumber: string,
    normalizedEmail: string,
  ): string {
    return crypto
      .createHmac('sha256', this.deriveHmacKey())
      .update(`key:${normalizedOrderNumber}|${normalizedEmail}`)
      .digest('hex');
  }

  private buildOtpKey(lookupHash: string): string {
    return `order:track:otp:${lookupHash}`;
  }

  private buildAttemptsKey(lookupHash: string): string {
    return `order:track:otp:attempts:${lookupHash}`;
  }

  private buildCooldownKey(orderId: string): string {
    return `order:track:otp:cooldown:${orderId}`;
  }

  private buildOrderDailyQuotaKey(orderId: string): string {
    return `order:track:otp:daily:order:${orderId}`;
  }

  private buildLookupDailyQuotaKey(lookupHash: string): string {
    return `order:track:otp:daily:key:${lookupHash}`;
  }

  private hashOtp(
    normalizedOrderNumber: string,
    normalizedEmail: string,
    code: string,
  ): string {
    return crypto
      .createHmac('sha256', this.deriveHmacKey())
      .update(`code:${normalizedOrderNumber}|${normalizedEmail}|${code}`)
      .digest('hex');
  }

  private timingSafeEqualHex(a: string, b: string): boolean {
    if (a.length !== b.length || a.length === 0 || a.length % 2 !== 0) {
      return false;
    }
    const bufA = Buffer.from(a, 'hex');
    const bufB = Buffer.from(b, 'hex');
    if (bufA.length !== bufB.length) {
      return false;
    }
    return crypto.timingSafeEqual(bufA, bufB);
  }

  private isRedisReady(): boolean {
    if (!this.redisService) {
      return false;
    }
    if (typeof this.redisService.isAvailable === 'function') {
      return this.redisService.isAvailable();
    }
    return true;
  }

  private assertRedisReady(): void {
    if (!this.isRedisReady()) {
      throw new ServiceUnavailableException(
        ORDER_TRACK_SERVICE_UNAVAILABLE_MESSAGE,
      );
    }
  }

  private extractShippingEmail(shippingAddress: unknown): string | null {
    if (
      !shippingAddress ||
      typeof shippingAddress !== 'object' ||
      Array.isArray(shippingAddress)
    ) {
      return null;
    }
    const rawEmail = (shippingAddress as Record<string, unknown>).email;
    return typeof rawEmail === 'string' ? normalizeEmail(rawEmail) : null;
  }

  private doesOrderMatchEmail(
    order: {
      shippingAddress?: unknown;
      customer?: { email?: string | null } | null;
    },
    normalizedInputEmail: string,
  ): boolean {
    const shippingEmail = this.extractShippingEmail(order.shippingAddress);
    const customerEmail = normalizeEmail(order.customer?.email);

    return (
      (shippingEmail !== null && shippingEmail === normalizedInputEmail) ||
      (customerEmail !== null && customerEmail === normalizedInputEmail)
    );
  }

  private getMinResponseMs(): number {
    const nodeEnv =
      this.configService?.get<string>('app.nodeEnv') ??
      this.configService?.get<string>('NODE_ENV') ??
      process.env.NODE_ENV;
    return nodeEnv === 'test' ? 0 : ORDER_TRACK_OTP_MIN_RESPONSE_MS;
  }

  private async ensureConstantTiming(startedAt: number): Promise<void> {
    const minMs = this.getMinResponseMs();
    if (minMs <= 0) {
      return;
    }
    const elapsed = Date.now() - startedAt;
    const remaining = minMs - elapsed;
    if (remaining > 0) {
      await new Promise((resolve) => setTimeout(resolve, remaining));
    }
  }

  private parseStoredPayload(raw: string | null): StoredTrackOtpPayload | null {
    if (!raw) {
      return null;
    }
    try {
      const parsed = JSON.parse(raw) as Partial<StoredTrackOtpPayload>;
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        typeof parsed.codeHash !== 'string' ||
        typeof parsed.email !== 'string' ||
        typeof parsed.orderNumber !== 'string'
      ) {
        return null;
      }
      return {
        codeHash: parsed.codeHash,
        email: parsed.email,
        orderNumber: parsed.orderNumber,
      };
    } catch {
      return null;
    }
  }

  private async maybeSignGuestPaymentSessionToken(order: {
    id: string;
    customerId?: string | null;
    customer?: { id?: string | null } | null;
    status: unknown;
    paymentStatus: unknown;
    paidAmount?: unknown;
    reservationExpiresAt?: Date | string | null;
    payments?: Array<{
      method?: unknown;
      kind?: unknown;
      status?: unknown;
    }>;
    paymentAttempts?: Array<{
      status?: unknown;
      expiresAt?: Date | string | null;
      createdAt?: Date | string | null;
    }>;
  }): Promise<string | undefined> {
    if (
      order.status !== OrderStatus.PENDING ||
      order.paymentStatus !== PaymentStatus.PENDING
    ) {
      return undefined;
    }

    if (toCents(Number(order.paidAmount ?? 0)) !== 0) {
      return undefined;
    }

    if (!order.reservationExpiresAt) {
      return undefined;
    }
    const reservationExpiresMs = new Date(order.reservationExpiresAt).getTime();
    if (
      Number.isNaN(reservationExpiresMs) ||
      reservationExpiresMs <= Date.now()
    ) {
      return undefined;
    }

    if (resolveOrderPaymentMethod(order) !== PaymentMethod.CREDIT_CARD) {
      return undefined;
    }

    const customerId = order.customerId ?? order.customer?.id ?? null;
    if (!customerId) {
      return undefined;
    }

    const guestCount = await this.prisma.customer.count({
      where: {
        id: customerId,
        password: null,
        googleId: null,
      },
    });
    if (guestCount !== 1) {
      return undefined;
    }

    return this.paymentSessionTokenService.sign(order.id);
  }

  private dispatchOtpEmailInBackground(
    to: string,
    orderNumber: string,
    code: string,
  ): void {
    const ttlMinutes = Math.round(ORDER_TRACK_OTP_TTL_SECONDS / 60);
    // SMTP ağ gecikmesini yanıt süresinden ayırmak için e-posta gönderimini
    // yanıtı bekletmeden başlat; hatalar yakalanıp loglanır.
    try {
      const sendPromise = this.emailService.sendOrderTrackingOtp(to, {
        orderNumber,
        code,
        ttlMinutes,
      });
      void Promise.resolve(sendPromise)
        .then((sent) => {
          if (!sent) {
            this.logger.warn(
              `Sipariş takip OTP e-postası gönderilemedi (orderNumber=${orderNumber})`,
            );
          }
        })
        .catch((error: unknown) => {
          this.logger.error(
            `Sipariş takip OTP e-postası gönderilirken hata oluştu (orderNumber=${orderNumber}): ${
              error instanceof Error ? error.message : String(error)
            }`,
          );
        });
    } catch (error: unknown) {
      this.logger.error(
        `Sipariş takip OTP e-postası gönderilirken hata oluştu (orderNumber=${orderNumber}): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  /**
   * Sipariş takibi için tek kullanımlık 6 haneli e-posta doğrulama kodu ister.
   * Redis erişilemezse herhangi bir eşleştirme yapmadan 503 döner.
   * Aksi durumda sipariş/e-posta varlığını sızdırmamak için her durumda `{ ok: true }` döner.
   */
  async requestCode(orderNumber: string, email: string): Promise<{ ok: true }> {
    const startedAt = Date.now();
    try {
      this.assertRedisReady();

      const normalizedOrderNumber = orderNumber.trim().toUpperCase();
      const normalizedEmail = normalizeEmail(email);

      if (!normalizedOrderNumber || !normalizedEmail) {
        return { ok: true };
      }

      const order = await this.prisma.order.findFirst({
        where: { orderNumber: normalizedOrderNumber },
        select: {
          id: true,
          orderNumber: true,
          shippingAddress: true,
          customer: {
            select: { email: true },
          },
        },
      });

      if (!order || !this.doesOrderMatchEmail(order, normalizedEmail)) {
        return { ok: true };
      }

      const cooldownKey = this.buildCooldownKey(order.id);
      const acquiredCooldown = await this.redisService.setIfNotExists(
        cooldownKey,
        '1',
        ORDER_TRACK_OTP_COOLDOWN_SECONDS,
      );
      if (!acquiredCooldown) {
        return { ok: true };
      }

      const lookupHash = this.buildLookupKeyHash(
        normalizedOrderNumber,
        normalizedEmail,
      );
      const [orderDailyCount, keyDailyCount] = await Promise.all([
        this.redisService.incrementWithExpire(
          this.buildOrderDailyQuotaKey(order.id),
          ORDER_TRACK_OTP_DAILY_QUOTA_TTL_SECONDS,
        ),
        this.redisService.incrementWithExpire(
          this.buildLookupDailyQuotaKey(lookupHash),
          ORDER_TRACK_OTP_DAILY_QUOTA_TTL_SECONDS,
        ),
      ]);

      if (
        orderDailyCount > ORDER_TRACK_OTP_DAILY_QUOTA ||
        keyDailyCount > ORDER_TRACK_OTP_DAILY_QUOTA
      ) {
        return { ok: true };
      }

      const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
      const codeHash = this.hashOtp(
        normalizedOrderNumber,
        normalizedEmail,
        code,
      );

      const otpKey = this.buildOtpKey(lookupHash);
      const attemptsKey = this.buildAttemptsKey(lookupHash);

      await this.redisService.setJson<StoredTrackOtpPayload>(
        otpKey,
        {
          codeHash,
          email: normalizedEmail,
          orderNumber: normalizedOrderNumber,
        },
        ORDER_TRACK_OTP_TTL_SECONDS,
      );
      await this.redisService.del(attemptsKey);

      this.dispatchOtpEmailInBackground(
        normalizedEmail,
        order.orderNumber,
        code,
      );

      return { ok: true };
    } catch (error: unknown) {
      if (error instanceof ServiceUnavailableException) {
        throw error;
      }
      this.logger.error(
        `Sipariş takip OTP isteği işlenirken hata oluştu: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return { ok: true };
    } finally {
      await this.ensureConstantTiming(startedAt);
    }
  }

  /**
   * 6 haneli e-posta doğrulama kodunu DB sorgusu yapmadan önce Redis'teki HMAC anahtarı
   * üzerinden atomik deneme sayacı ve sabit zamanlı karşılaştırma ile doğrular.
   * Başarıda kodu atomik olarak tüketir ve sipariş takip görünümünü döner.
   */
  async verifyCode(orderNumber: string, email: string, code: string) {
    const startedAt = Date.now();
    try {
      this.assertRedisReady();

      const normalizedOrderNumber = orderNumber.trim().toUpperCase();
      const normalizedEmail = normalizeEmail(email);
      const normalizedCode = code.trim();

      if (
        !normalizedOrderNumber ||
        !normalizedEmail ||
        !SIX_DIGIT_OTP_REGEX.test(normalizedCode)
      ) {
        throw new BadRequestException(ORDER_TRACK_VERIFY_FAILED_MESSAGE);
      }

      const lookupHash = this.buildLookupKeyHash(
        normalizedOrderNumber,
        normalizedEmail,
      );
      const otpKey = this.buildOtpKey(lookupHash);
      const attemptsKey = this.buildAttemptsKey(lookupHash);

      const attempts = await this.redisService.incrementWithExpire(
        attemptsKey,
        ORDER_TRACK_OTP_TTL_SECONDS,
      );
      if (attempts > ORDER_TRACK_OTP_MAX_ATTEMPTS) {
        await this.redisService.del(otpKey);
        throw new BadRequestException(ORDER_TRACK_VERIFY_FAILED_MESSAGE);
      }

      const rawStored = await this.redisService.get(otpKey);
      const stored = this.parseStoredPayload(rawStored);
      if (
        !rawStored ||
        !stored ||
        stored.email !== normalizedEmail ||
        stored.orderNumber !== normalizedOrderNumber
      ) {
        throw new BadRequestException(ORDER_TRACK_VERIFY_FAILED_MESSAGE);
      }

      const candidateHash = this.hashOtp(
        normalizedOrderNumber,
        normalizedEmail,
        normalizedCode,
      );
      const matches = this.timingSafeEqualHex(stored.codeHash, candidateHash);

      if (!matches) {
        if (attempts >= ORDER_TRACK_OTP_MAX_ATTEMPTS) {
          await this.redisService.del(otpKey);
        }
        throw new BadRequestException(ORDER_TRACK_VERIFY_FAILED_MESSAGE);
      }

      const consumed = await this.redisService.compareAndDelete(
        otpKey,
        rawStored,
        attemptsKey,
      );
      if (!consumed) {
        throw new BadRequestException(ORDER_TRACK_VERIFY_FAILED_MESSAGE);
      }

      const order = await this.prisma.order.findFirst({
        where: { orderNumber: normalizedOrderNumber },
        select: STOREFRONT_TRACK_ORDER_SELECT,
      });

      if (!order || !this.doesOrderMatchEmail(order, normalizedEmail)) {
        throw new BadRequestException(ORDER_TRACK_VERIFY_FAILED_MESSAGE);
      }

      const [returnInfo, paymentSessionToken] = await Promise.all([
        this.returnsService.getOrderReturnSummary(order.id),
        this.maybeSignGuestPaymentSessionToken(order),
      ]);

      return toTrackedOrder(order, returnInfo, paymentSessionToken);
    } finally {
      await this.ensureConstantTiming(startedAt);
    }
  }
}
