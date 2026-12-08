import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';

jest.mock('bcryptjs', () => {
  const actual = jest.requireActual<typeof import('bcryptjs')>('bcryptjs');
  return {
    ...actual,
    compare: jest.fn((data: string, hash: string) =>
      actual.compare(data, hash),
    ),
    hash: jest.fn((data: string, saltOrRounds: number | string) =>
      actual.hash(data, saltOrRounds),
    ),
  };
});

jest.setTimeout(20_000);
import { PrismaService } from '../../../prisma/prisma.service';
import { AuditLogsService } from '../../audit-logs/audit-logs.service';
import { EmailService } from '../../email/email.service';
import {
  ACCOUNT_DELETE_BLOCKING_ORDER_STATUSES,
  ACCOUNT_DELETE_BLOCKING_RETURN_STATUSES,
  CUSTOMER_AUTH_TOKEN_TYPE,
  CUSTOMER_CURRENT_PASSWORD_INVALID_MESSAGE,
  CUSTOMER_DELETE_BLOCKED_MESSAGE,
  CUSTOMER_DELETE_CONFIRMATION,
  CUSTOMER_DELETE_PASSWORD_INVALID_MESSAGE,
  CUSTOMER_DELETE_PASSWORD_REQUIRED_MESSAGE,
  CUSTOMER_EMAIL_VERIFY_TOKEN_INVALID_MESSAGE,
  CUSTOMER_LOGIN_DUMMY_BCRYPT_HASH,
  CUSTOMER_LOGIN_INVALID_MESSAGE,
  CUSTOMER_NO_PASSWORD_MESSAGE,
  CUSTOMER_REGISTER_EMAIL_CONFLICT_MESSAGE,
  CUSTOMER_RESET_TOKEN_INVALID_MESSAGE,
  EMAIL_VERIFY_TOKEN_TTL_MS,
  PASSWORD_RESET_EMAIL_MAX_PER_WINDOW,
  PASSWORD_RESET_EMAIL_WINDOW_MS,
  PASSWORD_RESET_TOKEN_TTL_MS,
} from './customer-auth.constants';
import { CustomerAuthService } from './customer-auth.service';
import { CustomerAuthTokenService } from './customer-auth-token.service';
import { CustomerSessionService } from './customer-session.service';

const flushAsyncTasks = () =>
  new Promise<void>((resolve) => setImmediate(resolve));

