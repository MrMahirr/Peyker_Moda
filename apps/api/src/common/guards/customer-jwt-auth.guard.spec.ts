import {
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { PrismaService } from '../../prisma/prisma.service';
import { StorefrontController } from '../../modules/storefront/storefront.controller';
import { StorefrontService } from '../../modules/storefront/storefront.service';
import { OrderTrackingOtpService } from '../../modules/storefront/order-tracking-otp.service';
import { PaymentSessionTokenService } from '../../modules/payment/payment-session-token.service';
import { TurnstileService } from '../turnstile';
import { CustomerJwtStrategy } from '../../modules/storefront/strategies/customer-jwt.strategy';
import { CUSTOMER_JWT_TYPE } from '../../modules/storefront/auth/customer-auth.constants';
import { OptionalCustomerJwtAuthGuard } from './customer-jwt-auth.guard';

const TEST_CUSTOMER_JWT_SECRET =
  'test-customer-jwt-secret-must-be-at-least-32-chars';

jest.setTimeout(20_000);

describe('OptionalCustomerJwtAuthGuard (Y2)', () => {
  describe('unit behavior', () => {
    const guard = new OptionalCustomerJwtAuthGuard();

    const makeCtx = (headers: Record<string, string | undefined>) =>
      ({
        switchToHttp: () => ({
          getRequest: () => ({ headers }),
        }),
      }) as unknown as ExecutionContext;

    it('allows guest access immediately when Authorization header is absent or blank', () => {
      expect(guard.canActivate(makeCtx({}))).toBe(true);
      expect(guard.canActivate(makeCtx({ authorization: '   ' }))).toBe(true);
      expect(
        guard.handleRequest(null, false, null, makeCtx({})),
      ).toBeUndefined();
    });

    it('throws 401 when Authorization header is present and authentication fails (no guest fallback)', () => {
      const ctxWithHeader = makeCtx({ authorization: 'Bearer invalid.jwt' });

      expect(() =>
        guard.handleRequest(
          null,
          false,
          { name: 'JsonWebTokenError' },
          ctxWithHeader,
        ),
      ).toThrow(UnauthorizedException);

      expect(() =>
        guard.handleRequest(
          new UnauthorizedException('Oturum iptal edildi'),
          null,
          null,
          ctxWithHeader,
        ),
      ).toThrow(new UnauthorizedException('Oturum iptal edildi'));
    });

    it('returns authenticated user when Authorization header is valid', () => {
      const ctxWithHeader = makeCtx({ authorization: 'Bearer valid.jwt' });
      const user = { id: 'cust-1', sessionId: 'sess-1', groupId: 'grp-vip' };

      expect(guard.handleRequest(null, user, null, ctxWithHeader)).toBe(user);
    });
  });

  describe('HTTP integration on /store/checkout and /store/cart/calculate', () => {
    let app: INestApplication;
    let jwtService: JwtService;
    let prisma: { customerSession: { findUnique: jest.Mock } };
    let storefrontService: {
      calculateCart: jest.Mock;
      checkout: jest.Mock;
    };

    beforeAll(async () => {
      prisma = {
        customerSession: {
          findUnique: jest.fn(),
        },
      };
      storefrontService = {
        calculateCart: jest.fn().mockResolvedValue({
          items: [],
          subtotal: 100,
          discount: 0,
          shippingCost: 0,
          total: 100,
        }),
        checkout: jest.fn().mockResolvedValue({
          orderId: 'ord-1',
          orderNumber: 'PM-20261208-00001',
        }),
      };

      const moduleRef: TestingModule = await Test.createTestingModule({
        imports: [
          PassportModule,
          JwtModule.register({
            secret: TEST_CUSTOMER_JWT_SECRET,
            signOptions: { expiresIn: '15m' },
          }),
        ],
        controllers: [StorefrontController],
        providers: [
          CustomerJwtStrategy,
          {
            provide: ConfigService,
            useValue: {
              get: jest.fn((key: string) =>
                key === 'app.customerJwtSecret'
                  ? TEST_CUSTOMER_JWT_SECRET
                  : undefined,
              ),
            },
          },
          { provide: PrismaService, useValue: prisma },
          { provide: StorefrontService, useValue: storefrontService },
          {
            provide: OrderTrackingOtpService,
            useValue: {
              requestCode: jest.fn().mockResolvedValue({ ok: true }),
              verifyCode: jest.fn(),
            },
          },
          {
            provide: TurnstileService,
            useValue: {
              verify: jest.fn().mockResolvedValue({ success: true }),
            },
          },
          PaymentSessionTokenService,
        ],
      }).compile();

      app = moduleRef.createNestApplication();
      await app.init();
      jwtService = moduleRef.get(JwtService);
    });

    beforeEach(() => {
      prisma.customerSession.findUnique.mockReset();
      storefrontService.calculateCart.mockClear();
      storefrontService.checkout.mockClear();
    });

    afterAll(async () => {
      await app.close();
    });

    const mockValidSession = () => {
      prisma.customerSession.findUnique.mockResolvedValueOnce({
        id: 'sess-valid',
        customerId: 'cust-1',
        revokedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
        createdAt: new Date(Date.now() - 10_000),
        customer: {
          id: 'cust-1',
          email: 'ayse@example.com',
          firstName: 'Ayşe',
          lastName: 'Yılmaz',
          phone: null,
          isActive: true,
          groupId: 'grp-vip',
          marketingConsent: false,
          emailVerifiedAt: new Date(),
        },
      });
    };

    it('POST /store/cart/calculate: allows guest without Authorization, returns 401 on invalid/expired Authorization, and authenticates valid Bearer token', async () => {
      // 1) Misafir (Authorization başlığı yok) -> 201 OK, groupId=null, customerId=undefined
      await request(app.getHttpServer())
        .post('/store/cart/calculate')
        .send({ items: [] })
        .expect(201);
      expect(storefrontService.calculateCart).toHaveBeenLastCalledWith(
        [],
        undefined,
        null,
        undefined,
      );

      // 2) Geçersiz Authorization başlığı -> 401 (misafire düşmez!)
      storefrontService.calculateCart.mockClear();
      await request(app.getHttpServer())
        .post('/store/cart/calculate')
        .set('Authorization', 'Bearer not-a-valid-jwt')
        .send({ items: [] })
        .expect(401);
      expect(storefrontService.calculateCart).not.toHaveBeenCalled();

      // 3) Süresi dolmuş token -> 401 (misafire düşmez!)
      const expiredToken = jwtService.sign(
        { sub: 'cust-1', typ: CUSTOMER_JWT_TYPE, sid: 'sess-valid' },
        { expiresIn: -10 },
      );
      await request(app.getHttpServer())
        .post('/store/cart/calculate')
        .set('Authorization', `Bearer ${expiredToken}`)
        .send({ items: [] })
        .expect(401);
      expect(storefrontService.calculateCart).not.toHaveBeenCalled();

      // 4) Geçerli Bearer token -> 201 OK, üye kimliği ile
      mockValidSession();
      const validToken = jwtService.sign({
        sub: 'cust-1',
        typ: CUSTOMER_JWT_TYPE,
        sid: 'sess-valid',
      });
      await request(app.getHttpServer())
        .post('/store/cart/calculate')
        .set('Authorization', `Bearer ${validToken}`)
        .send({ items: [] })
        .expect(201);
      expect(storefrontService.calculateCart).toHaveBeenLastCalledWith(
        [],
        undefined,
        'grp-vip',
        'cust-1',
      );
    });

    it('POST /store/checkout: allows guest without Authorization, returns 401 on invalid/revoked Authorization, and authenticates valid Bearer token', async () => {
      // 1) Misafir checkout (Authorization başlığı yok) -> 201 OK
      await request(app.getHttpServer())
        .post('/store/checkout')
        .send({})
        .expect(201);
      expect(storefrontService.checkout).toHaveBeenLastCalledWith(
        {},
        undefined,
        null,
        undefined,
        expect.anything(),
      );

      // 2) Hatalı şema / geçersiz Authorization başlığı -> 401 (misafir siparişi açmaz!)
      storefrontService.checkout.mockClear();
      await request(app.getHttpServer())
        .post('/store/checkout')
        .set('Authorization', 'Bearer malformed.token.value')
        .send({})
        .expect(401);
      expect(storefrontService.checkout).not.toHaveBeenCalled();

      // 3) İptal edilmiş oturum token'ı -> 401 (misafire düşmez!)
      prisma.customerSession.findUnique.mockResolvedValueOnce({
        id: 'sess-revoked',
        customerId: 'cust-1',
        revokedAt: new Date(),
        expiresAt: new Date(Date.now() + 60_000),
        createdAt: new Date(Date.now() - 10_000),
        customer: {
          id: 'cust-1',
          email: 'ayse@example.com',
          firstName: 'Ayşe',
          lastName: 'Yılmaz',
          phone: null,
          isActive: true,
          groupId: null,
          marketingConsent: false,
          emailVerifiedAt: new Date(),
        },
      });
      const revokedToken = jwtService.sign({
        sub: 'cust-1',
        typ: CUSTOMER_JWT_TYPE,
        sid: 'sess-revoked',
      });
      await request(app.getHttpServer())
        .post('/store/checkout')
        .set('Authorization', `Bearer ${revokedToken}`)
        .send({})
        .expect(401);
      expect(storefrontService.checkout).not.toHaveBeenCalled();

      // 4) Geçerli Bearer token -> 201 OK, üye kimliği ile
      mockValidSession();
      const validToken = jwtService.sign({
        sub: 'cust-1',
        typ: CUSTOMER_JWT_TYPE,
        sid: 'sess-valid',
      });
      await request(app.getHttpServer())
        .post('/store/checkout')
        .set('Authorization', `Bearer ${validToken}`)
        .send({})
        .expect(201);
      expect(storefrontService.checkout).toHaveBeenLastCalledWith(
        {},
        'cust-1',
        'grp-vip',
        undefined,
        expect.anything(),
      );
    });
  });
});
