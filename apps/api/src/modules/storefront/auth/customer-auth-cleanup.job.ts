import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  CUSTOMER_AUTH_CLEANUP_RETENTION_DAYS,
  CUSTOMER_SESSION_MAX_AGE_MS,
} from './customer-auth.constants';

const DAY_MS = 24 * 60 * 60 * 1000;
const RETENTION_MS = CUSTOMER_AUTH_CLEANUP_RETENTION_DAYS * DAY_MS;

export interface CustomerAuthCleanupSummary {
  deletedSessions: number;
  deletedTokens: number;
}

@Injectable()
export class CustomerAuthCleanupJob {
  private readonly logger = new Logger(CustomerAuthCleanupJob.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async cleanupExpiredAuthRecords(
    now: Date = new Date(),
  ): Promise<CustomerAuthCleanupSummary> {
    const cutoff = new Date(now.getTime() - RETENTION_MS);
    const absoluteMaxCutoff = new Date(
      cutoff.getTime() - CUSTOMER_SESSION_MAX_AGE_MS,
    );

    try {
      const [sessionsResult, tokensResult] = await Promise.all([
        this.prisma.customerSession.deleteMany({
          where: {
            OR: [
              { revokedAt: { lt: cutoff } },
              { expiresAt: { lt: cutoff } },
              { createdAt: { lt: absoluteMaxCutoff } },
            ],
          },
        }),
        this.prisma.customerAuthToken.deleteMany({
          where: {
            OR: [{ usedAt: { lt: cutoff } }, { expiresAt: { lt: cutoff } }],
          },
        }),
      ]);

      const summary: CustomerAuthCleanupSummary = {
        deletedSessions: sessionsResult.count,
        deletedTokens: tokensResult.count,
      };

      const message = `Müşteri oturum/token temizliği tamamlandı: silinenOturum=${summary.deletedSessions}, silinenToken=${summary.deletedTokens}`;
      if (summary.deletedSessions === 0 && summary.deletedTokens === 0) {
        this.logger.debug(message);
      } else {
        this.logger.log(message);
      }

      return summary;
    } catch (error: unknown) {
      this.logger.error(
        `Müşteri oturum/token temizliği başarısız oldu: ${error instanceof Error ? error.message : String(error)}`,
      );
      return { deletedSessions: 0, deletedTokens: 0 };
    }
  }
}
