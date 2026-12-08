import { PrismaService } from '../../../prisma/prisma.service';
import {
  CUSTOMER_AUTH_CLEANUP_RETENTION_DAYS,
  CUSTOMER_SESSION_MAX_AGE_MS,
} from './customer-auth.constants';
import { CustomerAuthCleanupJob } from './customer-auth-cleanup.job';

describe('CustomerAuthCleanupJob', () => {
  let job: CustomerAuthCleanupJob;
  let prisma: {
    customerSession: { deleteMany: jest.Mock };
    customerAuthToken: { deleteMany: jest.Mock };
  };

  beforeEach(() => {
    prisma = {
      customerSession: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      customerAuthToken: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    };
    job = new CustomerAuthCleanupJob(prisma as unknown as PrismaService);
  });

  it('deletes revoked/expired sessions and used/expired auth tokens older than 7 days', async () => {
    const fixedNow = new Date('2026-12-20T03:00:00.000Z');
    const expectedCutoff = new Date(
      fixedNow.getTime() -
        CUSTOMER_AUTH_CLEANUP_RETENTION_DAYS * 24 * 60 * 60 * 1000,
    );
    const expectedAbsoluteCutoff = new Date(
      expectedCutoff.getTime() - CUSTOMER_SESSION_MAX_AGE_MS,
    );

    prisma.customerSession.deleteMany.mockResolvedValueOnce({ count: 4 });
    prisma.customerAuthToken.deleteMany.mockResolvedValueOnce({ count: 9 });

    const summary = await job.cleanupExpiredAuthRecords(fixedNow);

    expect(summary).toEqual({
      deletedSessions: 4,
      deletedTokens: 9,
    });
    expect(prisma.customerSession.deleteMany).toHaveBeenCalledWith({
      where: {
        OR: [
          { revokedAt: { lt: expectedCutoff } },
          { expiresAt: { lt: expectedCutoff } },
          { createdAt: { lt: expectedAbsoluteCutoff } },
        ],
      },
    });
    expect(prisma.customerAuthToken.deleteMany).toHaveBeenCalledWith({
      where: {
        OR: [
          { usedAt: { lt: expectedCutoff } },
          { expiresAt: { lt: expectedCutoff } },
        ],
      },
    });
  });

  it('logs at debug level when nothing deleted and at log level when records are deleted', async () => {
    const logger = (
      job as unknown as {
        logger: { debug: jest.Mock; log: jest.Mock; error: jest.Mock };
      }
    ).logger;
    const debugSpy = jest.spyOn(logger, 'debug').mockImplementation();
    const logSpy = jest.spyOn(logger, 'log').mockImplementation();

    await job.cleanupExpiredAuthRecords();
    expect(debugSpy).toHaveBeenCalledTimes(1);
    expect(logSpy).not.toHaveBeenCalled();

    debugSpy.mockClear();
    prisma.customerSession.deleteMany.mockResolvedValueOnce({ count: 2 });
    prisma.customerAuthToken.deleteMany.mockResolvedValueOnce({ count: 0 });

    await job.cleanupExpiredAuthRecords();
    expect(logSpy).toHaveBeenCalledTimes(1);
    expect(debugSpy).not.toHaveBeenCalled();
  });

  it('catches and logs unexpected database errors without throwing', async () => {
    const logger = (job as unknown as { logger: { error: jest.Mock } }).logger;
    const errorSpy = jest.spyOn(logger, 'error').mockImplementation();

    prisma.customerSession.deleteMany.mockRejectedValueOnce(
      new Error('DB connection lost'),
    );

    const summary = await job.cleanupExpiredAuthRecords();
    expect(summary).toEqual({ deletedSessions: 0, deletedTokens: 0 });
    expect(errorSpy).toHaveBeenCalledTimes(1);
  });
});
