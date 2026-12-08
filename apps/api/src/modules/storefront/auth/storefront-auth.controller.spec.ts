import {
  ExecutionContext,
  ForbiddenException,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { ConfigService } from '@nestjs/config';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { Request, Response } from 'express';
import { JsonContentTypeGuard } from '../../../common/guards';
import { PrismaService } from '../../../prisma/prisma.service';
import { EmailService } from '../../email/email.service';
import { DeleteCustomerAccountDto } from '../dto';
import { CUSTOMER_AUTH_SELECT } from '../storefront.mappers';
import { CustomerJwtStrategy } from '../strategies/customer-jwt.strategy';
import { StorefrontService } from '../storefront.service';
import {
  CUSTOMER_CSRF_HEADER_INVALID_MESSAGE,
  CUSTOMER_DELETE_CONFIRMATION,
  CUSTOMER_DELETE_CONFIRMATION_INVALID_MESSAGE,
  CUSTOMER_REFRESH_COOKIE_NAME,
  CUSTOMER_SESSION_MAX_AGE_MS,
} from './customer-auth.constants';
import {
  buildCustomerRefreshClearCookieOptions,
  buildCustomerRefreshCookieOptions,
} from './customer-auth-cookie.util';
import { CustomerAuthCsrfGuard } from './customer-auth-csrf.guard';
import { CustomerAuthService } from './customer-auth.service';
import { CustomerSessionService } from './customer-session.service';
import { StorefrontAuthController } from './storefront-auth.controller';

describe('StorefrontAuthController, CSRF Guard, Cookie Helper, Strategy, DTO & Email Templates', () => {
  describe('CustomerAuthCsrfGuard', () => {
    const guard = new CustomerAuthCsrfGuard();

    const makeCtx = (headers: Record<string, string | undefined>) =>
      ({
        switchToHttp: () => ({
          getRequest: () => ({ headers }),
        }),
      }) as unknown as ExecutionContext;

    it('rejects requests without X-PM-Auth: 1 with 403', () => {
      expect(() => guard.canActivate(makeCtx({}))).toThrow(
        new ForbiddenException(CUSTOMER_CSRF_HEADER_INVALID_MESSAGE),
      );
      expect(() => guard.canActivate(makeCtx({ 'x-pm-auth': '0' }))).toThrow(
        ForbiddenException,
      );
    });

    it('allows requests with X-PM-Auth: 1', () => {
      expect(guard.canActivate(makeCtx({ 'x-pm-auth': '1' }))).toBe(true);
    });
  });

  describe('Cookie helper options', () => {
    it('sets HttpOnly, SameSite=Lax, derived cookie path, Max-Age and Secure only in production', () => {
      expect(buildCustomerRefreshCookieOptions(false, 30)).toEqual({
        httpOnly: true,
        sameSite: 'lax',
        path: '/api/store/auth',
        maxAge: 30 * 24 * 60 * 60 * 1000,
        secure: false,
      });
      expect(
        buildCustomerRefreshCookieOptions(true, 30, '/v2/store/auth'),
      ).toEqual({
        httpOnly: true,
        sameSite: 'lax',
        path: '/v2/store/auth',
        maxAge: 30 * 24 * 60 * 60 * 1000,
        secure: true,
      });
      expect(
        buildCustomerRefreshClearCookieOptions(true, '/v2/store/auth'),
      ).toEqual({
        httpOnly: true,
        sameSite: 'lax',
        path: '/v2/store/auth',
        secure: true,
      });
    });
  });

  describe('DeleteCustomerAccountDto Turkish normalization (O5)', () => {
    it.each([
      'HESABIMI SIL',
      'HESABIMI SİL',
      'hesabımı sil',
      'hesabimi sil',
      'Hesabımı Sil',
      '  hesabımı sil  ',
    ])(
      'accepts %p after tr-TR uppercase + İ->I normalization',
      async (input) => {
        const dto = plainToInstance(DeleteCustomerAccountDto, {
          confirmation: input,
        });
        expect(dto.confirmation).toBe(CUSTOMER_DELETE_CONFIRMATION);
        const errors = await validate(dto);
        expect(errors).toHaveLength(0);
      },
    );

    it.each(['HESABIMI SİLME', 'sil', ''])(
      'rejects invalid confirmation %p',
      async (input) => {
        const dto = plainToInstance(DeleteCustomerAccountDto, {
          confirmation: input,
        });
        const errors = await validate(dto);
        expect(errors.length).toBeGreaterThan(0);
        expect(Object.values(errors[0].constraints ?? {})).toContain(
          CUSTOMER_DELETE_CONFIRMATION_INVALID_MESSAGE,
        );
      },
    );
  });

  describe('CustomerJwtStrategy (single query, no password hash read, absolute max age)', () => {
    const mockPrisma = {
      customerSession: { findUnique: jest.fn() },
      customer: { findUnique: jest.fn() },
    };

    beforeEach(() => {
      jest.clearAllMocks();
    });

    it('throws on construction when CUSTOMER_JWT_SECRET is missing (no hardcoded fallback)', () => {
      expect(
        () =>
          new CustomerJwtStrategy(
            {
              get: jest.fn().mockReturnValue(undefined),
            } as unknown as ConfigService,
            mockPrisma as unknown as PrismaService,
          ),
      ).toThrow('CUSTOMER_JWT_SECRET yapılandırılmamış');
    });

    it('validates session + customer in a single query without selecting password hash', async () => {
      const strategy = new CustomerJwtStrategy(
        {
          get: jest
            .fn()
            .mockReturnValue('customer-jwt-secret-at-least-32-chars-long'),
        } as unknown as ConfigService,
        mockPrisma as unknown as PrismaService,
      );

      expect(CUSTOMER_AUTH_SELECT).not.toHaveProperty('password');

      mockPrisma.customerSession.findUnique.mockResolvedValueOnce({
        id: 'sess-1',
        customerId: 'cust-1',
        revokedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
        createdAt: new Date(Date.now() - 60_000),
        customer: {
          id: 'cust-1',
          email: 'ayse@example.com',
          firstName: 'Ayşe',
          lastName: 'Yılmaz',
          phone: null,
          isActive: true,
          groupId: 'grp-1',
          marketingConsent: true,
          emailVerifiedAt: new Date(),
        },
      });

      const user = await strategy.validate({
        sub: 'cust-1',
        typ: 'customer',
        sid: 'sess-1',
      });

      expect(mockPrisma.customerSession.findUnique).toHaveBeenCalledWith({
        where: { id: 'sess-1' },
        select: {
          id: true,
          customerId: true,
          revokedAt: true,
          expiresAt: true,
          createdAt: true,
          customer: {
            select: CUSTOMER_AUTH_SELECT,
          },
        },
      });
      expect(mockPrisma.customer.findUnique).not.toHaveBeenCalled();
      expect(user).toEqual({
        id: 'cust-1',
        email: 'ayse@example.com',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        phone: null,
        isActive: true,
        groupId: 'grp-1',
        marketingConsent: true,
        emailVerified: true,
        sessionId: 'sess-1',
      });
      expect(user).not.toHaveProperty('password');
    });

    it('rejects wrong typ, missing sid, revoked, expired, 90-day-old, inactive, or mismatched customerId', async () => {
      const strategy = new CustomerJwtStrategy(
        {
          get: jest
            .fn()
            .mockReturnValue('customer-jwt-secret-at-least-32-chars-long'),
        } as unknown as ConfigService,
        mockPrisma as unknown as PrismaService,
      );

      const baseCustomer = {
        id: 'cust-1',
        email: 'ayse@example.com',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        phone: null,
        isActive: true,
        groupId: null,
        marketingConsent: false,
        emailVerifiedAt: null,
      };

      // Admin token payload
      await expect(
        strategy.validate({ sub: 'cust-1', typ: 'access', sid: 'sess-1' }),
      ).rejects.toThrow(UnauthorizedException);

      // Legacy CUSTOMER payload without sid
      await expect(strategy.validate({ sub: 'cust-1' })).rejects.toThrow(
        UnauthorizedException,
      );

      // Revoked session
      mockPrisma.customerSession.findUnique.mockResolvedValueOnce({
        id: 'sess-1',
        customerId: 'cust-1',
        revokedAt: new Date(),
        expiresAt: new Date(Date.now() + 60_000),
        createdAt: new Date(Date.now() - 1_000),
        customer: baseCustomer,
      });
      await expect(
        strategy.validate({ sub: 'cust-1', typ: 'customer', sid: 'sess-1' }),
      ).rejects.toThrow(UnauthorizedException);

      // Sliding expired session
      mockPrisma.customerSession.findUnique.mockResolvedValueOnce({
        id: 'sess-1',
        customerId: 'cust-1',
        revokedAt: null,
        expiresAt: new Date(Date.now() - 1_000),
        createdAt: new Date(Date.now() - 10_000),
        customer: baseCustomer,
      });
      await expect(
        strategy.validate({ sub: 'cust-1', typ: 'customer', sid: 'sess-1' }),
      ).rejects.toThrow(UnauthorizedException);

      // Absolute max age (90 days) exceeded
      mockPrisma.customerSession.findUnique.mockResolvedValueOnce({
        id: 'sess-1',
        customerId: 'cust-1',
        revokedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
        createdAt: new Date(Date.now() - CUSTOMER_SESSION_MAX_AGE_MS - 1_000),
        customer: baseCustomer,
      });
      await expect(
        strategy.validate({ sub: 'cust-1', typ: 'customer', sid: 'sess-1' }),
      ).rejects.toThrow(UnauthorizedException);

      // Mismatched customerId
      mockPrisma.customerSession.findUnique.mockResolvedValueOnce({
        id: 'sess-1',
        customerId: 'cust-other',
        revokedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
        createdAt: new Date(Date.now() - 1_000),
        customer: baseCustomer,
      });
      await expect(
        strategy.validate({ sub: 'cust-1', typ: 'customer', sid: 'sess-1' }),
      ).rejects.toThrow(UnauthorizedException);

      // Inactive customer
      mockPrisma.customerSession.findUnique.mockResolvedValueOnce({
        id: 'sess-1',
        customerId: 'cust-1',
        revokedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
        createdAt: new Date(Date.now() - 1_000),
        customer: { ...baseCustomer, isActive: false },
      });
      await expect(
        strategy.validate({ sub: 'cust-1', typ: 'customer', sid: 'sess-1' }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('StorefrontAuthController cookie, refresh grace, logout, delete & throttle metadata', () => {
    let controller: StorefrontAuthController;
    let authService: Record<string, jest.Mock>;
    let sessionService: {
      isProduction: jest.Mock;
      getRefreshTtlDays: jest.Mock;
      getRefreshCookiePath: jest.Mock;
    };
    let storefrontService: { updateCustomerProfile: jest.Mock };
    let res: { cookie: jest.Mock; clearCookie: jest.Mock };

    beforeEach(() => {
      authService = {
        register: jest.fn(),
        login: jest.fn(),
        loginGoogle: jest.fn(),
        refresh: jest.fn(),
        logout: jest.fn().mockResolvedValue({ ok: true }),
        logoutAll: jest.fn().mockResolvedValue({ ok: true }),
        forgotPassword: jest.fn().mockResolvedValue({ ok: true }),
        resetPassword: jest.fn().mockResolvedValue({ ok: true }),
        verifyEmail: jest.fn().mockResolvedValue({ ok: true }),
        resendVerificationEmail: jest.fn().mockResolvedValue({ ok: true }),
        getPublicProfile: jest.fn(),
        changePassword: jest.fn().mockResolvedValue({ ok: true }),
        deleteAccount: jest.fn().mockResolvedValue({ ok: true }),
      };
      sessionService = {
        isProduction: jest.fn().mockReturnValue(true),
        getRefreshTtlDays: jest.fn().mockReturnValue(30),
        getRefreshCookiePath: jest.fn().mockReturnValue('/api/store/auth'),
      };
      storefrontService = {
        updateCustomerProfile: jest.fn(),
      };
      res = {
        cookie: jest.fn(),
        clearCookie: jest.fn(),
      };

      controller = new StorefrontAuthController(
        authService as unknown as CustomerAuthService,
        sessionService as unknown as CustomerSessionService,
        storefrontService as unknown as StorefrontService,
      );
    });

    it('sets pm_rt cookie on login and omits refreshToken from JSON body', async () => {
      const publicCustomer = {
        id: 'cust-1',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        email: 'ayse@example.com',
        phone: null,
        emailVerified: true,
        hasPassword: true,
        marketingConsent: false,
      };
      authService.login.mockResolvedValueOnce({
        accessToken: 'jwt-1',
        refreshToken: 'rt-secret-1',
        customer: publicCustomer,
      });

      const body = await controller.login(
        {
          headers: { 'user-agent': 'UA' },
          ip: '1.2.3.4',
        } as unknown as Request,
        res as unknown as Response,
        { email: 'ayse@example.com', password: 'Password1!' },
      );

      expect(body).toEqual({ accessToken: 'jwt-1', customer: publicCustomer });
      expect(body).not.toHaveProperty('refreshToken');
      expect(res.cookie).toHaveBeenCalledWith(
        CUSTOMER_REFRESH_COOKIE_NAME,
        'rt-secret-1',
        expect.objectContaining({
          httpOnly: true,
          sameSite: 'lax',
          path: '/api/store/auth',
          secure: true,
        }),
      );
    });

    it('uses configured refresh cookie path consistently for set and clear', async () => {
      sessionService.getRefreshCookiePath.mockReturnValue('/v2/store/auth');
      authService.login.mockResolvedValueOnce({
        accessToken: 'jwt-v2',
        refreshToken: 'rt-v2',
        customer: {
          id: 'cust-1',
          firstName: 'Ayşe',
          lastName: 'Yılmaz',
          email: 'ayse@example.com',
          phone: null,
          emailVerified: true,
          hasPassword: true,
          marketingConsent: false,
        },
      });

      await controller.login(
        { headers: {}, ip: '1.2.3.4' } as unknown as Request,
        res as unknown as Response,
        { email: 'ayse@example.com', password: 'Password1!' },
      );
      expect(res.cookie).toHaveBeenCalledWith(
        CUSTOMER_REFRESH_COOKIE_NAME,
        'rt-v2',
        expect.objectContaining({ path: '/v2/store/auth' }),
      );

      await controller.logout(
        { cookies: {}, headers: {} } as unknown as Request,
        res as unknown as Response,
      );
      expect(res.clearCookie).toHaveBeenCalledWith(
        CUSTOMER_REFRESH_COOKIE_NAME,
        expect.objectContaining({ path: '/v2/store/auth' }),
      );
    });

    it('sets new pm_rt cookie on refresh when refreshToken is returned, and leaves cookie untouched on access-only fallback', async () => {
      const publicCustomer = {
        id: 'cust-1',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        email: 'ayse@example.com',
        phone: null,
        emailVerified: true,
        hasPassword: true,
        marketingConsent: false,
      };
      authService.refresh.mockResolvedValueOnce({
        accessToken: 'jwt-grace',
        refreshToken: 'rt-new-from-grace',
        customer: publicCustomer,
      });

      const body = await controller.refresh(
        {
          cookies: { [CUSTOMER_REFRESH_COOKIE_NAME]: 'prev-rt' },
          headers: {},
        } as unknown as Request,
        res as unknown as Response,
      );

      expect(body).toEqual({
        accessToken: 'jwt-grace',
        customer: publicCustomer,
      });
      expect(res.cookie).toHaveBeenCalledWith(
        CUSTOMER_REFRESH_COOKIE_NAME,
        'rt-new-from-grace',
        expect.objectContaining({
          httpOnly: true,
          sameSite: 'lax',
          path: '/api/store/auth',
          secure: true,
        }),
      );
      expect(res.clearCookie).not.toHaveBeenCalled();

      // Grace UA-mismatch access-only fallback -> refreshToken: null -> no cookie write or clear
      res.cookie.mockClear();
      res.clearCookie.mockClear();
      authService.refresh.mockResolvedValueOnce({
        accessToken: 'jwt-access-only',
        refreshToken: null,
        customer: publicCustomer,
      });

      const fallbackBody = await controller.refresh(
        {
          cookies: { [CUSTOMER_REFRESH_COOKIE_NAME]: 'prev-rt' },
          headers: { 'user-agent': 'DifferentUA/1.0' },
        } as unknown as Request,
        res as unknown as Response,
      );

      expect(fallbackBody).toEqual({
        accessToken: 'jwt-access-only',
        customer: publicCustomer,
      });
      expect(res.cookie).not.toHaveBeenCalled();
      expect(res.clearCookie).not.toHaveBeenCalled();
    });

    it('clears pm_rt cookie on 401 refresh failure, but preserves cookie on unexpected 500 errors', async () => {
      await expect(
        controller.refresh(
          { cookies: {}, headers: {} } as unknown as Request,
          res as unknown as Response,
        ),
      ).rejects.toThrow(UnauthorizedException);
      expect(res.clearCookie).toHaveBeenCalledWith(
        CUSTOMER_REFRESH_COOKIE_NAME,
        expect.objectContaining({ path: '/api/store/auth' }),
      );

      res.clearCookie.mockClear();
      authService.refresh.mockRejectedValueOnce(
        new UnauthorizedException('bad'),
      );
      await expect(
        controller.refresh(
          {
            cookies: { [CUSTOMER_REFRESH_COOKIE_NAME]: 'bad-rt' },
            headers: {},
          } as unknown as Request,
          res as unknown as Response,
        ),
      ).rejects.toThrow(UnauthorizedException);
      expect(res.clearCookie).toHaveBeenCalledTimes(1);

      res.clearCookie.mockClear();
      authService.refresh.mockRejectedValueOnce(
        new InternalServerErrorException('db down'),
      );
      await expect(
        controller.refresh(
          {
            cookies: { [CUSTOMER_REFRESH_COOKIE_NAME]: 'valid-rt' },
            headers: {},
          } as unknown as Request,
          res as unknown as Response,
        ),
      ).rejects.toThrow(InternalServerErrorException);
      expect(res.clearCookie).not.toHaveBeenCalled();
    });

    it('logout is idempotent and clears pm_rt cookie; deleteProfile clears pm_rt cookie', async () => {
      const logoutRes = await controller.logout(
        { cookies: {}, headers: {} } as unknown as Request,
        res as unknown as Response,
      );
      expect(logoutRes).toEqual({ ok: true });
      expect(res.clearCookie).toHaveBeenCalledTimes(1);

      res.clearCookie.mockClear();
      const delRes = await controller.deleteProfile(
        {
          user: { id: 'cust-1', sessionId: 'sess-1' },
          headers: {},
        } as any,
        res as unknown as Response,
        { confirmation: 'HESABIMI SIL', password: 'Password1!' },
      );
      expect(delRes).toEqual({ ok: true });
      expect(res.clearCookie).toHaveBeenCalledTimes(1);
    });

    it('declares contract throttle metadata on all auth routes', () => {
      const getLimit = (method: keyof StorefrontAuthController, name: string) =>
        Reflect.getMetadata(
          `THROTTLER:LIMIT${name}`,
          StorefrontAuthController.prototype[method],
        );
      const getTtl = (method: keyof StorefrontAuthController, name: string) =>
        Reflect.getMetadata(
          `THROTTLER:TTL${name}`,
          StorefrontAuthController.prototype[method],
        );

      expect(getLimit('login', 'auth')).toBe(10);
      expect(getTtl('login', 'auth')).toBe(60_000);
      expect(getLimit('register', 'auth')).toBe(5);
      expect(getTtl('register', 'auth')).toBe(60_000);
      expect(getLimit('forgotPassword', 'auth')).toBe(3);
      expect(getTtl('forgotPassword', 'auth')).toBe(15 * 60_000);
      expect(getLimit('resetPassword', 'auth')).toBe(10);
      expect(getTtl('resetPassword', 'auth')).toBe(60_000);
      expect(getLimit('verifyEmail', 'auth')).toBe(10);
      expect(getTtl('verifyEmail', 'auth')).toBe(60_000);
      expect(getLimit('refresh', 'default')).toBe(60);
      expect(getTtl('refresh', 'default')).toBe(60_000);
      expect(getLimit('resendVerificationEmail', 'auth')).toBe(3);
      expect(getTtl('resendVerificationEmail', 'auth')).toBe(15 * 60_000);
    });

    it('applies JsonContentTypeGuard at controller level and CustomerAuthCsrfGuard on all state-changing auth routes', () => {
      const controllerGuards = Reflect.getMetadata(
        GUARDS_METADATA,
        StorefrontAuthController,
      ) as unknown[];
      expect(controllerGuards).toContain(JsonContentTypeGuard);

      const csrfGuardedMethods: Array<keyof StorefrontAuthController> = [
        'register',
        'login',
        'loginGoogle',
        'refresh',
        'logout',
        'logoutAll',
        'forgotPassword',
        'resetPassword',
        'verifyEmail',
        'resendVerificationEmail',
      ];
      for (const method of csrfGuardedMethods) {
        const guards = Reflect.getMetadata(
          GUARDS_METADATA,
          StorefrontAuthController.prototype[method],
        ) as unknown[];
        expect(guards).toContain(CustomerAuthCsrfGuard);
      }
    });
  });

  describe('EmailService customer auth templates', () => {
    it('renders Turkish verification, password reset / activation, and Google security reset emails with escaped HTML', async () => {
      const emailService = new EmailService({
        get: jest.fn().mockReturnValue(undefined),
      } as unknown as ConfigService);
      const sendSpy = jest
        .spyOn(emailService, 'sendEmail')
        .mockResolvedValue(true);

      await emailService.sendCustomerEmailVerification('a@example.com', {
        firstName: '<Ayşe>',
        verifyLink: 'https://peykermoda.com/eposta-dogrula?token=tok1',
      });
      expect(sendSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          to: 'a@example.com',
          subject: 'E-posta Adresinizi Doğrulayın - Peyker Moda',
          html: expect.stringContaining('&lt;Ayşe&gt;'),
          text: expect.stringContaining(
            'https://peykermoda.com/eposta-dogrula?token=tok1',
          ),
        }),
      );

      await emailService.sendCustomerPasswordReset('b@example.com', {
        firstName: 'Zeynep',
        resetLink: 'https://peykermoda.com/sifre-sifirla?token=tok2',
        isActivation: true,
      });
      expect(sendSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          to: 'b@example.com',
          subject: 'Hesabınızı Etkinleştirin - Peyker Moda',
          html: expect.stringContaining('Hesabınızı etkinleştirin'),
        }),
      );

      await emailService.sendCustomerPasswordReset('c@example.com', {
        firstName: 'Ali',
        resetLink: 'https://peykermoda.com/sifre-sifirla?token=tok3',
        isActivation: false,
      });
      expect(sendSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          to: 'c@example.com',
          subject: 'Şifre Sıfırlama Talebi - Peyker Moda',
          html: expect.stringContaining('Şifrenizi sıfırlamak için'),
        }),
      );

      await emailService.sendCustomerSecurityPasswordResetNotice(
        'd@example.com',
        {
          firstName: '<Deniz>',
          resetLink: 'https://peykermoda.com/sifre-sifirla?token=tok4',
        },
      );
      expect(sendSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          to: 'd@example.com',
          subject: 'Güvenlik Bildirimi: Şifreniz Sıfırlandı - Peyker Moda',
          html: expect.stringContaining('&lt;Deniz&gt;'),
          text: expect.stringContaining(
            'https://peykermoda.com/sifre-sifirla?token=tok4',
          ),
        }),
      );
    });
  });
});
