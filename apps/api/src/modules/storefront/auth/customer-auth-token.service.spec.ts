import { PrismaService } from '../../../prisma/prisma.service';
import {
  CUSTOMER_AUTH_TOKEN_TYPE,
  PASSWORD_RESET_EMAIL_WINDOW_MS,
  PASSWORD_RESET_TOKEN_TTL_MS,
} from './customer-auth.constants';
import { hashOpaqueToken } from './customer-auth-cookie.util';
import { CustomerAuthTokenService } from './customer-auth-token.service';

describe('CustomerAuthTokenService', () => {
  let service: CustomerAuthTokenService;
  let tx: {
    $executeRaw: jest.Mock;
    customerAuthToken: {
      count: jest.Mock;
      create: jest.Mock;
      findUnique: jest.Mock;
      updateMany: jest.Mock;
      deleteMany: jest.Mock;
    };
  };
  let prisma: {
    $transaction: jest.Mock;
    customerAuthToken: {
      count: jest.Mock;
      create: jest.Mock;
      findUnique: jest.Mock;
      updateMany: jest.Mock;
      deleteMany: jest.Mock;
    };
  };

  beforeEach(() => {
    const tokenDelegates = {
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn().mockResolvedValue({ id: 'tok-1' }),
      findUnique: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
    };
    tx = {
      $executeRaw: jest.fn().mockResolvedValue(1),
      customerAuthToken: {
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn().mockResolvedValue({ id: 'tok-1' }),
        findUnique: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    };
    prisma = {
      $transaction: jest.fn((cb: (client: typeof tx) => Promise<unknown>) =>
        cb(tx),
      ),
      customerAuthToken: tokenDelegates,
    };
    service = new CustomerAuthTokenService(prisma as unknown as PrismaService);
  });

  it('acquires advisory lock, invalidates unused tokens of same type, and persists only sha256 hash', async () => {
    const before = Date.now();
    const { rawToken, expiresAt } = await service.createToken(
      'cust-1',
      CUSTOMER_AUTH_TOKEN_TYPE.PASSWORD_RESET,
      PASSWORD_RESET_TOKEN_TTL_MS,
    );

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    const lockSql = (
      tx.$executeRaw.mock.calls[0][0] as TemplateStringsArray
    ).join('?');
    expect(lockSql).toContain('pg_advisory_xact_lock(hashtext(');
    expect(tx.$executeRaw.mock.calls[0][1]).toBe(
      'auth-token:cust-1:PASSWORD_RESET',
    );

    // Önce kullanılmamış aynı tip token'lar geçersizleştirilir
    expect(tx.customerAuthToken.updateMany).toHaveBeenCalledWith({
      where: {
        customerId: 'cust-1',
        usedAt: null,
        type: 'PASSWORD_RESET',
      },
      data: { usedAt: expect.any(Date) },
    });
    expect(
      tx.customerAuthToken.updateMany.mock.invocationCallOrder[0],
    ).toBeLessThan(tx.customerAuthToken.create.mock.invocationCallOrder[0]);

    expect(rawToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(expiresAt.getTime()).toBeGreaterThanOrEqual(
      before + PASSWORD_RESET_TOKEN_TTL_MS - 50,
    );
    expect(tx.customerAuthToken.create).toHaveBeenCalledWith({
      data: {
        customerId: 'cust-1',
        type: 'PASSWORD_RESET',
        tokenHash: hashOpaqueToken(rawToken),
        expiresAt,
      },
    });
  });

  it('createTokenIfWithinLimit runs lock + count + invalidate + create atomically and returns null when limit reached', async () => {
    // Limit aşıldığında null döner, eski token'ları iptal etmez ve yeni token oluşturmaz
    tx.customerAuthToken.count.mockResolvedValueOnce(3);
    const blocked = await service.createTokenIfWithinLimit(
      'cust-1',
      CUSTOMER_AUTH_TOKEN_TYPE.PASSWORD_RESET,
      PASSWORD_RESET_TOKEN_TTL_MS,
      PASSWORD_RESET_EMAIL_WINDOW_MS,
      3,
    );
    expect(blocked).toBeNull();
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(tx.$executeRaw.mock.calls[0][1]).toBe(
      'auth-token:cust-1:PASSWORD_RESET',
    );
    expect(tx.customerAuthToken.updateMany).not.toHaveBeenCalled();
    expect(tx.customerAuthToken.create).not.toHaveBeenCalled();

    // Limit altında: önceki kullanılmamış token'ları geçersizleştirip yeni token oluşturur
    tx.customerAuthToken.count.mockResolvedValueOnce(2);
    const issued = await service.createTokenIfWithinLimit(
      'cust-1',
      CUSTOMER_AUTH_TOKEN_TYPE.EMAIL_VERIFY,
      PASSWORD_RESET_TOKEN_TTL_MS,
      PASSWORD_RESET_EMAIL_WINDOW_MS,
      3,
    );
    expect(issued).not.toBeNull();
    expect(tx.$executeRaw.mock.calls[1][1]).toBe(
      'auth-token:cust-1:EMAIL_VERIFY',
    );
    expect(tx.customerAuthToken.updateMany).toHaveBeenCalledWith({
      where: {
        customerId: 'cust-1',
        usedAt: null,
        type: 'EMAIL_VERIFY',
      },
      data: { usedAt: expect.any(Date) },
    });
    expect(tx.customerAuthToken.create).toHaveBeenCalledTimes(1);
  });

  it('deletes all auth tokens for a customer (KVKK account deletion)', async () => {
    await service.deleteAllForCustomer('cust-1');
    expect(prisma.customerAuthToken.deleteMany).toHaveBeenCalledWith({
      where: { customerId: 'cust-1' },
    });

    await service.deleteAllForCustomer('cust-2', tx as never);
    expect(tx.customerAuthToken.deleteMany).toHaveBeenCalledWith({
      where: { customerId: 'cust-2' },
    });
  });

  it('atomically consumes a valid single-use token and rejects second use', async () => {
    const rawToken = 'single-use-raw-token';
    const expectedHash = hashOpaqueToken(rawToken);

    prisma.customerAuthToken.updateMany.mockResolvedValueOnce({ count: 1 });
    prisma.customerAuthToken.findUnique.mockResolvedValueOnce({
      id: 'tok-1',
      customerId: 'cust-1',
    });

    const first = await service.consumeToken(
      rawToken,
      CUSTOMER_AUTH_TOKEN_TYPE.EMAIL_VERIFY,
    );
    expect(first).toEqual({ id: 'tok-1', customerId: 'cust-1' });
    expect(prisma.customerAuthToken.updateMany).toHaveBeenCalledWith({
      where: {
        tokenHash: expectedHash,
        type: 'EMAIL_VERIFY',
        usedAt: null,
        expiresAt: { gt: expect.any(Date) },
      },
      data: { usedAt: expect.any(Date) },
    });

    // Second attempt: updateMany matches 0 rows (already used)
    prisma.customerAuthToken.updateMany.mockResolvedValueOnce({ count: 0 });
    const second = await service.consumeToken(
      rawToken,
      CUSTOMER_AUTH_TOKEN_TYPE.EMAIL_VERIFY,
    );
    expect(second).toBeNull();
  });

  it('checks usability and counts recent tokens within window', async () => {
    prisma.customerAuthToken.count.mockResolvedValueOnce(3);
    const count = await service.countRecentTokens(
      'cust-1',
      CUSTOMER_AUTH_TOKEN_TYPE.PASSWORD_RESET,
      PASSWORD_RESET_EMAIL_WINDOW_MS,
    );
    expect(count).toBe(3);

    prisma.customerAuthToken.findUnique.mockResolvedValueOnce({
      type: 'PASSWORD_RESET',
      usedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    });
    expect(
      await service.isTokenUsable(
        'tok',
        CUSTOMER_AUTH_TOKEN_TYPE.PASSWORD_RESET,
      ),
    ).toBe(true);

    // Wrong type rejected
    prisma.customerAuthToken.findUnique.mockResolvedValueOnce({
      type: 'EMAIL_VERIFY',
      usedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    });
    expect(
      await service.isTokenUsable(
        'tok',
        CUSTOMER_AUTH_TOKEN_TYPE.PASSWORD_RESET,
      ),
    ).toBe(false);

    // Expired rejected
    prisma.customerAuthToken.findUnique.mockResolvedValueOnce({
      type: 'PASSWORD_RESET',
      usedAt: null,
      expiresAt: new Date(Date.now() - 1000),
    });
    expect(
      await service.isTokenUsable(
        'tok',
        CUSTOMER_AUTH_TOKEN_TYPE.PASSWORD_RESET,
      ),
    ).toBe(false);
  });
});
