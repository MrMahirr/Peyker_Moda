import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { CUSTOMER_JWT_TYPE } from '../storefront/auth/customer-auth.constants';
import { CustomerOrPaymentSessionGuard } from '../storefront/guards/customer-or-payment-session.guard';
import { CustomerJwtStrategy } from '../storefront/strategies/customer-jwt.strategy';
import { PaymentAuthGuard } from './guards/payment-auth.guard';
import {
  PAYMENT_SESSION_JWT_AUDIENCE,
  PAYMENT_SESSION_JWT_TYPE,
  PaymentSessionTokenService,
} from './payment-session-token.service';

const TEST_CUSTOMER_SECRET =
  'test-customer-jwt-secret-key-for-payment-session-32chars';

describe('PaymentSessionTokenService & PaymentAuthGuard / CustomerOrPaymentSessionGuard (ÖD-Y6)', () => {
  let jwtService: JwtService;
  let configService: ConfigService;
  let tokenService: PaymentSessionTokenService;

  beforeEach(() => {
    jwtService = new JwtService();
    configService = {
      get: jest.fn((key: string) => {
        if (key === 'app.customerJwtSecret') return TEST_CUSTOMER_SECRET;
        return undefined;
      }),
    } as unknown as ConfigService;
    tokenService = new PaymentSessionTokenService(jwtService, configService);
  });

  it('signs with CUSTOMER_JWT_SECRET, typ=payment-session, aud=payment-session, sub=orderId, and 30m expiry', () => {
    const token = tokenService.sign('ord-guest-123');
    const decoded = jwtService.verify<{
      sub: string;
      typ: string;
      aud: string;
      iat: number;
      exp: number;
    }>(token, { secret: TEST_CUSTOMER_SECRET });

    expect(decoded.sub).toBe('ord-guest-123');
    expect(decoded.typ).toBe(PAYMENT_SESSION_JWT_TYPE);
    expect(decoded.aud).toBe(PAYMENT_SESSION_JWT_AUDIENCE);
    expect(decoded.exp - decoded.iat).toBe(30 * 60);

    expect(tokenService.verify(token)).toEqual({
      kind: 'payment-session',
      orderId: 'ord-guest-123',
    });
  });

  it('rejects customer access tokens, wrong typ, wrong aud, wrong secret, and expired tokens', () => {
    const customerAccessToken = jwtService.sign(
      { sub: 'cust-1', typ: CUSTOMER_JWT_TYPE, sid: 'sess-1' },
      { secret: TEST_CUSTOMER_SECRET, expiresIn: '15m' },
    );
    expect(() => tokenService.verify(customerAccessToken)).toThrow(
      UnauthorizedException,
    );

    const wrongTyp = jwtService.sign(
      { sub: 'ord-1', typ: 'customer' },
      {
        secret: TEST_CUSTOMER_SECRET,
        audience: PAYMENT_SESSION_JWT_AUDIENCE,
        expiresIn: '30m',
      },
    );
    expect(() => tokenService.verify(wrongTyp)).toThrow(UnauthorizedException);

    const wrongAud = jwtService.sign(
      { sub: 'ord-1', typ: PAYMENT_SESSION_JWT_TYPE },
      {
        secret: TEST_CUSTOMER_SECRET,
        audience: 'other-audience',
        expiresIn: '30m',
      },
    );
    expect(() => tokenService.verify(wrongAud)).toThrow(UnauthorizedException);

    const wrongSecret = jwtService.sign(
      { sub: 'ord-1', typ: PAYMENT_SESSION_JWT_TYPE },
      {
        secret: 'another-completely-different-secret-32chars',
        audience: PAYMENT_SESSION_JWT_AUDIENCE,
        expiresIn: '30m',
      },
    );
    expect(() => tokenService.verify(wrongSecret)).toThrow(
      UnauthorizedException,
    );

    const expired = jwtService.sign(
      { sub: 'ord-1', typ: PAYMENT_SESSION_JWT_TYPE },
      {
        secret: TEST_CUSTOMER_SECRET,
        audience: PAYMENT_SESSION_JWT_AUDIENCE,
        expiresIn: -10,
      },
    );
    expect(() => tokenService.verify(expired)).toThrow(UnauthorizedException);
  });

  it('prevents payment-session tokens from being accepted by CustomerJwtStrategy', async () => {
    const prisma = {
      customerSession: { findUnique: jest.fn() },
    } as unknown as PrismaService;
    const strategy = new CustomerJwtStrategy(configService, prisma);

    const paymentSessionToken = tokenService.sign('ord-guest-123');
    const decoded = jwtService.verify(paymentSessionToken, {
      secret: TEST_CUSTOMER_SECRET,
    });

    await expect(strategy.validate(decoded)).rejects.toThrow(
      UnauthorizedException,
    );
    expect(prisma.customerSession.findUnique).not.toHaveBeenCalled();
  });

  describe('PaymentAuthGuard', () => {
    const createContext = (req: Record<string, unknown>) =>
      ({
        switchToHttp: () => ({
          getRequest: () => req,
        }),
      }) as unknown as ExecutionContext;

    it('accepts valid X-Payment-Session header and attaches payment-session actor to req.user', async () => {
      const guard = new PaymentAuthGuard(tokenService);
      const token = tokenService.sign('ord-guest-55');
      const req: Record<string, unknown> = {
        headers: { 'x-payment-session': token },
      };

      await expect(guard.canActivate(createContext(req))).resolves.toBe(true);
      expect(req.user).toEqual({
        kind: 'payment-session',
        orderId: 'ord-guest-55',
      });
    });

    it('rejects customer JWT sent in X-Payment-Session header', async () => {
      const guard = new PaymentAuthGuard(tokenService);
      const customerToken = jwtService.sign(
        { sub: 'cust-1', typ: CUSTOMER_JWT_TYPE, sid: 'sess-1' },
        { secret: TEST_CUSTOMER_SECRET, expiresIn: '15m' },
      );
      const req: Record<string, unknown> = {
        headers: { 'x-payment-session': customerToken },
      };

      await expect(guard.canActivate(createContext(req))).rejects.toThrow(
        UnauthorizedException,
      );
      expect(req.user).toBeUndefined();
    });

    it('rejects requests with neither Authorization nor X-Payment-Session header', async () => {
      const guard = new PaymentAuthGuard(tokenService);
      const req: Record<string, unknown> = { headers: {} };

      await expect(guard.canActivate(createContext(req))).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('rejects array X-Payment-Session header values', async () => {
      const guard = new PaymentAuthGuard(tokenService);
      const token = tokenService.sign('ord-1');
      const req: Record<string, unknown> = {
        headers: { 'x-payment-session': [token, token] },
      };

      await expect(guard.canActivate(createContext(req))).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('CustomerOrPaymentSessionGuard', () => {
    const createContext = (req: Record<string, unknown>) =>
      ({
        switchToHttp: () => ({
          getRequest: () => req,
        }),
      }) as unknown as ExecutionContext;

    it('accepts valid X-Payment-Session header for guest payment-status lookup', async () => {
      const guard = new CustomerOrPaymentSessionGuard(tokenService);
      const token = tokenService.sign('ord-guest-88');
      const req: Record<string, unknown> = {
        headers: { 'x-payment-session': token },
      };

      await expect(guard.canActivate(createContext(req))).resolves.toBe(true);
      expect(req.user).toEqual({
        kind: 'payment-session',
        orderId: 'ord-guest-88',
      });
    });

    it('rejects invalid X-Payment-Session or missing auth headers', async () => {
      const guard = new CustomerOrPaymentSessionGuard(tokenService);

      await expect(
        guard.canActivate(createContext({ headers: {} })),
      ).rejects.toThrow(UnauthorizedException);

      await expect(
        guard.canActivate(
          createContext({ headers: { 'x-payment-session': 'not-a-jwt' } }),
        ),
      ).rejects.toThrow(UnauthorizedException);
    });
  });
});
