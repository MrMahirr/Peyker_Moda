import { OrderStatus, PaymentStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { OrderReservationExpiryJob } from './order-reservation-expiry.job';
import { OrdersService } from './orders.service';

describe('OrderReservationExpiryJob', () => {
  let job: OrderReservationExpiryJob;
  let prisma: {
    order: { findMany: jest.Mock };
  };
  let ordersService: {
    cancelUnpaidExpired: jest.Mock;
  };

  beforeEach(() => {
    prisma = {
      order: { findMany: jest.fn().mockResolvedValue([]) },
    };
    ordersService = {
      cancelUnpaidExpired: jest.fn(),
    };
    job = new OrderReservationExpiryJob(
      prisma as unknown as PrismaService,
      ordersService as unknown as OrdersService,
    );
  });

  it('queries PENDING/PENDING orders with reservationExpiresAt < now and summarizes cancelled, skipped, and failed counts', async () => {
    prisma.order.findMany.mockResolvedValue([
      { id: 'ord-1', orderNumber: 'PM-1' },
      { id: 'ord-2', orderNumber: 'PM-2' },
      { id: 'ord-3', orderNumber: 'PM-3' },
    ]);
    ordersService.cancelUnpaidExpired
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error('DB timeout'));

    const summary = await job.cancelExpiredUnpaidOrders();

    expect(prisma.order.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: OrderStatus.PENDING,
          paymentStatus: PaymentStatus.PENDING,
          reservationExpiresAt: { lt: expect.any(Date) },
        },
      }),
    );
    expect(ordersService.cancelUnpaidExpired).toHaveBeenCalledTimes(3);
    expect(summary).toEqual({
      scanned: 3,
      cancelled: 1,
      skipped: 1,
      failed: 1,
    });
  });

  it('logs at debug level when scanned=0 and at log level when scanned>0', async () => {
    const logger = (job as unknown as { logger: { debug: jest.Mock; log: jest.Mock } }).logger;
    const debugSpy = jest.spyOn(logger, 'debug').mockImplementation();
    const logSpy = jest.spyOn(logger, 'log').mockImplementation();

    prisma.order.findMany.mockResolvedValueOnce([]);
    const emptySummary = await job.cancelExpiredUnpaidOrders();
    expect(emptySummary.scanned).toBe(0);
    expect(debugSpy).toHaveBeenCalledTimes(1);
    expect(logSpy).not.toHaveBeenCalled();

    debugSpy.mockClear();
    logSpy.mockClear();

    prisma.order.findMany.mockResolvedValueOnce([
      { id: 'ord-1', orderNumber: 'PM-1' },
    ]);
    ordersService.cancelUnpaidExpired.mockResolvedValueOnce(true);
    const nonEmptySummary = await job.cancelExpiredUnpaidOrders();
    expect(nonEmptySummary.scanned).toBe(1);
    expect(logSpy).toHaveBeenCalledTimes(1);
    expect(debugSpy).not.toHaveBeenCalled();
  });
});
