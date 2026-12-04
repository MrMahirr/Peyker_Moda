import { ConfigService } from '@nestjs/config';
import { PaymentKind, PaymentMethod, PaymentStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ReportsService } from './reports.service';
import { ReportPeriod } from './dto/reports.dto';

describe('ReportsService', () => {
  let service: ReportsService;
  let prisma: {
    order: { findMany: jest.Mock };
    orderItem: { findMany: jest.Mock };
    payment: { findMany: jest.Mock };
  };
  let configService: { get: jest.Mock };

  const buildService = (timeZone = 'Europe/Istanbul') => {
    prisma = {
      order: { findMany: jest.fn().mockResolvedValue([]) },
      orderItem: { findMany: jest.fn().mockResolvedValue([]) },
      payment: { findMany: jest.fn().mockResolvedValue([]) },
    };
    configService = {
      get: jest.fn().mockReturnValue(timeZone),
    };
    return new ReportsService(
      prisma as unknown as PrismaService,
      configService as unknown as ConfigService,
    );
  };

  beforeEach(() => {
    jest.useFakeTimers();
    service = buildService('Europe/Istanbul');
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('computes THIS_MONTH in Europe/Istanbul across UTC month boundary', async () => {
    // 2026-04-30T22:00:00.000Z is 2026-05-01 01:00:00 in Europe/Istanbul
    jest.setSystemTime(new Date('2026-04-30T22:00:00.000Z'));

    const result = await service.getSalesStats(ReportPeriod.THIS_MONTH);

    expect(result.period.startDate.toISOString()).toBe(
      '2026-04-30T21:00:00.000Z',
    );
    expect(result.period.endDate.toISOString()).toBe(
      '2026-04-30T22:00:00.000Z',
    );
  });

  it('computes LAST_MONTH in Europe/Istanbul across year boundary', async () => {
    // 2026-01-15 10:00 UTC -> previous month is December 2025 in Europe/Istanbul
    jest.setSystemTime(new Date('2026-01-15T10:00:00.000Z'));

    const result = await service.getSalesStats(ReportPeriod.LAST_MONTH);

    expect(result.period.startDate.toISOString()).toBe(
      '2025-11-30T21:00:00.000Z',
    );
    expect(result.period.endDate.toISOString()).toBe(
      '2025-12-31T20:59:59.999Z',
    );
  });

  it('computes LAST_3_MONTHS clamping month-end days in business timezone', async () => {
    // 2026-05-31 12:00 UTC -> 3 months earlier is Feb 28 2026 (non-leap year)
    jest.setSystemTime(new Date('2026-05-31T12:00:00.000Z'));

    const result = await service.getSalesStats(ReportPeriod.LAST_3_MONTHS);

    expect(result.period.startDate.toISOString()).toBe(
      '2026-02-27T21:00:00.000Z',
    );
    expect(result.period.endDate.toISOString()).toBe(
      '2026-05-31T12:00:00.000Z',
    );
  });

  it('computes THIS_YEAR in configured business timezone', async () => {
    // 2025-12-31T22:00:00.000Z is already 2026-01-01 01:00 in Europe/Istanbul
    jest.setSystemTime(new Date('2025-12-31T22:00:00.000Z'));

    const result = await service.getSalesStats(ReportPeriod.THIS_YEAR);

    expect(result.period.startDate.toISOString()).toBe(
      '2025-12-31T21:00:00.000Z',
    );

    const nyService = buildService('America/New_York');
    const nyResult = await nyService.getSalesStats(ReportPeriod.THIS_YEAR);
    // Still 2025-12-31 17:00 in America/New_York
    expect(nyResult.period.startDate.toISOString()).toBe(
      '2025-01-01T05:00:00.000Z',
    );
  });

  it('buckets daily chartData by payment date and subtracts REFUND payments from CHARGE payments', async () => {
    jest.setSystemTime(new Date('2026-05-02T10:00:00.000Z'));
    prisma.order.findMany.mockResolvedValue([
      {
        createdAt: new Date('2026-04-30T21:30:00.000Z'), // 2026-05-01 00:30 Istanbul
        paymentStatus: 'COMPLETED',
        totalAmount: 100,
        items: [{ quantity: 1, variant: { product: { cost: 40 } } }],
        returns: [],
      },
    ]);
    prisma.payment.findMany.mockResolvedValue([
      {
        createdAt: new Date('2026-04-30T21:30:00.000Z'), // 2026-05-01 Istanbul
        amount: 100,
        kind: PaymentKind.CHARGE,
      },
      {
        createdAt: new Date('2026-05-01T12:00:00.000Z'), // 2026-05-01 Istanbul
        amount: 30,
        kind: PaymentKind.REFUND,
      },
    ]);

    const result = await service.getSalesStats(ReportPeriod.THIS_MONTH);

    expect(result.totalRevenue).toBe(70);
    expect(result.netProfit).toBe(30);
    expect(result.chartData).toEqual([
      { date: '2026-05-01', revenue: 70, profit: 30 },
    ]);
  });

  it('excludes STORE_CREDIT from getSalesStats revenue (60 cash + exchange 60 credit + 35 cash => 95)', async () => {
    jest.setSystemTime(new Date('2026-05-02T10:00:00.000Z'));
    prisma.payment.findMany.mockResolvedValue([
      {
        createdAt: new Date('2026-05-01T10:00:00.000Z'),
        amount: 60,
        kind: PaymentKind.CHARGE,
        method: PaymentMethod.CASH,
      },
      {
        createdAt: new Date('2026-05-01T11:00:00.000Z'),
        amount: 60,
        kind: PaymentKind.CHARGE,
        method: PaymentMethod.STORE_CREDIT,
      },
      {
        createdAt: new Date('2026-05-01T11:00:00.000Z'),
        amount: 35,
        kind: PaymentKind.CHARGE,
        method: PaymentMethod.CASH,
      },
    ]);

    const result = await service.getSalesStats(ReportPeriod.THIS_MONTH);

    expect(prisma.payment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: PaymentStatus.COMPLETED,
          method: { not: PaymentMethod.STORE_CREDIT },
        }),
      }),
    );
    expect(result.totalRevenue).toBe(95);
  });
});
