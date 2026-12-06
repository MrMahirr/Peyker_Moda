import { Injectable, Logger, Optional } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { OrderStatus, PaymentStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { PaymentService } from '../payment/payment.service';
import { OrdersService } from './orders.service';

export interface ReservationExpiryRunSummary {
  scanned: number;
  cancelled: number;
  skipped: number;
  failed: number;
}

const EXPIRY_BATCH_SIZE = 200;

@Injectable()
export class OrderReservationExpiryJob {
  private readonly logger = new Logger(OrderReservationExpiryJob.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ordersService: OrdersService,
    @Optional()
    private readonly paymentService?: PaymentService,
  ) {}

  @Cron(CronExpression.EVERY_10_MINUTES)
  async cancelExpiredUnpaidOrders(): Promise<ReservationExpiryRunSummary> {
    const now = new Date();
    const expiredOrders = await this.prisma.order.findMany({
      where: {
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        reservationExpiresAt: { lt: now },
      },
      select: {
        id: true,
        orderNumber: true,
      },
      orderBy: { reservationExpiresAt: 'asc' },
      take: EXPIRY_BATCH_SIZE,
    });

    let cancelled = 0;
    let skipped = 0;
    let failed = 0;

    for (const order of expiredOrders) {
      try {
        if (this.paymentService) {
          const reconcile = await this.paymentService.reconcileOrder(order.id);
          if (reconcile.orderConfirmed) {
            skipped += 1;
            this.logger.log(
              `Süresi dolan sipariş ödeme mutabakatıyla onaylandığı için iptal edilmedi (orderId=${order.id}, orderNumber=${order.orderNumber})`,
            );
            continue;
          }
          if (reconcile.hasPendingAttempt) {
            skipped += 1;
            this.logger.warn(
              `Siparişin sağlayıcı yanıtı bekleyen açık ödeme denemesi olduğu için bu turda iptal edilmedi (orderId=${order.id}, orderNumber=${order.orderNumber})`,
            );
            continue;
          }
        }

        const didCancel = await this.ordersService.cancelUnpaidExpired(
          order.id,
        );
        if (didCancel) {
          cancelled += 1;
        } else {
          skipped += 1;
        }
      } catch (error: unknown) {
        failed += 1;
        const message = error instanceof Error ? error.message : String(error);
        this.logger.error(
          `Süresi dolan sipariş iptal edilemedi (orderId=${order.id}, orderNumber=${order.orderNumber}): ${message}`,
        );
      }
    }

    const summary: ReservationExpiryRunSummary = {
      scanned: expiredOrders.length,
      cancelled,
      skipped,
      failed,
    };

    const summaryMessage = `Rezervasyon süresi kontrolü tamamlandı: taranan=${summary.scanned}, iptal=${summary.cancelled}, atlanan=${summary.skipped}, hata=${summary.failed}`;
    if (summary.scanned === 0) {
      this.logger.debug(summaryMessage);
    } else {
      this.logger.log(summaryMessage);
    }

    return summary;
  }
}
