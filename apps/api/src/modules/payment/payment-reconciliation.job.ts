import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  PaymentService,
  ReconcileOpenAttemptsSummary,
} from './payment.service';

@Injectable()
export class PaymentReconciliationJob {
  private readonly logger = new Logger(PaymentReconciliationJob.name);

  constructor(private readonly paymentService: PaymentService) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async reconcileOpenAttempts(): Promise<ReconcileOpenAttemptsSummary> {
    try {
      return await this.paymentService.reconcileOpenAttempts();
    } catch (error: unknown) {
      this.logger.error(
        `Ödeme mutabakat zamanlayıcısı hata aldı: ${error instanceof Error ? error.message : String(error)}`,
      );
      return { scanned: 0, confirmed: 0, failed: 0, pending: 0 };
    }
  }
}
