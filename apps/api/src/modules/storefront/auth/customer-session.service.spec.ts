import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  CUSTOMER_JWT_TYPE,
  CUSTOMER_REFRESH_REUSE_MESSAGE,
  CUSTOMER_SESSION_INVALID_MESSAGE,
  CUSTOMER_SESSION_MAX_AGE_MS,
  CUSTOMER_SESSION_USER_AGENT_MAX_LENGTH,
  REFRESH_REUSE_GRACE_MS,
} from './customer-auth.constants';
import { hashOpaqueToken } from './customer-auth-cookie.util';
import { CustomerSessionService } from './customer-session.service';

describe('CustomerSessionService', () => {
  let service: CustomerSessionService;
  let prisma: {
    customer: {
      count: jest.Mock;
    };
    customerSession: {
      create: jest.Mock;
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      updateMany: jest.Mock;
      deleteMany: jest.Mock;
    };
  };
  let jwtService: { sign: jest.Mock };
  let configService: { get: jest.Mock };

  const activeCustomer = {
    id: 'cust-1',
    firstName: 'Ayşe',
    lastName: 'Yılmaz',
    email: 'ayse@example.com',
    phone: null,
    isActive: true,
    groupId: null,
    marketingConsent: true,
    emailVerifiedAt: new Date(),
  };

  beforeEach(() => {
    prisma = {
      customer: {
        count: jest.fn().mockResolvedValue(1),
      },
      customerSession: {
        create: jest.fn().mockResolvedValue({ id: 'sess-1' }),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    jwtService = {
      sign: jest.fn().mockReturnValue('signed-access-jwt'),
    };
    configService = {
      get: jest.fn((key: string) => {
        if (key === 'app.customerRefreshTtlDays') return 30;
        if (key === 'app.nodeEnv') return 'development';
        return undefined;
      }),
    };

    service = new CustomerSessionService(
      prisma as unknown as PrismaService,
      jwtService as unknown as JwtService,
      configService as unknown as ConfigService,
    );
  });

  it('creates a stable session with sha256-hashed 32-byte base64url token, truncated userAgent, and customer JWT payload', async () => {
    const longUa = 'Mozilla/5.0 ' + 'x'.repeat(400);

    const result = await service.createSession('cust-1', {
      userAgent: longUa,
      ip: '198.51.100.10',
    });

    expect(result.sessionId).toBe('sess-1');
    expect(result.accessToken).toBe('signed-access-jwt');
    expect(result.refreshToken).toMatch(/^[A-Za-z0-9_-]{43}$/);

    const createArg = prisma.customerSession.create.mock.calls[0][0];
    expect(createArg.data.customerId).toBe('cust-1');
    expect(createArg.data).not.toHaveProperty('familyId');
    expect(createArg.data.refreshTokenHash).toBe(
      hashOpaqueToken(result.refreshToken),
    );
    expect(createArg.data.refreshTokenHash).not.toBe(result.refreshToken);
    expect(createArg.data.userAgent).toHaveLength(
      CUSTOMER_SESSION_USER_AGENT_MAX_LENGTH,
    );
    expect(createArg.data.ip).toBe('198.51.100.10');

    expect(jwtService.sign).toHaveBeenCalledWith({
      sub: 'cust-1',
      typ: CUSTOMER_JWT_TYPE,
      sid: 'sess-1',
    });
  });

  it('rotates valid refresh token in-place on the SAME session row, keeping sid stable, saving previousTokenHash + rotatedAt, and clearing displacedTokenHash/displacedAt', async () => {
    const rawToken = 'valid-refresh-token-raw';
    const rawHash = hashOpaqueToken(rawToken);
    prisma.customerSession.findFirst.mockResolvedValueOnce({
      id: 'sess-stable',
      customerId: 'cust-1',
      refreshTokenHash: rawHash,
      previousTokenHash: null,
      rotatedAt: null,
      displacedTokenHash: hashOpaqueToken('old-displaced'),
      displacedAt: new Date(Date.now() - 5_000),
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      createdAt: new Date(Date.now() - 10_000),
      userAgent: 'OldUA',
      ip: '10.0.0.1',
      customer: activeCustomer,
    });

    const rotated = await service.rotateSession(rawToken, {
      userAgent: 'NewUA',
      ip: '10.0.0.2',
    });

    expect(rotated.sessionId).toBe('sess-stable');
    expect(rotated.accessToken).toBe('signed-access-jwt');
    expect(rotated.refreshToken).toBeTruthy();
    expect(rotated.refreshToken).not.toBe(rawToken);
    expect(rotated.customer).toEqual({
      id: 'cust-1',
      firstName: 'Ayşe',
      lastName: 'Yılmaz',
      email: 'ayse@example.com',
      phone: null,
      emailVerified: true,
      hasPassword: true,
      marketingConsent: true,
    });
    expect(rotated.customer).not.toHaveProperty('password');

    expect(prisma.customerSession.findFirst).toHaveBeenCalledWith({
      where: {
        OR: [
          { refreshTokenHash: rawHash },
          { previousTokenHash: rawHash },
          { displacedTokenHash: rawHash },
        ],
      },
      select: expect.objectContaining({
        displacedTokenHash: true,
        displacedAt: true,
      }),
    });

    expect(prisma.customerSession.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'sess-stable',
        refreshTokenHash: rawHash,
        revokedAt: null,
      },
      data: expect.objectContaining({
        refreshTokenHash: hashOpaqueToken(rotated.refreshToken as string),
        previousTokenHash: rawHash,
        rotatedAt: expect.any(Date),
        displacedTokenHash: null,
        displacedAt: null,
        expiresAt: expect.any(Date),
        lastUsedAt: expect.any(Date),
        userAgent: 'NewUA',
        ip: '10.0.0.2',
      }),
    });
    expect(prisma.customerSession.create).not.toHaveBeenCalled();
    expect(jwtService.sign).toHaveBeenCalledWith({
      sub: 'cust-1',
      typ: CUSTOMER_JWT_TYPE,
      sid: 'sess-stable',
    });
    expect(prisma.customer.count).toHaveBeenCalledWith({
      where: { id: 'cust-1', password: { not: null } },
    });
  });

  it('uses a 30-second grace window and atomically issues a NEW refresh token when User-Agent matches, recording displacedTokenHash + displacedAt without changing previousTokenHash or rotatedAt', async () => {
    expect(REFRESH_REUSE_GRACE_MS).toBe(30_000);

    const previousRawToken = 'just-rotated-token';
    const previousHash = hashOpaqueToken(previousRawToken);
    const currentHash = hashOpaqueToken('newer-token');
    const originalRotatedAt = new Date(Date.now() - 5_000); // 5 sn önce (30 sn grace içinde)
    prisma.customerSession.findFirst.mockResolvedValueOnce({
      id: 'sess-stable',
      customerId: 'cust-1',
      refreshTokenHash: currentHash,
      previousTokenHash: previousHash,
      rotatedAt: originalRotatedAt,
      displacedTokenHash: null,
      displacedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      createdAt: new Date(Date.now() - 100_000),
      userAgent: 'Mozilla/5.0 Chrome/120',
      ip: '10.0.0.1',
      customer: activeCustomer,
    });
    prisma.customer.count.mockResolvedValueOnce(0);

    const result = await service.rotateSession(previousRawToken, {
      userAgent: 'Mozilla/5.0 Chrome/120',
      ip: '10.0.0.9',
    });

    expect(result.sessionId).toBe('sess-stable');
    expect(result.accessToken).toBe('signed-access-jwt');
    expect(result.refreshToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(result.refreshToken).not.toBe(previousRawToken);
    expect(result.customer.hasPassword).toBe(false);

    expect(prisma.customerSession.updateMany).toHaveBeenCalledTimes(1);
    const updateArg = prisma.customerSession.updateMany.mock.calls[0][0];
    expect(updateArg.where).toEqual({
      id: 'sess-stable',
      previousTokenHash: previousHash,
      refreshTokenHash: currentHash,
      revokedAt: null,
      rotatedAt: { gte: expect.any(Date) },
    });
    expect(updateArg.data).toEqual(
      expect.objectContaining({
        refreshTokenHash: hashOpaqueToken(result.refreshToken as string),
        displacedTokenHash: currentHash,
        displacedAt: expect.any(Date),
        expiresAt: expect.any(Date),
        lastUsedAt: expect.any(Date),
        ip: '10.0.0.9',
      }),
    );
    // previousTokenHash değiştirilmez ve rotatedAt uzatılmaz
    expect(updateArg.data).not.toHaveProperty('previousTokenHash');
    expect(updateArg.data).not.toHaveProperty('rotatedAt');
  });

  it('falls back to access-token-only (refreshToken: null, no DB write) on grace hit when request User-Agent differs or is missing', async () => {
    const previousRawToken = 'grace-diff-ua-token';
    const previousHash = hashOpaqueToken(previousRawToken);
    const currentHash = hashOpaqueToken('current-token-t2');
    const sessionRow = {
      id: 'sess-ua-check',
      customerId: 'cust-1',
      refreshTokenHash: currentHash,
      previousTokenHash: previousHash,
      rotatedAt: new Date(Date.now() - 5_000),
      displacedTokenHash: null,
      displacedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      createdAt: new Date(Date.now() - 100_000),
      userAgent: 'Mozilla/5.0 Chrome/120',
      ip: '10.0.0.1',
      customer: activeCustomer,
    };

    // Different UA -> access-only fallback
    prisma.customerSession.findFirst.mockResolvedValueOnce(sessionRow);
    const diffUaResult = await service.rotateSession(previousRawToken, {
      userAgent: 'AttackerClient/1.0',
      ip: '198.51.100.99',
    });
    expect(diffUaResult.sessionId).toBe('sess-ua-check');
    expect(diffUaResult.accessToken).toBe('signed-access-jwt');
    expect(diffUaResult.refreshToken).toBeNull();
    expect(prisma.customerSession.updateMany).not.toHaveBeenCalled();

    // Missing UA -> access-only fallback
    prisma.customerSession.findFirst.mockResolvedValueOnce(sessionRow);
    const missingUaResult = await service.rotateSession(previousRawToken);
    expect(missingUaResult.accessToken).toBe('signed-access-jwt');
    expect(missingUaResult.refreshToken).toBeNull();
    expect(prisma.customerSession.updateMany).not.toHaveBeenCalled();

    // Null stored UA + null request UA -> fail-closed access-only fallback
    prisma.customerSession.findFirst.mockResolvedValueOnce({
      ...sessionRow,
      userAgent: null,
    });
    const nullBothResult = await service.rotateSession(previousRawToken, {
      userAgent: null,
    });
    expect(nullBothResult.accessToken).toBe('signed-access-jwt');
    expect(nullBothResult.refreshToken).toBeNull();
    expect(prisma.customerSession.updateMany).not.toHaveBeenCalled();
  });

  it('throws 401 without revoking when grace conditional updateMany loses a race (count === 0)', async () => {
    const previousRawToken = 'grace-lost-race';
    const previousHash = hashOpaqueToken(previousRawToken);
    prisma.customerSession.findFirst.mockResolvedValueOnce({
      id: 'sess-grace-race',
      customerId: 'cust-1',
      refreshTokenHash: hashOpaqueToken('newer-token'),
      previousTokenHash: previousHash,
      rotatedAt: new Date(Date.now() - 5_000),
      displacedTokenHash: null,
      displacedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      createdAt: new Date(Date.now() - 100_000),
      userAgent: 'UA',
      ip: '10.0.0.1',
      customer: activeCustomer,
    });
    prisma.customerSession.updateMany.mockResolvedValueOnce({ count: 0 });

    await expect(
      service.rotateSession(previousRawToken, { userAgent: 'UA' }),
    ).rejects.toThrow(
      new UnauthorizedException(CUSTOMER_SESSION_INVALID_MESSAGE),
    );
    expect(prisma.customerSession.updateMany).toHaveBeenCalledTimes(1);
  });

  it('returns 401 without revoking when displacedTokenHash is presented within the 30s grace window (benign tab race)', async () => {
    const displacedRawToken = 'displaced-t2-in-grace';
    const displacedHash = hashOpaqueToken(displacedRawToken);
    prisma.customerSession.findFirst.mockResolvedValueOnce({
      id: 'sess-displaced-grace',
      customerId: 'cust-1',
      refreshTokenHash: hashOpaqueToken('t3-current'),
      previousTokenHash: hashOpaqueToken('t1-prev'),
      rotatedAt: new Date(Date.now() - 10_000),
      displacedTokenHash: displacedHash,
      displacedAt: new Date(Date.now() - 5_000),
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      createdAt: new Date(Date.now() - 100_000),
      userAgent: 'UA',
      ip: '10.0.0.1',
      customer: activeCustomer,
    });

    await expect(
      service.rotateSession(displacedRawToken, { userAgent: 'UA' }),
    ).rejects.toThrow(
      new UnauthorizedException(CUSTOMER_SESSION_INVALID_MESSAGE),
    );
    expect(prisma.customerSession.updateMany).not.toHaveBeenCalled();
  });

  it('revokes session and throws reuse 401 when displacedTokenHash is presented outside the 30s grace window', async () => {
    const displacedRawToken = 'displaced-t2-outside-grace';
    const displacedHash = hashOpaqueToken(displacedRawToken);
    prisma.customerSession.findFirst.mockResolvedValueOnce({
      id: 'sess-displaced-reuse',
      customerId: 'cust-1',
      refreshTokenHash: hashOpaqueToken('t3-attacker'),
      previousTokenHash: hashOpaqueToken('t1-prev'),
      rotatedAt: new Date(Date.now() - REFRESH_REUSE_GRACE_MS - 10_000),
      displacedTokenHash: displacedHash,
      displacedAt: new Date(Date.now() - REFRESH_REUSE_GRACE_MS - 5_000),
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      createdAt: new Date(Date.now() - 200_000),
      userAgent: 'UA',
      ip: '10.0.0.1',
      customer: activeCustomer,
    });

    await expect(
      service.rotateSession(displacedRawToken, { userAgent: 'UA' }),
    ).rejects.toThrow(
      new UnauthorizedException(CUSTOMER_REFRESH_REUSE_MESSAGE),
    );

    expect(prisma.customerSession.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'sess-displaced-reuse',
        revokedAt: null,
      },
      data: {
        revokedAt: expect.any(Date),
      },
    });
  });

  it('handles concurrent double-refresh race: loser re-reads row and atomically issues new refresh token via grace path when UA matches without revoking', async () => {
    const rawToken = 'raced-token';
    const rawHash = hashOpaqueToken(rawToken);
    const winnerHash = hashOpaqueToken('winner-new-token');
    prisma.customerSession.findFirst.mockResolvedValueOnce({
      id: 'sess-race',
      customerId: 'cust-1',
      refreshTokenHash: rawHash,
      previousTokenHash: null,
      rotatedAt: null,
      displacedTokenHash: null,
      displacedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      createdAt: new Date(Date.now() - 10_000),
      userAgent: 'UA',
      ip: '10.0.0.1',
      customer: activeCustomer,
    });
    // 1) Kazanan sekme normal updateMany ile satırı zaten güncelledi -> kaybeden count: 0 alır
    // 2) Kaybeden sekme grace yolunda conditional updateMany ile yeni refresh token üretir -> count: 1
    prisma.customerSession.updateMany
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 1 });
    // Kaybeden sekme satırı yeniden okur -> previousTokenHash eşleşir ve rotatedAt grace içindedir
    prisma.customerSession.findUnique.mockResolvedValueOnce({
      id: 'sess-race',
      customerId: 'cust-1',
      refreshTokenHash: winnerHash,
      previousTokenHash: rawHash,
      rotatedAt: new Date(Date.now() - 500),
      displacedTokenHash: null,
      displacedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      createdAt: new Date(Date.now() - 10_000),
      userAgent: 'UA',
      ip: '10.0.0.1',
      customer: activeCustomer,
    });

    const result = await service.rotateSession(rawToken, { userAgent: 'UA' });

    expect(result.sessionId).toBe('sess-race');
    expect(result.accessToken).toBe('signed-access-jwt');
    expect(result.refreshToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(result.refreshToken).not.toBe(rawToken);
    expect(prisma.customerSession.updateMany).toHaveBeenCalledTimes(2);
    const graceUpdateArg = prisma.customerSession.updateMany.mock.calls[1][0];
    expect(graceUpdateArg.where).toEqual({
      id: 'sess-race',
      previousTokenHash: rawHash,
      refreshTokenHash: winnerHash,
      revokedAt: null,
      rotatedAt: { gte: expect.any(Date) },
    });
    expect(graceUpdateArg.data).toEqual(
      expect.objectContaining({
        displacedTokenHash: winnerHash,
        displacedAt: expect.any(Date),
      }),
    );
    expect(graceUpdateArg.data).not.toHaveProperty('previousTokenHash');
    expect(graceUpdateArg.data).not.toHaveProperty('rotatedAt');
    expect(graceUpdateArg.data).not.toHaveProperty('revokedAt');
  });

  it('yields only 401 (no revocation) when a token displaced by a concurrent grace hit loses a race within grace', async () => {
    const orphanedToken = 'tab-a-orphaned-token';
    const orphanedHash = hashOpaqueToken(orphanedToken);
    const prevHash = hashOpaqueToken('original-t0');
    const originalRotatedAt = new Date(Date.now() - 2_000);

    prisma.customerSession.findFirst.mockResolvedValueOnce({
      id: 'sess-orphan',
      customerId: 'cust-1',
      refreshTokenHash: orphanedHash,
      previousTokenHash: prevHash,
      rotatedAt: originalRotatedAt,
      displacedTokenHash: null,
      displacedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      createdAt: new Date(Date.now() - 10_000),
      userAgent: 'UA',
      ip: '10.0.0.1',
      customer: activeCustomer,
    });
    prisma.customerSession.updateMany.mockResolvedValueOnce({ count: 0 });
    prisma.customerSession.findUnique.mockResolvedValueOnce({
      id: 'sess-orphan',
      customerId: 'cust-1',
      refreshTokenHash: hashOpaqueToken('tab-b-grace-new-token'),
      previousTokenHash: prevHash,
      rotatedAt: originalRotatedAt,
      displacedTokenHash: orphanedHash,
      displacedAt: new Date(Date.now() - 500),
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      createdAt: new Date(Date.now() - 10_000),
      userAgent: 'UA',
      ip: '10.0.0.1',
      customer: activeCustomer,
    });

    await expect(service.rotateSession(orphanedToken)).rejects.toThrow(
      new UnauthorizedException(CUSTOMER_SESSION_INVALID_MESSAGE),
    );
    // İptal updateMany çağrılmamalı
    expect(prisma.customerSession.updateMany).toHaveBeenCalledTimes(1);
  });

  it('revokes session and throws 401 on previousTokenHash outside grace window (genuine reuse)', async () => {
    const reusedToken = 'old-rotated-token';
    const reusedHash = hashOpaqueToken(reusedToken);
    prisma.customerSession.findFirst.mockResolvedValueOnce({
      id: 'sess-compromised',
      customerId: 'cust-1',
      refreshTokenHash: hashOpaqueToken('current-token'),
      previousTokenHash: reusedHash,
      rotatedAt: new Date(Date.now() - REFRESH_REUSE_GRACE_MS - 5_000),
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      createdAt: new Date(Date.now() - 200_000),
      customer: activeCustomer,
    });

    await expect(service.rotateSession(reusedToken)).rejects.toThrow(
      new UnauthorizedException(CUSTOMER_REFRESH_REUSE_MESSAGE),
    );

    expect(prisma.customerSession.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'sess-compromised',
        revokedAt: null,
      },
      data: {
        revokedAt: expect.any(Date),
      },
    });
  });

  it('revokes session on concurrent race if re-read shows token is no longer previousTokenHash or outside grace', async () => {
    const rawToken = 'double-rotated-race';
    const rawHash = hashOpaqueToken(rawToken);
    prisma.customerSession.findFirst.mockResolvedValueOnce({
      id: 'sess-race-2',
      customerId: 'cust-1',
      refreshTokenHash: rawHash,
      previousTokenHash: null,
      rotatedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      createdAt: new Date(Date.now() - 10_000),
      customer: activeCustomer,
    });
    prisma.customerSession.updateMany
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 1 });
    prisma.customerSession.findUnique.mockResolvedValueOnce({
      id: 'sess-race-2',
      customerId: 'cust-1',
      refreshTokenHash: hashOpaqueToken('third-token'),
      previousTokenHash: hashOpaqueToken('second-token'),
      rotatedAt: new Date(Date.now() - 1_000),
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      createdAt: new Date(Date.now() - 10_000),
      customer: activeCustomer,
    });

    await expect(service.rotateSession(rawToken)).rejects.toThrow(
      new UnauthorizedException(CUSTOMER_REFRESH_REUSE_MESSAGE),
    );

    expect(prisma.customerSession.updateMany).toHaveBeenLastCalledWith({
      where: {
        id: 'sess-race-2',
        revokedAt: null,
      },
      data: {
        revokedAt: expect.any(Date),
      },
    });
  });

  it('rejects unknown, revoked, sliding-expired, absolute-max-age-expired (90 days), or inactive customer refresh tokens with 401', async () => {
    // Unknown token
    prisma.customerSession.findFirst.mockResolvedValueOnce(null);
    await expect(service.rotateSession('missing')).rejects.toThrow(
      new UnauthorizedException(CUSTOMER_SESSION_INVALID_MESSAGE),
    );

    // Revoked session
    prisma.customerSession.findFirst.mockResolvedValueOnce({
      id: 'sess-revoked',
      customerId: 'cust-1',
      refreshTokenHash: hashOpaqueToken('revoked'),
      previousTokenHash: null,
      rotatedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: new Date(Date.now() - 5_000),
      createdAt: new Date(Date.now() - 10_000),
      customer: activeCustomer,
    });
    await expect(service.rotateSession('revoked')).rejects.toThrow(
      new UnauthorizedException(CUSTOMER_SESSION_INVALID_MESSAGE),
    );

    // Sliding-expired
    prisma.customerSession.findFirst.mockResolvedValueOnce({
      id: 'sess-exp',
      customerId: 'cust-1',
      refreshTokenHash: hashOpaqueToken('expired'),
      previousTokenHash: null,
      rotatedAt: null,
      expiresAt: new Date(Date.now() - 1_000),
      revokedAt: null,
      createdAt: new Date(Date.now() - 10_000),
      customer: activeCustomer,
    });
    await expect(service.rotateSession('expired')).rejects.toThrow(
      new UnauthorizedException(CUSTOMER_SESSION_INVALID_MESSAGE),
    );

    // Absolute 90-day max age exceeded even though sliding expiresAt is still in the future
    prisma.customerSession.findFirst.mockResolvedValueOnce({
      id: 'sess-too-old',
      customerId: 'cust-1',
      refreshTokenHash: hashOpaqueToken('too-old'),
      previousTokenHash: null,
      rotatedAt: null,
      expiresAt: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
      revokedAt: null,
      createdAt: new Date(Date.now() - CUSTOMER_SESSION_MAX_AGE_MS - 1_000),
      customer: activeCustomer,
    });
    await expect(service.rotateSession('too-old')).rejects.toThrow(
      new UnauthorizedException(CUSTOMER_SESSION_INVALID_MESSAGE),
    );

    // Inactive customer
    prisma.customerSession.findFirst.mockResolvedValueOnce({
      id: 'sess-inactive',
      customerId: 'cust-1',
      refreshTokenHash: hashOpaqueToken('inactive'),
      previousTokenHash: null,
      rotatedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      createdAt: new Date(Date.now() - 10_000),
      customer: { ...activeCustomer, isActive: false },
    });
    await expect(service.rotateSession('inactive')).rejects.toThrow(
      new UnauthorizedException(CUSTOMER_SESSION_INVALID_MESSAGE),
    );
  });

  it('supports idempotent single revocation (matching current, previous, or displaced hash), revokeAllForCustomer, and revokeAllExcept', async () => {
    await service.revokeByRefreshToken(null);
    expect(prisma.customerSession.updateMany).not.toHaveBeenCalled();

    const expectedHash = hashOpaqueToken('some-rt');
    await service.revokeByRefreshToken('some-rt');
    expect(prisma.customerSession.updateMany).toHaveBeenCalledWith({
      where: {
        OR: [
          { refreshTokenHash: expectedHash },
          { previousTokenHash: expectedHash },
          { displacedTokenHash: expectedHash },
        ],
        revokedAt: null,
      },
      data: { revokedAt: expect.any(Date) },
    });

    await service.revokeAllForCustomer('cust-1');
    expect(prisma.customerSession.updateMany).toHaveBeenCalledWith({
      where: { customerId: 'cust-1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });

    await service.revokeAllExcept('cust-1', 'sess-current');
    expect(prisma.customerSession.updateMany).toHaveBeenCalledWith({
      where: {
        customerId: 'cust-1',
        revokedAt: null,
        id: { not: 'sess-current' },
      },
      data: { revokedAt: expect.any(Date) },
    });

    await service.deleteAllForCustomer('cust-1');
    expect(prisma.customerSession.deleteMany).toHaveBeenCalledWith({
      where: { customerId: 'cust-1' },
    });
  });

  it('derives refresh cookie path from configured API prefix', () => {
    expect(service.getRefreshCookiePath()).toBe('/api/store/auth');

    configService.get.mockImplementation((key: string) => {
      if (key === 'app.apiPrefix') return 'v2';
      return undefined;
    });
    expect(service.getRefreshCookiePath()).toBe('/v2/store/auth');

    configService.get.mockImplementation((key: string) => {
      if (key === 'app.customerRefreshCookiePath') return '/custom/store/auth';
      return undefined;
    });
    expect(service.getRefreshCookiePath()).toBe('/custom/store/auth');
  });
});