describe('CustomerAuthService', () => {
  let service: CustomerAuthService;
  let tx: {
    $executeRaw: jest.Mock;
    $queryRaw: jest.Mock;
    customer: {
      findUnique: jest.Mock;
      findFirst: jest.Mock;
      findMany: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    order: { findFirst: jest.Mock; updateMany: jest.Mock };
    return: { findFirst: jest.Mock };
    customerAddress: { deleteMany: jest.Mock };
    favorite: { deleteMany: jest.Mock };
    customerNote: { deleteMany: jest.Mock };
  };
  let prisma: {
    customer: {
      findUnique: jest.Mock;
      findFirst: jest.Mock;
      findMany: jest.Mock;
      update: jest.Mock;
      create: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let configService: { get: jest.Mock };
  let emailService: {
    sendCustomerEmailVerification: jest.Mock;
    sendCustomerPasswordReset: jest.Mock;
    sendCustomerSecurityPasswordResetNotice: jest.Mock;
  };
  let sessionService: {
    createSession: jest.Mock;
    rotateSession: jest.Mock;
    hasCustomerPassword: jest.Mock;
    revokeByRefreshToken: jest.Mock;
    revokeAllForCustomer: jest.Mock;
    revokeAllExcept: jest.Mock;
    deleteAllForCustomer: jest.Mock;
  };
  let tokenService: {
    countRecentTokens: jest.Mock;
    createToken: jest.Mock;
    createTokenIfWithinLimit: jest.Mock;
    isTokenUsable: jest.Mock;
    consumeToken: jest.Mock;
    invalidateUnusedTokens: jest.Mock;
    deleteAllForCustomer: jest.Mock;
  };
  let auditLogsService: { log: jest.Mock };

  beforeEach(() => {
    tx = {
      $executeRaw: jest.fn().mockResolvedValue(1),
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'cust-1' }]),
      customer: {
        findUnique: jest.fn(),
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn(({ data }) =>
          Promise.resolve({
            id: 'cust-new',
            ...data,
            emailVerifiedAt: data.emailVerifiedAt ?? null,
          }),
        ),
        update: jest.fn(({ where, data }) =>
          Promise.resolve({ id: where.id, ...data }),
        ),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      order: {
        findFirst: jest.fn().mockResolvedValue(null),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      return: { findFirst: jest.fn().mockResolvedValue(null) },
      customerAddress: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      favorite: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
      customerNote: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
    };

    prisma = {
      customer: {
        findUnique: jest.fn(),
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        update: jest.fn(),
        create: jest.fn(),
      },
      $transaction: jest.fn((cb: (client: typeof tx) => Promise<unknown>) =>
        cb(tx),
      ),
    };

    configService = {
      get: jest.fn((key: string) => {
        if (key === 'app.storefrontUrl') return 'https://peykermoda.com/';
        if (key === 'app.googleClientId') return 'google-client-id';
        return undefined;
      }),
    };

    emailService = {
      sendCustomerEmailVerification: jest.fn().mockResolvedValue(true),
      sendCustomerPasswordReset: jest.fn().mockResolvedValue(true),
      sendCustomerSecurityPasswordResetNotice: jest
        .fn()
        .mockResolvedValue(true),
    };

    sessionService = {
      createSession: jest.fn().mockResolvedValue({
        sessionId: 'sess-1',
        accessToken: 'access-jwt-1',
        refreshToken: 'refresh-raw-1',
      }),
      rotateSession: jest.fn(),
      hasCustomerPassword: jest.fn().mockResolvedValue(true),
      revokeByRefreshToken: jest.fn().mockResolvedValue(undefined),
      revokeAllForCustomer: jest.fn().mockResolvedValue(undefined),
      revokeAllExcept: jest.fn().mockResolvedValue(undefined),
      deleteAllForCustomer: jest.fn().mockResolvedValue(undefined),
    };

    tokenService = {
      countRecentTokens: jest.fn().mockResolvedValue(0),
      createToken: jest.fn().mockResolvedValue({
        rawToken: 'raw-token-abc',
        expiresAt: new Date(Date.now() + 60_000),
      }),
      createTokenIfWithinLimit: jest.fn().mockResolvedValue({
        rawToken: 'raw-token-abc',
        expiresAt: new Date(Date.now() + 60_000),
      }),
      isTokenUsable: jest.fn().mockResolvedValue(true),
      consumeToken: jest.fn(),
      invalidateUnusedTokens: jest.fn().mockResolvedValue(undefined),
      deleteAllForCustomer: jest.fn().mockResolvedValue(undefined),
    };

    auditLogsService = {
      log: jest.fn().mockResolvedValue(undefined),
    };

    service = new CustomerAuthService(
      prisma as unknown as PrismaService,
      configService as unknown as ConfigService,
      emailService as unknown as EmailService,
      sessionService as unknown as CustomerSessionService,
      tokenService as unknown as CustomerAuthTokenService,
      auditLogsService as unknown as AuditLogsService,
    );
  });

  describe('getPublicProfile', () => {
    it('derives hasPassword separately via sessionService when not present on req.user', async () => {
      sessionService.hasCustomerPassword.mockResolvedValueOnce(false);

      const profile = await service.getPublicProfile({
        id: 'cust-google',
        email: 'google@example.com',
        firstName: 'Zeynep',
        lastName: 'Kaya',
        phone: null,
        isActive: true,
        groupId: 'grp-vip',
        marketingConsent: true,
        emailVerified: true,
        sessionId: 'sess-1',
      });

      expect(sessionService.hasCustomerPassword).toHaveBeenCalledWith(
        'cust-google',
      );
      expect(profile).toEqual({
        id: 'cust-google',
        firstName: 'Zeynep',
        lastName: 'Kaya',
        email: 'google@example.com',
        phone: null,
        emailVerified: true,
        hasPassword: false,
        marketingConsent: true,
      });
    });
  });

  describe('register (Y3)', () => {
    it('acquires email advisory lock, ALWAYS creates a new member record (never updates guest), issues session, and sends verification link', async () => {
      const result = await service.register(
        {
          firstName: 'Ayşe',
          lastName: 'Yılmaz',
          email: 'Ayse@Example.com',
          password: 'Password123!',
          kvkkAcknowledged: true,
          marketingConsent: true,
        },
        { ip: '198.51.100.1', userAgent: 'TestAgent' },
      );

      expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
      const sqlParts = tx.$executeRaw.mock.calls[0][0] as TemplateStringsArray;
      expect(sqlParts.join('?')).toContain(
        'pg_advisory_xact_lock(hashtext(lower(',
      );

      expect(tx.customer.update).not.toHaveBeenCalled();
      expect(tx.customer.create).toHaveBeenCalledTimes(1);

      expect(result).toEqual({
        accessToken: 'access-jwt-1',
        refreshToken: 'refresh-raw-1',
        customer: {
          id: 'cust-new',
          firstName: 'Ayşe',
          lastName: 'Yılmaz',
          email: 'ayse@example.com',
          phone: null,
          emailVerified: false,
          hasPassword: true,
          marketingConsent: true,
        },
      });

      expect(tokenService.createToken).toHaveBeenCalledWith(
        'cust-new',
        CUSTOMER_AUTH_TOKEN_TYPE.EMAIL_VERIFY,
        EMAIL_VERIFY_TOKEN_TTL_MS,
      );
      expect(emailService.sendCustomerEmailVerification).toHaveBeenCalledWith(
        'ayse@example.com',
        {
          firstName: 'Ayşe',
          verifyLink:
            'https://peykermoda.com/eposta-dogrula?token=raw-token-abc',
        },
      );
    });

    it('throws exact 409 message when a registered account already owns the email', async () => {
      tx.customer.findFirst.mockResolvedValueOnce({ id: 'existing-reg' });

      await expect(
        service.register({
          firstName: 'Ayşe',
          lastName: 'Yılmaz',
          email: 'ayse@example.com',
          password: 'Password123!',
          kvkkAcknowledged: true,
        }),
      ).rejects.toThrow(
        new ConflictException(CUSTOMER_REGISTER_EMAIL_CONFLICT_MESSAGE),
      );
    });

    it('does not fail registration when sending verification email throws', async () => {
      emailService.sendCustomerEmailVerification.mockRejectedValueOnce(
        new Error('SMTP down'),
      );

      const res = await service.register({
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        email: 'ayse@example.com',
        password: 'Password123!',
        kvkkAcknowledged: true,
      });

      expect(res.accessToken).toBe('access-jwt-1');
    });
  });

  describe('login (timing protection / dummy bcrypt)', () => {
    it('compares against constant dummy bcrypt hash for missing/inactive/passwordless accounts and returns uniform 401 message', async () => {
      const compareMock = bcrypt.compare as jest.Mock;
      compareMock.mockClear();

      // Missing
      prisma.customer.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null);
      await expect(
        service.login({ email: 'none@example.com', password: 'Password123!' }),
      ).rejects.toThrow(
        new UnauthorizedException(CUSTOMER_LOGIN_INVALID_MESSAGE),
      );
      expect(compareMock).toHaveBeenLastCalledWith(
        'Password123!',
        CUSTOMER_LOGIN_DUMMY_BCRYPT_HASH,
      );

      // Passwordless / POS account
      prisma.customer.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          id: 'cust-pos',
          email: 'pos@example.com',
          password: null,
          isActive: true,
        });
      await expect(
        service.login({ email: 'pos@example.com', password: 'Password123!' }),
      ).rejects.toThrow(
        new UnauthorizedException(CUSTOMER_LOGIN_INVALID_MESSAGE),
      );
      expect(compareMock).toHaveBeenLastCalledWith(
        'Password123!',
        CUSTOMER_LOGIN_DUMMY_BCRYPT_HASH,
      );

      // Wrong password
      const passwordHash = await bcrypt.hash('CorrectPass1!', 4);
      prisma.customer.findFirst.mockResolvedValueOnce({
        id: 'cust-1',
        email: 'ayse@example.com',
        password: passwordHash,
        isActive: true,
      });
      await expect(
        service.login({
          email: 'ayse@example.com',
          password: 'WrongPassword!',
        }),
      ).rejects.toThrow(
        new UnauthorizedException(CUSTOMER_LOGIN_INVALID_MESSAGE),
      );

      // Valid password
      prisma.customer.findFirst.mockResolvedValueOnce({
        id: 'cust-1',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        email: 'ayse@example.com',
        phone: null,
        password: passwordHash,
        emailVerifiedAt: new Date(),
        marketingConsent: false,
        isActive: true,
      });
      const ok = await service.login({
        email: 'ayse@example.com',
        password: 'CorrectPass1!',
      });
      expect(ok.accessToken).toBe('access-jwt-1');
      expect(ok.customer).toEqual({
        id: 'cust-1',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        email: 'ayse@example.com',
        phone: null,
        emailVerified: true,
        hasPassword: true,
        marketingConsent: false,
      });
    });
  });

  describe('loginGoogle (O1 pre-hijacking protection)', () => {
    it('clears password, revokes all sessions, and invalidates unused auth tokens when linking an unverified password account', async () => {
      const verifySpy = jest
        .spyOn(OAuth2Client.prototype, 'verifyIdToken')
        .mockImplementationOnce(
          async () =>
            ({
              getPayload: () => ({
                sub: 'google-sub-victim',
                email: 'victim@example.com',
                email_verified: true,
                given_name: 'Ayşe',
                family_name: 'Kaya',
              }),
            }) as any,
        );

      try {
        tx.customer.findUnique.mockResolvedValueOnce(null);
        tx.customer.findFirst.mockResolvedValueOnce({
          id: 'cust-prehijacked',
          email: 'victim@example.com',
          password: '$2a$12$attackerPasswordHash',
          googleId: null,
          emailVerifiedAt: null,
          kvkkAcknowledgedAt: new Date(),
          isActive: true,
          firstName: 'Saldırgan',
          lastName: 'Kayıt',
          phone: null,
          marketingConsent: false,
        });
        tx.customer.update.mockResolvedValueOnce({
          id: 'cust-prehijacked',
          email: 'victim@example.com',
          password: null,
          googleId: 'google-sub-victim',
          emailVerifiedAt: new Date(),
          kvkkAcknowledgedAt: new Date(),
          isActive: true,
          firstName: 'Saldırgan',
          lastName: 'Kayıt',
          phone: null,
          marketingConsent: false,
        });

        const res = await service.loginGoogle({ idToken: 'valid-google-jwt' });

        expect(sessionService.revokeAllForCustomer).toHaveBeenCalledWith(
          'cust-prehijacked',
          tx,
        );
        expect(tokenService.invalidateUnusedTokens).toHaveBeenCalledWith(
          'cust-prehijacked',
          undefined,
          tx,
        );
        expect(tx.customer.update).toHaveBeenCalledWith({
          where: { id: 'cust-prehijacked' },
          data: expect.objectContaining({
            googleId: 'google-sub-victim',
            password: null,
            emailVerifiedAt: expect.any(Date),
          }),
        });
        expect(res.customer.hasPassword).toBe(false);
        expect(res.customer.emailVerified).toBe(true);
        expect(tokenService.createToken).toHaveBeenCalledWith(
          'cust-prehijacked',
          CUSTOMER_AUTH_TOKEN_TYPE.PASSWORD_RESET,
          PASSWORD_RESET_TOKEN_TTL_MS,
        );
        expect(
          emailService.sendCustomerSecurityPasswordResetNotice,
        ).toHaveBeenCalledWith('victim@example.com', {
          firstName: 'Saldırgan',
          resetLink: 'https://peykermoda.com/sifre-sifirla?token=raw-token-abc',
        });
      } finally {
        verifySpy.mockRestore();
      }
    });

    it('still succeeds on Google login if security password-reset notification email throws', async () => {
      const verifySpy = jest
        .spyOn(OAuth2Client.prototype, 'verifyIdToken')
        .mockImplementationOnce(
          async () =>
            ({
              getPayload: () => ({
                sub: 'google-sub-victim-2',
                email: 'victim2@example.com',
                email_verified: true,
                given_name: 'Ayşe',
                family_name: 'Kaya',
              }),
            }) as any,
        );

      try {
        tx.customer.findUnique.mockResolvedValueOnce(null);
        tx.customer.findFirst.mockResolvedValueOnce({
          id: 'cust-prehijacked-2',
          email: 'victim2@example.com',
          password: '$2a$12$attackerPasswordHash',
          googleId: null,
          emailVerifiedAt: null,
          kvkkAcknowledgedAt: new Date(),
          isActive: true,
          firstName: 'Ayşe',
          lastName: 'Kaya',
          phone: null,
          marketingConsent: false,
        });
        tx.customer.update.mockResolvedValueOnce({
          id: 'cust-prehijacked-2',
          email: 'victim2@example.com',
          password: null,
          googleId: 'google-sub-victim-2',
          emailVerifiedAt: new Date(),
          kvkkAcknowledgedAt: new Date(),
          isActive: true,
          firstName: 'Ayşe',
          lastName: 'Kaya',
          phone: null,
          marketingConsent: false,
        });
        emailService.sendCustomerSecurityPasswordResetNotice.mockRejectedValueOnce(
          new Error('SMTP down'),
        );

        const res = await service.loginGoogle({ idToken: 'valid-google-jwt' });
        expect(res.accessToken).toBe('access-jwt-1');
        expect(res.customer.hasPassword).toBe(false);
      } finally {
        verifySpy.mockRestore();
      }
    });

    it('preserves password and sessions when linking an already email-verified password account', async () => {
      const verifySpy = jest
        .spyOn(OAuth2Client.prototype, 'verifyIdToken')
        .mockImplementationOnce(
          async () =>
            ({
              getPayload: () => ({
                sub: 'google-sub-verified',
                email: 'verified@example.com',
                email_verified: true,
                given_name: 'Ayşe',
                family_name: 'Kaya',
              }),
            }) as any,
        );

      try {
        tx.customer.findUnique.mockResolvedValueOnce(null);
        tx.customer.findFirst.mockResolvedValueOnce({
          id: 'cust-verified',
          email: 'verified@example.com',
          password: '$2a$12$legitimatePasswordHash',
          googleId: null,
          emailVerifiedAt: new Date('2026-01-01T00:00:00.000Z'),
          kvkkAcknowledgedAt: new Date(),
          isActive: true,
          firstName: 'Ayşe',
          lastName: 'Kaya',
          phone: null,
          marketingConsent: false,
        });
        tx.customer.update.mockResolvedValueOnce({
          id: 'cust-verified',
          email: 'verified@example.com',
          password: '$2a$12$legitimatePasswordHash',
          googleId: 'google-sub-verified',
          emailVerifiedAt: new Date('2026-01-01T00:00:00.000Z'),
          isActive: true,
          firstName: 'Ayşe',
          lastName: 'Kaya',
          phone: null,
          marketingConsent: false,
        });

        const res = await service.loginGoogle({ idToken: 'valid-google-jwt' });

        expect(sessionService.revokeAllForCustomer).not.toHaveBeenCalled();
        expect(tokenService.invalidateUnusedTokens).not.toHaveBeenCalled();
        expect(tx.customer.update).toHaveBeenCalledWith({
          where: { id: 'cust-verified' },
          data: { googleId: 'google-sub-verified' },
        });
        expect(res.customer.hasPassword).toBe(true);
        expect(
          emailService.sendCustomerSecurityPasswordResetNotice,
        ).not.toHaveBeenCalled();
      } finally {
        verifySpy.mockRestore();
      }
    });
  });

  describe('forgotPassword (O2 background dispatch) & resetPassword', () => {
    it('returns { ok: true } immediately without waiting for email delivery, dispatches in background, and enforces 3/15min limit', async () => {
      // 1) Non-existent account -> { ok: true }, no email
      prisma.customer.findMany.mockResolvedValueOnce([]);
      expect(
        await service.forgotPassword({ email: 'missing@example.com' }),
      ).toEqual({ ok: true });
      await flushAsyncTasks();
      expect(emailService.sendCustomerPasswordReset).not.toHaveBeenCalled();

      // 2) Slow SMTP: forgotPassword must resolve BEFORE sendCustomerPasswordReset resolves
      let resolveSlowEmail!: (value: boolean) => void;
      const slowEmailPromise = new Promise<boolean>((resolve) => {
        resolveSlowEmail = resolve;
      });
      emailService.sendCustomerPasswordReset.mockReturnValueOnce(
        slowEmailPromise,
      );
      prisma.customer.findMany.mockResolvedValueOnce([
        {
          id: 'cust-pos',
          email: 'pos@example.com',
          firstName: 'Zeynep',
          password: null,
          googleId: null,
        },
      ]);

      const immediateResponse = await service.forgotPassword({
        email: 'pos@example.com',
      });
      expect(immediateResponse).toEqual({ ok: true });

      // E-posta henüz tamamlanmadı ama HTTP yanıtı döndü
      resolveSlowEmail(true);
      await flushAsyncTasks();

      expect(tokenService.createTokenIfWithinLimit).toHaveBeenCalledWith(
        'cust-pos',
        CUSTOMER_AUTH_TOKEN_TYPE.PASSWORD_RESET,
        PASSWORD_RESET_TOKEN_TTL_MS,
        PASSWORD_RESET_EMAIL_WINDOW_MS,
        PASSWORD_RESET_EMAIL_MAX_PER_WINDOW,
      );
      expect(emailService.sendCustomerPasswordReset).toHaveBeenCalledWith(
        'pos@example.com',
        {
          firstName: 'Zeynep',
          resetLink: 'https://peykermoda.com/sifre-sifirla?token=raw-token-abc',
          isActivation: true,
        },
      );

      // 3) Per-email limit reached (3 in 15 min) -> createTokenIfWithinLimit returns null -> no 4th email sent
      emailService.sendCustomerPasswordReset.mockClear();
      prisma.customer.findMany.mockResolvedValueOnce([
        {
          id: 'cust-pw',
          email: 'pw@example.com',
          firstName: 'Ali',
          password: 'hash',
          googleId: null,
        },
      ]);
      tokenService.createTokenIfWithinLimit.mockResolvedValueOnce(null);

      expect(await service.forgotPassword({ email: 'pw@example.com' })).toEqual(
        { ok: true },
      );
      await flushAsyncTasks();
      expect(emailService.sendCustomerPasswordReset).not.toHaveBeenCalled();

      // 4) Background error is logged and never causes unhandled rejection
      const logger = (service as unknown as { logger: { error: jest.Mock } })
        .logger;
      const errorSpy = jest.spyOn(logger, 'error').mockImplementation();
      prisma.customer.findMany.mockResolvedValueOnce([
        {
          id: 'cust-err',
          email: 'err@example.com',
          firstName: 'Can',
          password: 'hash',
          googleId: null,
        },
      ]);
      emailService.sendCustomerPasswordReset.mockRejectedValueOnce(
        new Error('SMTP timeout'),
      );

      expect(
        await service.forgotPassword({ email: 'err@example.com' }),
      ).toEqual({ ok: true });
      await flushAsyncTasks();
      expect(errorSpy).toHaveBeenCalledTimes(1);
    });

    it('resetPassword sets password, fills emailVerifiedAt when null, revokes all sessions, and rejects invalid token', async () => {
      tokenService.isTokenUsable.mockResolvedValueOnce(false);
      await expect(
        service.resetPassword({ token: 'bad', password: 'NewPassword1!' }),
      ).rejects.toThrow(
        new BadRequestException(CUSTOMER_RESET_TOKEN_INVALID_MESSAGE),
      );

      tokenService.isTokenUsable.mockResolvedValueOnce(true);
      tokenService.consumeToken.mockResolvedValueOnce({
        id: 'tok-1',
        customerId: 'cust-1',
      });
      tx.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-1',
        isActive: true,
        emailVerifiedAt: null,
      });

      const res = await service.resetPassword({
        token: 'good-token',
        password: 'NewPassword1!',
      });
      expect(res).toEqual({ ok: true });

      const updateData = tx.customer.update.mock.calls[0][0].data;
      expect(await bcrypt.compare('NewPassword1!', updateData.password)).toBe(
        true,
      );
      expect(updateData.emailVerifiedAt).toBeInstanceOf(Date);
      expect(sessionService.revokeAllForCustomer).toHaveBeenCalledWith(
        'cust-1',
        tx,
      );
      expect(tokenService.invalidateUnusedTokens).toHaveBeenCalledWith(
        'cust-1',
        CUSTOMER_AUTH_TOKEN_TYPE.PASSWORD_RESET,
        tx,
      );
    });
  });

  describe('verifyEmail (Y3 guest order merge) & resendVerificationEmail', () => {
    it('verifies email atomically, transfers matching guest orders in the same transaction, annotates guest records without deleting them, and logs audit', async () => {
      tokenService.consumeToken.mockResolvedValueOnce(null);
      await expect(service.verifyEmail({ token: 'bad' })).rejects.toThrow(
        new BadRequestException(CUSTOMER_EMAIL_VERIFY_TOKEN_INVALID_MESSAGE),
      );

      tokenService.consumeToken.mockResolvedValueOnce({
        id: 'tok-v1',
        customerId: 'cust-member-1',
      });
      tx.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-member-1',
        email: 'Ayse@Example.com',
        isActive: true,
        emailVerifiedAt: null,
      });
      tx.customer.findMany.mockResolvedValueOnce([
        { id: 'cust-guest-1', notes: 'Eski not' },
        { id: 'cust-guest-2', notes: null },
      ]);
      tx.order.updateMany.mockResolvedValueOnce({ count: 3 });

      expect(await service.verifyEmail({ token: 'valid-v1' })).toEqual({
        ok: true,
      });

      expect(tx.customer.update).toHaveBeenCalledWith({
        where: { id: 'cust-member-1' },
        data: { emailVerifiedAt: expect.any(Date) },
      });
      expect(tx.customer.findMany).toHaveBeenCalledWith({
        where: {
          id: { not: 'cust-member-1' },
          email: { equals: 'ayse@example.com', mode: 'insensitive' },
          password: null,
          googleId: null,
        },
        select: { id: true, notes: true },
      });
      expect(tx.order.updateMany).toHaveBeenCalledWith({
        where: { customerId: { in: ['cust-guest-1', 'cust-guest-2'] } },
        data: { customerId: 'cust-member-1' },
      });
      expect(tx.customer.update).toHaveBeenCalledWith({
        where: { id: 'cust-guest-1' },
        data: {
          notes: expect.stringContaining('targetCustomerId=cust-member-1'),
        },
      });
      expect(tx.customer.update).toHaveBeenCalledWith({
        where: { id: 'cust-guest-2' },
        data: {
          notes: expect.stringContaining('targetCustomerId=cust-member-1'),
        },
      });
      expect(auditLogsService.log).toHaveBeenCalledWith({
        action: 'CUSTOMER_GUEST_ORDERS_MERGED',
        resource: 'customer',
        resourceId: 'cust-member-1',
        newData: {
          guestCustomerIds: ['cust-guest-1', 'cust-guest-2'],
          movedOrderCount: 3,
        },
      });
    });

    it('resendVerificationEmail returns { ok: true } without resending if already verified, and sends if unverified', async () => {
      prisma.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-1',
        email: 'ayse@example.com',
        firstName: 'Ayşe',
        isActive: true,
        emailVerifiedAt: new Date(),
      });
      expect(await service.resendVerificationEmail('cust-1')).toEqual({
        ok: true,
      });
      expect(emailService.sendCustomerEmailVerification).not.toHaveBeenCalled();

      prisma.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-1',
        email: 'ayse@example.com',
        firstName: 'Ayşe',
        isActive: true,
        emailVerifiedAt: null,
      });
      expect(await service.resendVerificationEmail('cust-1')).toEqual({
        ok: true,
      });
      expect(tokenService.createTokenIfWithinLimit).toHaveBeenCalledWith(
        'cust-1',
        CUSTOMER_AUTH_TOKEN_TYPE.EMAIL_VERIFY,
        EMAIL_VERIFY_TOKEN_TTL_MS,
        PASSWORD_RESET_EMAIL_WINDOW_MS,
        PASSWORD_RESET_EMAIL_MAX_PER_WINDOW,
      );
      expect(emailService.sendCustomerEmailVerification).toHaveBeenCalledTimes(
        1,
      );

      // When per-account limit reached -> returns { ok: true } without sending
      emailService.sendCustomerEmailVerification.mockClear();
      prisma.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-1',
        email: 'ayse@example.com',
        firstName: 'Ayşe',
        isActive: true,
        emailVerifiedAt: null,
      });
      tokenService.createTokenIfWithinLimit.mockResolvedValueOnce(null);
      expect(await service.resendVerificationEmail('cust-1')).toEqual({
        ok: true,
      });
      expect(emailService.sendCustomerEmailVerification).not.toHaveBeenCalled();
    });
  });

  describe('changePassword', () => {
    it('rejects passwordless account with exact 400 message, validates current password, and revokes other sessions except current sid', async () => {
      prisma.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-google',
        password: null,
        isActive: true,
      });
      await expect(
        service.changePassword('cust-google', 'sess-cur', {
          currentPassword: '',
          newPassword: 'NewPassword1!',
        }),
      ).rejects.toThrow(new BadRequestException(CUSTOMER_NO_PASSWORD_MESSAGE));

      const oldHash = await bcrypt.hash('OldPassword1!', 4);
      prisma.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-1',
        password: oldHash,
        isActive: true,
      });
      await expect(
        service.changePassword('cust-1', 'sess-cur', {
          currentPassword: 'WrongPassword!',
          newPassword: 'NewPassword1!',
        }),
      ).rejects.toThrow(
        new BadRequestException(CUSTOMER_CURRENT_PASSWORD_INVALID_MESSAGE),
      );

      prisma.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-1',
        password: oldHash,
        isActive: true,
      });
      const res = await service.changePassword('cust-1', 'sess-cur', {
        currentPassword: 'OldPassword1!',
        newPassword: 'NewPassword1!',
      });
      expect(res).toEqual({ ok: true });
      expect(sessionService.revokeAllExcept).toHaveBeenCalledWith(
        'cust-1',
        'sess-cur',
        tx,
      );
    });
  });

  describe('deleteAccount (O5 + Düşük 9)', () => {
    it('accepts Turkish confirmation variants, locks customer row FOR UPDATE, blocks active order/return, deletes CustomerNote, anonymizes matching guest records, and logs audit', async () => {
      const pwHash = await bcrypt.hash('MySecret123!', 4);

      // Missing password on password-bearing account -> 400
      prisma.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-1',
        password: pwHash,
        isActive: true,
      });
      await expect(
        service.deleteAccount('cust-1', {
          confirmation: CUSTOMER_DELETE_CONFIRMATION,
        }),
      ).rejects.toThrow(
        new BadRequestException(CUSTOMER_DELETE_PASSWORD_REQUIRED_MESSAGE),
      );

      // Wrong password -> 400
      prisma.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-1',
        password: pwHash,
        isActive: true,
      });
      await expect(
        service.deleteAccount('cust-1', {
          confirmation: 'hesabımı sil',
          password: 'WrongPassword!',
        }),
      ).rejects.toThrow(
        new BadRequestException(CUSTOMER_DELETE_PASSWORD_INVALID_MESSAGE),
      );

      // Active order -> 409 (checked inside transaction after FOR UPDATE lock)
      prisma.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-1',
        password: pwHash,
        isActive: true,
      });
      tx.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-1',
        email: 'ayse@example.com',
        emailVerifiedAt: new Date(),
        isActive: true,
      });
      tx.order.findFirst.mockResolvedValueOnce({ id: 'ord-active' });
      await expect(
        service.deleteAccount('cust-1', {
          confirmation: 'HESABIMI SİL',
          password: 'MySecret123!',
        }),
      ).rejects.toThrow(new ConflictException(CUSTOMER_DELETE_BLOCKED_MESSAGE));
      expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
      const lockSql = (
        tx.$queryRaw.mock.calls[0][0] as TemplateStringsArray
      ).join('?');
      expect(lockSql).toContain('SELECT id FROM customers WHERE id =');
      expect(lockSql).toContain('FOR UPDATE');
      expect(tx.order.findFirst).toHaveBeenCalledWith({
        where: {
          customerId: { in: ['cust-1'] },
          status: { in: ACCOUNT_DELETE_BLOCKING_ORDER_STATUSES },
        },
        select: { id: true },
      });

      // Open return on passwordless (Google) account -> 409
      prisma.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-1',
        password: null,
        isActive: true,
      });
      tx.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-1',
        email: 'ayse@example.com',
        emailVerifiedAt: new Date(),
        isActive: true,
      });
      tx.order.findFirst.mockResolvedValueOnce(null);
      tx.return.findFirst.mockResolvedValueOnce({ id: 'ret-open' });
      await expect(
        service.deleteAccount('cust-1', {
          confirmation: 'hesabımı sil',
        }),
      ).rejects.toThrow(new ConflictException(CUSTOMER_DELETE_BLOCKED_MESSAGE));
      expect(tx.return.findFirst).toHaveBeenCalledWith({
        where: {
          order: { customerId: { in: ['cust-1'] } },
          status: { in: ACCOUNT_DELETE_BLOCKING_RETURN_STATUSES },
        },
        select: { id: true },
      });

      // Clean deletion on VERIFIED account -> checks member + guestIds for open orders/returns,
      // anonymizes member + email-matched guest rows (no phone matching),
      // clears guest birthDate/gender/marketingConsent, deletes guest addresses/favorites/notes,
      // permanently deletes customer sessions and auth tokens (KVKK), logs audit
      prisma.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-1',
        password: pwHash,
        isActive: true,
      });
      tx.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-1',
        email: 'Ayse@Example.com',
        emailVerifiedAt: new Date('2026-01-01T00:00:00.000Z'),
        isActive: true,
      });
      tx.customer.findMany.mockResolvedValueOnce([
        { id: 'cust-guest-a' },
        { id: 'cust-guest-b' },
      ]);
      tx.order.findFirst.mockResolvedValueOnce(null);
      tx.return.findFirst.mockResolvedValueOnce(null);

      const res = await service.deleteAccount(
        'cust-1',
        {
          confirmation: 'hesabımı sil',
          password: 'MySecret123!',
        },
        { ip: '198.51.100.7', userAgent: 'Chrome/120' },
      );

      expect(res).toEqual({ ok: true });
      expect(tx.order.findFirst).toHaveBeenLastCalledWith({
        where: {
          customerId: { in: ['cust-1', 'cust-guest-a', 'cust-guest-b'] },
          status: { in: ACCOUNT_DELETE_BLOCKING_ORDER_STATUSES },
        },
        select: { id: true },
      });
      expect(tx.return.findFirst).toHaveBeenLastCalledWith({
        where: {
          order: {
            customerId: { in: ['cust-1', 'cust-guest-a', 'cust-guest-b'] },
          },
          status: { in: ACCOUNT_DELETE_BLOCKING_RETURN_STATUSES },
        },
        select: { id: true },
      });
      expect(tx.customer.update).toHaveBeenCalledWith({
        where: { id: 'cust-1' },
        data: expect.objectContaining({
          firstName: 'Silinmiş',
          lastName: 'Kullanıcı',
          email: null,
          phone: null,
          googleId: null,
          password: null,
          notes: null,
          emailVerifiedAt: null,
          marketingConsent: false,
          isActive: false,
        }),
      });
      expect(tx.customerAddress.deleteMany).toHaveBeenCalledWith({
        where: { customerId: 'cust-1' },
      });
      expect(tx.favorite.deleteMany).toHaveBeenCalledWith({
        where: { customerId: 'cust-1' },
      });
      expect(tx.customerNote.deleteMany).toHaveBeenCalledWith({
        where: { customerId: 'cust-1' },
      });
      // Yalnızca doğrulanmış e-posta ile eşleştirme yapılır (telefon filtresi yoktur)
      expect(tx.customer.findMany).toHaveBeenCalledWith({
        where: {
          id: { not: 'cust-1' },
          password: null,
          googleId: null,
          email: { equals: 'ayse@example.com', mode: 'insensitive' },
        },
        select: { id: true },
      });
      expect(tx.customer.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ['cust-guest-a', 'cust-guest-b'] } },
        data: expect.objectContaining({
          firstName: 'Silinmiş',
          lastName: 'Kullanıcı',
          email: null,
          phone: null,
          birthDate: null,
          gender: null,
          marketingConsent: false,
          marketingConsentAt: null,
          marketingConsentChannel: null,
          isActive: false,
        }),
      });
      expect(tx.customerAddress.deleteMany).toHaveBeenCalledWith({
        where: { customerId: { in: ['cust-guest-a', 'cust-guest-b'] } },
      });
      expect(tx.favorite.deleteMany).toHaveBeenCalledWith({
        where: { customerId: { in: ['cust-guest-a', 'cust-guest-b'] } },
      });
      expect(tx.customerNote.deleteMany).toHaveBeenCalledWith({
        where: { customerId: { in: ['cust-guest-a', 'cust-guest-b'] } },
      });
      expect(sessionService.deleteAllForCustomer).toHaveBeenCalledWith(
        'cust-1',
        tx,
      );
      expect(tokenService.deleteAllForCustomer).toHaveBeenCalledWith(
        'cust-1',
        tx,
      );
      expect(sessionService.revokeAllForCustomer).not.toHaveBeenCalled();
      expect(tokenService.invalidateUnusedTokens).not.toHaveBeenCalled();
      expect(auditLogsService.log).toHaveBeenCalledWith({
        action: 'CUSTOMER_ACCOUNT_DELETED',
        resource: 'customer',
        resourceId: 'cust-1',
        newData: {
          anonymized: true,
          hadPassword: true,
          anonymizedGuestCount: 2,
        },
        ipAddress: '198.51.100.7',
        userAgent: 'Chrome/120',
      });
    });

    it('blocks account deletion with 409 when a matched verified-email guest customer has an active order or open return (Y2)', async () => {
      const pwHash = await bcrypt.hash('MySecret123!', 4);

      // 1) Matched guest has active order -> 409, no anonymization
      prisma.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-member',
        password: pwHash,
        isActive: true,
      });
      tx.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-member',
        email: 'ayse@example.com',
        emailVerifiedAt: new Date('2026-01-01T00:00:00.000Z'),
        isActive: true,
      });
      tx.customer.findMany.mockResolvedValueOnce([
        { id: 'cust-guest-1' },
        { id: 'cust-guest-2' },
      ]);
      tx.order.findFirst.mockResolvedValueOnce({ id: 'ord-guest-active' });
      tx.return.findFirst.mockResolvedValueOnce(null);

      await expect(
        service.deleteAccount('cust-member', {
          confirmation: CUSTOMER_DELETE_CONFIRMATION,
          password: 'MySecret123!',
        }),
      ).rejects.toThrow(new ConflictException(CUSTOMER_DELETE_BLOCKED_MESSAGE));

      expect(tx.order.findFirst).toHaveBeenCalledWith({
        where: {
          customerId: { in: ['cust-member', 'cust-guest-1', 'cust-guest-2'] },
          status: { in: ACCOUNT_DELETE_BLOCKING_ORDER_STATUSES },
        },
        select: { id: true },
      });
      expect(tx.customer.update).not.toHaveBeenCalled();
      expect(tx.customer.updateMany).not.toHaveBeenCalled();

      // 2) Matched guest has open return -> 409, no anonymization
      prisma.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-member',
        password: pwHash,
        isActive: true,
      });
      tx.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-member',
        email: 'ayse@example.com',
        emailVerifiedAt: new Date('2026-01-01T00:00:00.000Z'),
        isActive: true,
      });
      tx.customer.findMany.mockResolvedValueOnce([{ id: 'cust-guest-3' }]);
      tx.order.findFirst.mockResolvedValueOnce(null);
      tx.return.findFirst.mockResolvedValueOnce({ id: 'ret-guest-open' });

      await expect(
        service.deleteAccount('cust-member', {
          confirmation: CUSTOMER_DELETE_CONFIRMATION,
          password: 'MySecret123!',
        }),
      ).rejects.toThrow(new ConflictException(CUSTOMER_DELETE_BLOCKED_MESSAGE));

      expect(tx.return.findFirst).toHaveBeenLastCalledWith({
        where: {
          order: { customerId: { in: ['cust-member', 'cust-guest-3'] } },
          status: { in: ACCOUNT_DELETE_BLOCKING_RETURN_STATUSES },
        },
        select: { id: true },
      });
      expect(tx.customer.update).not.toHaveBeenCalled();
      expect(tx.customer.updateMany).not.toHaveBeenCalled();
    });

    it('does NOT query or anonymize any guest records when deleting an unverified account (emailVerifiedAt === null)', async () => {
      const pwHash = await bcrypt.hash('MySecret123!', 4);
      prisma.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-unverified',
        password: pwHash,
        isActive: true,
      });
      tx.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-unverified',
        email: 'victim@example.com',
        emailVerifiedAt: null,
        isActive: true,
      });
      tx.order.findFirst.mockResolvedValueOnce(null);
      tx.return.findFirst.mockResolvedValueOnce(null);

      const res = await service.deleteAccount('cust-unverified', {
        confirmation: 'HESABIMI SIL',
        password: 'MySecret123!',
      });

      expect(res).toEqual({ ok: true });
      expect(tx.customer.findMany).not.toHaveBeenCalled();
      expect(tx.order.findFirst).toHaveBeenCalledWith({
        where: {
          customerId: { in: ['cust-unverified'] },
          status: { in: ACCOUNT_DELETE_BLOCKING_ORDER_STATUSES },
        },
        select: { id: true },
      });
      expect(tx.customer.updateMany).not.toHaveBeenCalled();
      expect(sessionService.deleteAllForCustomer).toHaveBeenCalledWith(
        'cust-unverified',
        tx,
      );
      expect(tokenService.deleteAllForCustomer).toHaveBeenCalledWith(
        'cust-unverified',
        tx,
      );
      expect(auditLogsService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'CUSTOMER_ACCOUNT_DELETED',
          resourceId: 'cust-unverified',
          newData: expect.objectContaining({
            anonymizedGuestCount: 0,
          }),
        }),
      );
    });
  });
});
