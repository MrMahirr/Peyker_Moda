import { PaymentKind, PaymentMethod, PaymentStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { DashboardService } from './dashboard.service';

describe('DashboardService (CHARGE minus REFUND sales)', () => {
  let service: DashboardService;
  let prisma: {
    order: { count: jest.Mock };
    customer: { count: jest.Mock };
    product: { count: jest.Mock };
    payment: { aggregate: jest.Mock; findMany: jest.Mock; groupBy: jest.Mock };
    transaction: { findMany: jest.Mock };
  };

  afterEach(() => {
    jest.useRealTimers();
  });

  beforeEach(() => {
    prisma = {
      order: { count: jest.fn().mockResolvedValue(0) },
      customer: { count: jest.fn().mockResolvedValue(0) },
      product: { count: jest.fn().mockResolvedValue(0) },
      payment: {
        aggregate: jest
          .fn()
          .mockResolvedValue({ _sum: { amount: 0 }, _count: 0 }),
        findMany: jest.fn().mockResolvedValue([]),
        groupBy: jest.fn().mockResolvedValue([]),
      },
      transaction: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    };
    service = new DashboardService(prisma as unknown as PrismaService);
  });

  it('computes summary totalRevenue and todaySales as CHARGE minus REFUND payments with distinct order count and STORE_CREDIT excluded', async () => {
    prisma.order.count
      .mockResolvedValueOnce(10) // totalOrders
      .mockResolvedValueOnce(2) // pendingOrders
      .mockResolvedValueOnce(3) // todayOrderCount (distinct orders)
      .mockResolvedValueOnce(2); // yesterdayOrderCount (distinct orders)
    prisma.payment.aggregate
      .mockResolvedValueOnce({ _sum: { amount: 1000 } }) // total charges
      .mockResolvedValueOnce({ _sum: { amount: 250 } }) // total refunds
      .mockResolvedValueOnce({ _sum: { amount: 300 } }) // today charges
      .mockResolvedValueOnce({ _sum: { amount: 100 } }) // today refunds
      .mockResolvedValueOnce({ _sum: { amount: 200 } }) // yesterday charges
      .mockResolvedValueOnce({ _sum: { amount: 0 } }); // yesterday refunds

    const summary = await service.getSummary({});

    expect(summary.totalRevenue).toBe(750);
    expect(summary.todaySales).toEqual({ count: 3, amount: 200 });
    expect(summary.trends.salesAmount).toBe(0);
    expect(summary.trends.salesCount).toBe(50);

    // Every payment aggregate excludes STORE_CREDIT
    for (const call of prisma.payment.aggregate.mock.calls) {
      expect(call[0].where).toEqual(
        expect.objectContaining({
          status: PaymentStatus.COMPLETED,
          method: { not: PaymentMethod.STORE_CREDIT },
        }),
      );
    }

    // Distinct order count query for todaySales.count filters on revenue CHARGE payments
    expect(prisma.order.count).toHaveBeenNthCalledWith(3, {
      where: {
        payments: {
          some: expect.objectContaining({
            status: PaymentStatus.COMPLETED,
            kind: PaymentKind.CHARGE,
            method: { not: PaymentMethod.STORE_CREDIT },
          }),
        },
      },
    });
  });

  it('excludes STORE_CREDIT from getSalesChart and getPaymentMethodDistribution (60 cash + exchange 60 credit + 35 cash => 95)', async () => {
    prisma.payment.findMany.mockResolvedValue([
      {
        createdAt: new Date('2026-05-10T10:00:00Z'),
        amount: 60,
        kind: PaymentKind.CHARGE,
        method: PaymentMethod.CASH,
      },
      {
        createdAt: new Date('2026-05-10T11:00:00Z'),
        amount: 60,
        kind: PaymentKind.CHARGE,
        method: PaymentMethod.STORE_CREDIT,
      },
      {
        createdAt: new Date('2026-05-10T11:00:00Z'),
        amount: 35,
        kind: PaymentKind.CHARGE,
        method: PaymentMethod.CASH,
      },
    ]);

    const chart = await service.getSalesChart({
      startDate: '2026-05-10',
      endDate: '2026-05-10',
    });
    expect(prisma.payment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: PaymentStatus.COMPLETED,
          method: { not: PaymentMethod.STORE_CREDIT },
        }),
      }),
    );
    expect(chart).toEqual([
      { date: '2026-05-10', count: 2, amount: 95, expense: 0 },
    ]);

    prisma.payment.groupBy.mockResolvedValue([
      {
        method: PaymentMethod.CASH,
        kind: PaymentKind.CHARGE,
        _sum: { amount: 95 },
        _count: 2,
      },
      {
        method: PaymentMethod.STORE_CREDIT,
        kind: PaymentKind.CHARGE,
        _sum: { amount: 60 },
        _count: 1,
      },
    ]);

    const dist = await service.getPaymentMethodDistribution({});
    expect(prisma.payment.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: PaymentStatus.COMPLETED,
          method: { not: PaymentMethod.STORE_CREDIT },
        }),
      }),
    );
    expect(dist).toEqual([
      { method: PaymentMethod.CASH, count: 2, amount: 95 },
    ]);
  });

  it('computes payment method distribution net of refunds', async () => {
    prisma.payment.groupBy.mockResolvedValue([
      {
        method: PaymentMethod.CREDIT_CARD,
        kind: PaymentKind.CHARGE,
        _sum: { amount: 500 },
        _count: 4,
      },
      {
        method: PaymentMethod.CREDIT_CARD,
        kind: PaymentKind.REFUND,
        _sum: { amount: 150 },
        _count: 1,
      },
    ]);

    const result = await service.getPaymentMethodDistribution({});

    expect(result).toEqual([
      { method: PaymentMethod.CREDIT_CARD, count: 4, amount: 350 },
    ]);
  });

  it('applies Europe/Istanbul business day boundaries for startDate/endDate filter and summary today/week windows', async () => {
    // 2026-12-06T22:30:00Z -> TR 2026-12-07 01:30 (Monday)
    jest.useFakeTimers().setSystemTime(new Date('2026-12-06T22:30:00.000Z'));

    await service.getSummary({
      startDate: '2026-12-06',
      endDate: '2026-12-06',
    });

    const expectedRange = {
      gte: new Date('2026-12-05T21:00:00.000Z'),
      lte: new Date('2026-12-06T20:59:59.999Z'),
    };
    expect(prisma.order.count).toHaveBeenNthCalledWith(1, {
      where: expect.objectContaining({ createdAt: expectedRange }),
    });
    expect(prisma.payment.aggregate).toHaveBeenNthCalledWith(1, {
      where: expect.objectContaining({ createdAt: expectedRange }),
      _sum: { amount: true },
    });

    // Today in TR is 2026-12-07 -> startOfToday = 2026-12-06T21:00:00.000Z
    expect(prisma.payment.aggregate).toHaveBeenNthCalledWith(3, {
      where: expect.objectContaining({
        createdAt: { gte: new Date('2026-12-06T21:00:00.000Z') },
      }),
      _sum: { amount: true },
    });
    // Yesterday in TR is 2026-12-06 -> [2026-12-05T21:00:00.000Z, 2026-12-06T21:00:00.000Z)
    expect(prisma.payment.aggregate).toHaveBeenNthCalledWith(5, {
      where: expect.objectContaining({
        createdAt: {
          gte: new Date('2026-12-05T21:00:00.000Z'),
          lt: new Date('2026-12-06T21:00:00.000Z'),
        },
      }),
      _sum: { amount: true },
    });

    // This week (Monday 2026-12-07 00:00 TR) & last week (Monday 2026-11-30 00:00 TR)
    expect(prisma.customer.count).toHaveBeenNthCalledWith(3, {
      where: { createdAt: { gte: new Date('2026-12-06T21:00:00.000Z') } },
    });
    expect(prisma.customer.count).toHaveBeenNthCalledWith(4, {
      where: {
        createdAt: {
          gte: new Date('2026-11-29T21:00:00.000Z'),
          lt: new Date('2026-12-06T21:00:00.000Z'),
        },
      },
    });
  });

  it('groups getSalesChart keys by Europe/Istanbul day, ISO week (Monday), and month', async () => {
    const earlyMondayTr = new Date('2026-12-06T22:30:00.000Z'); // TR 2026-12-07 01:30 (Monday)
    const earlyDecTr = new Date('2026-11-30T21:30:00.000Z'); // TR 2026-12-01 00:30 (Tuesday)

    prisma.payment.findMany.mockResolvedValue([
      {
        createdAt: earlyMondayTr,
        amount: 150,
        kind: PaymentKind.CHARGE,
        method: PaymentMethod.CASH,
      },
    ]);

    const dayChart = await service.getSalesChart({
      startDate: '2026-12-06',
      endDate: '2026-12-07',
      groupBy: 'day',
    });
    expect(prisma.payment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          createdAt: {
            gte: new Date('2026-12-05T21:00:00.000Z'),
            lte: new Date('2026-12-07T20:59:59.999Z'),
          },
        }),
      }),
    );
    expect(dayChart).toEqual([
      { date: '2026-12-06', count: 0, amount: 0, expense: 0 },
      { date: '2026-12-07', count: 1, amount: 150, expense: 0 },
    ]);

    const weekChart = await service.getSalesChart({
      startDate: '2026-12-06',
      endDate: '2026-12-07',
      groupBy: 'week',
    });
    expect(weekChart).toEqual([
      { date: '2026-12-07', count: 1, amount: 150, expense: 0 },
    ]);

    prisma.payment.findMany.mockResolvedValue([
      {
        createdAt: earlyDecTr,
        amount: 80,
        kind: PaymentKind.CHARGE,
        method: PaymentMethod.CASH,
      },
      {
        createdAt: earlyMondayTr,
        amount: 150,
        kind: PaymentKind.CHARGE,
        method: PaymentMethod.CASH,
      },
    ]);

    const monthChart = await service.getSalesChart({
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      groupBy: 'month',
    });
    expect(monthChart).toEqual([
      { date: '2026-12', count: 2, amount: 230, expense: 0 },
    ]);
  });
});
