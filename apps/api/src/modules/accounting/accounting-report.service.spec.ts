import {
  PaymentKind,
  PaymentMethod,
  PaymentStatus,
  ReturnStatus,
  TransactionType,
} from '@prisma/client';
import { formatBusinessDate } from '../../common/utils';
import { PrismaService } from '../../prisma/prisma.service';
import { TaxSettingsService } from '../settings/tax-settings.service';
import { AccountingReportService } from './accounting-report.service';
import { AccountingStorageService } from './accounting-storage.service';

describe('AccountingReportService (stored VAT snapshots & REFUND payments)', () => {
  let service: AccountingReportService;
  let taxSettingsService: TaxSettingsService;
  let prisma: {
    setting: { findUnique: jest.Mock };
    transaction: { findMany: jest.Mock; aggregate: jest.Mock };
    payment: { findMany: jest.Mock; aggregate: jest.Mock };
    order: { findMany: jest.Mock };
    returnItem: { findMany: jest.Mock };
  };
  let storage: {
    getZReportSnapshots: jest.Mock;
    saveZReportSnapshots: jest.Mock;
    getClosedPeriods: jest.Mock;
  };

  afterEach(() => {
    jest.useRealTimers();
  });

  beforeEach(() => {
    prisma = {
      setting: { findUnique: jest.fn() },
      transaction: {
        findMany: jest.fn().mockResolvedValue([]),
        aggregate: jest
          .fn()
          .mockResolvedValue({ _sum: { amount: 0, taxAmount: 0 } }),
      },
      payment: {
        findMany: jest.fn().mockResolvedValue([]),
        aggregate: jest.fn().mockResolvedValue({ _sum: { amount: 0 } }),
      },
      order: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      returnItem: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    };
    storage = {
      getZReportSnapshots: jest.fn().mockResolvedValue([]),
      saveZReportSnapshots: jest.fn().mockResolvedValue(undefined),
      getClosedPeriods: jest.fn().mockResolvedValue([]),
    };

    taxSettingsService = new TaxSettingsService(
      prisma as unknown as PrismaService,
    );
    service = new AccountingReportService(
      prisma as unknown as PrismaService,
      storage as unknown as AccountingStorageService,
      taxSettingsService,
    );
  });

  it('computes Z report from CHARGE/REFUND payments and stored VAT without category-name matching', async () => {
    prisma.payment.findMany.mockResolvedValue([
      {
        amount: 240,
        method: PaymentMethod.CASH,
        kind: PaymentKind.CHARGE,
        createdAt: new Date('2026-05-10T10:00:00Z'),
      },
      {
        amount: 120,
        method: PaymentMethod.CASH,
        kind: PaymentKind.REFUND,
        createdAt: new Date('2026-05-10T12:00:00Z'),
      },
    ]);
    // An expense mentioning "iade" must NOT be counted as totalReturns anymore
    prisma.transaction.findMany.mockResolvedValue([
      {
        type: TransactionType.EXPENSE,
        category: 'Return',
        description: 'Kargo iade kutusu alımı',
        amount: 50,
        taxRate: null,
        taxAmount: null,
      },
    ]);
    prisma.order.findMany.mockResolvedValue([
      { totalAmount: 240, shippingCost: 0, taxRate: 20, taxAmount: 40 },
    ]);
    prisma.returnItem.findMany.mockResolvedValue([
      { taxRate: 20, refundAmount: 120, refundTaxAmount: 20 },
    ]);

    const zReport = await service.getZReport('daily');

    expect(zReport.summary.totalSales).toBe(240);
    expect(zReport.summary.totalReturns).toBe(120);
    expect(zReport.summary.netSales).toBe(120);
    expect(zReport.summary.totalTax).toBe(20);
    expect(zReport.payments.cash).toBe(120);
    expect(zReport.cashFlow.cashIn).toBe(240);
    expect(zReport.cashFlow.cashOut).toBe(170); // 120 refund + 50 expense
    expect(prisma.setting.findUnique).not.toHaveBeenCalled();
  });

  it('uses app.businessTimezone for business date keys', () => {
    const utcService = new AccountingReportService(
      prisma as unknown as PrismaService,
      storage as unknown as AccountingStorageService,
      taxSettingsService,
      { get: jest.fn(() => 'UTC') } as never,
    );
    const instant = new Date('2026-01-01T22:30:00.000Z');

    expect((utcService as any).getBusinessDateKey(instant)).toBe('2026-01-01');
    expect((service as any).getBusinessDateKey(instant)).toBe('2026-01-02');
  });

  it('returns stored closed Z report snapshot unchanged', async () => {
    const todayStr = formatBusinessDate(new Date());
    const snapshot = {
      date: todayStr,
      reportNo: 'Z-SNAPSHOT',
      closedAt: new Date().toISOString(),
      summary: {
        totalSales: 500,
        totalReturns: 0,
        netSales: 500,
        totalTax: 45.45,
        transactionCount: 2,
      },
      payments: { cash: 500, creditCard: 0, other: 0 },
      cashFlow: { startBalance: 0, cashIn: 500, cashOut: 0, safeBalance: 500 },
    };
    storage.getZReportSnapshots.mockResolvedValue([snapshot]);

    const result = await service.getZReport('daily');

    expect(result).toEqual(snapshot);
    expect(prisma.payment.findMany).not.toHaveBeenCalled();
  });

  it('builds VAT report with per-rate breakdown from stored snapshots (never current setting)', async () => {
    prisma.order.findMany.mockResolvedValue([
      // 110 TL @ 10% -> base 100, vat 10
      {
        createdAt: new Date('2026-03-15T10:00:00Z'),
        totalAmount: 110,
        shippingCost: 0,
        taxRate: 10,
        taxAmount: 10,
      },
      // 240 TL @ 20% -> base 200, vat 40 (legacy fallback check: taxAmount=0, taxRate=20)
      {
        createdAt: new Date('2026-03-18T10:00:00Z'),
        totalAmount: 240,
        shippingCost: 0,
        taxRate: 20,
        taxAmount: 0,
      },
    ]);
    prisma.returnItem.findMany.mockResolvedValue([
      // 120 TL refund @ 20% -> base 100, vat 20
      {
        taxRate: 20,
        refundAmount: 120,
        refundTaxAmount: 20,
        return: { completedAt: new Date('2026-03-20T10:00:00Z') },
      },
    ]);
    prisma.transaction.findMany
      .mockResolvedValueOnce([]) // manual INCOME
      .mockResolvedValueOnce([
        // EXPENSE with 10% VAT -> purchaseBase 50, purchaseVat 5
        {
          amount: 55,
          taxRate: 10,
          taxAmount: 5,
          transactionDate: new Date('2026-03-16T10:00:00Z'),
        },
        // Non-VAT EXPENSE (taxAmount null) -> 0 purchase VAT
        {
          amount: 1000,
          taxRate: null,
          taxAmount: null,
          transactionDate: new Date('2026-03-17T10:00:00Z'),
        },
      ]);

    const vatReport = await service.getVatReport(2026);
    const march = vatReport.lines[2];
    expect(march.period).toBe('2026-03');
    // salesVat = 10 + 40 - 20 = 30
    expect(march.salesVat).toBe(30);
    // purchaseVat = 5 (non-VAT 1000 TL expense contributes 0)
    expect(march.purchaseVat).toBe(5);
    expect(march.netVat).toBe(25);
    expect(vatReport.breakdown).toEqual([
      {
        taxRate: 10,
        base: 100,
        vat: 10,
        salesBase: 100,
        salesVat: 10,
        purchaseBase: 50,
        purchaseVat: 5,
      },
      {
        taxRate: 20,
        base: 100,
        vat: 20,
        salesBase: 100,
        salesVat: 20,
        purchaseBase: 0,
        purchaseVat: 0,
      },
    ]);
    expect(prisma.setting.findUnique).not.toHaveBeenCalled();
  });

  it('computes period summary from CHARGE minus REFUND payments and stored VATs', async () => {
    prisma.transaction.aggregate
      .mockResolvedValueOnce({ _sum: { amount: 100, taxAmount: 10 } }) // manual INCOME
      .mockResolvedValueOnce({ _sum: { amount: 200, taxAmount: 15 } }); // EXPENSE
    prisma.payment.aggregate
      .mockResolvedValueOnce({ _sum: { amount: 600 } }) // CHARGE
      .mockResolvedValueOnce({ _sum: { amount: 120 } }); // REFUND
    prisma.order.findMany.mockResolvedValue([
      { totalAmount: 600, shippingCost: 0, taxRate: 20, taxAmount: 100 },
    ]);
    prisma.returnItem.findMany.mockResolvedValue([
      { taxRate: 20, refundAmount: 120, refundTaxAmount: 20 },
    ]);

    const summary = await service.getPeriodSummary(2026, 4);

    // totalIncome = 100 + (600 - 120) = 580
    expect(summary.totalIncome).toBe(580);
    expect(summary.totalExpense).toBe(200);
    expect(summary.netProfit).toBe(380);
    // salesVat = 100 - 20 + 10 = 90; purchaseVat = 15 -> taxPayable = 75
    expect(summary.taxPayable).toBe(75);
    expect(summary.isClosed).toBe(false);
  });

  it('returns closed period snapshot without querying live tables', async () => {
    storage.getClosedPeriods.mockResolvedValue([
      {
        year: 2026,
        month: 2,
        summary: {
          period: '2026-02',
          totalIncome: 1000,
          totalExpense: 300,
          netProfit: 700,
          taxPayable: 120,
        },
      },
    ]);

    const summary = await service.getPeriodSummary(2026, 2);

    expect(summary).toEqual({
      period: '2026-02',
      totalIncome: 1000,
      totalExpense: 300,
      netProfit: 700,
      taxPayable: 120,
      isClosed: true,
    });
    expect(prisma.payment.aggregate).not.toHaveBeenCalled();
  });

  it('excludes STORE_CREDIT from Z report revenue, buckets, and cashFlow while keeping VAT accurate (60 cash -> exchange 95 = 60 credit + 35 cash => 95 total)', async () => {
    prisma.payment.findMany.mockResolvedValue([
      // Original sale: 60 CASH
      {
        amount: 60,
        method: PaymentMethod.CASH,
        kind: PaymentKind.CHARGE,
        createdAt: new Date('2026-05-10T10:00:00Z'),
      },
      // Exchange new sale: 60 STORE_CREDIT + 35 CASH = 95
      {
        amount: 60,
        method: PaymentMethod.STORE_CREDIT,
        kind: PaymentKind.CHARGE,
        createdAt: new Date('2026-05-10T11:00:00Z'),
      },
      {
        amount: 35,
        method: PaymentMethod.CASH,
        kind: PaymentKind.CHARGE,
        createdAt: new Date('2026-05-10T11:00:00Z'),
      },
    ]);
    // VAT: original 60 (@20% = 10) + exchange 95 (@20% = 15.83) - returned 60 (@20% = 10) = 15.83
    prisma.order.findMany.mockResolvedValue([
      { totalAmount: 60, shippingCost: 0, taxRate: 20, taxAmount: 10 },
      { totalAmount: 95, shippingCost: 0, taxRate: 20, taxAmount: 15.83 },
    ]);
    prisma.returnItem.findMany.mockResolvedValue([
      { taxRate: 20, refundAmount: 60, refundTaxAmount: 10 },
    ]);

    const zReport = await service.getZReport('daily');

    expect(prisma.payment.findMany).toHaveBeenCalledWith({
      where: expect.objectContaining({
        status: PaymentStatus.COMPLETED,
        method: { not: PaymentMethod.STORE_CREDIT },
      }),
    });
    expect(prisma.returnItem.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          return: expect.objectContaining({
            status: ReturnStatus.COMPLETED,
            completedAt: expect.any(Object),
          }),
        },
      }),
    );
    expect(zReport.summary.totalSales).toBe(95);
    expect(zReport.summary.netSales).toBe(95);
    expect(zReport.summary.totalTax).toBe(15.83);
    expect(zReport.summary.transactionCount).toBe(2);
    expect(zReport.payments).toEqual({ cash: 95, creditCard: 0, other: 0 });
    expect(zReport.cashFlow.cashIn).toBe(95);
    expect(zReport.cashFlow.safeBalance).toBe(95);
  });

  it('filters period summary and VAT report using STORE_CREDIT exclusion and Return.completedAt', async () => {
    await service.getPeriodSummary(2026, 4);

    expect(prisma.payment.aggregate).toHaveBeenNthCalledWith(1, {
      where: expect.objectContaining({
        status: PaymentStatus.COMPLETED,
        kind: PaymentKind.CHARGE,
        method: { not: PaymentMethod.STORE_CREDIT },
      }),
      _sum: { amount: true },
    });
    expect(prisma.payment.aggregate).toHaveBeenNthCalledWith(2, {
      where: expect.objectContaining({
        status: PaymentStatus.COMPLETED,
        kind: PaymentKind.REFUND,
        method: { not: PaymentMethod.STORE_CREDIT },
      }),
      _sum: { amount: true },
    });
    expect(prisma.returnItem.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          return: expect.objectContaining({
            status: ReturnStatus.COMPLETED,
            completedAt: expect.any(Object),
          }),
        },
      }),
    );

    prisma.returnItem.findMany.mockClear();
    await service.getVatReport(2026);
    expect(prisma.returnItem.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          return: expect.objectContaining({
            status: ReturnStatus.COMPLETED,
            completedAt: expect.any(Object),
          }),
        },
        select: expect.objectContaining({
          return: { select: { completedAt: true } },
        }),
      }),
    );
  });

  it('uses Europe/Istanbul business date for Z report snapshot lookup across UTC midnight (21:30Z = 00:30 TR next day)', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-06T21:30:00.000Z'));

    const prevDaySnapshot = {
      date: '2026-12-06',
      reportNo: 'Z-20261206',
      closedAt: '2026-12-06T20:50:00.000Z',
      summary: {
        totalSales: 100,
        totalReturns: 0,
        netSales: 100,
        totalTax: 16.67,
        transactionCount: 1,
      },
      payments: { cash: 100, creditCard: 0, other: 0 },
      cashFlow: { startBalance: 0, cashIn: 100, cashOut: 0, safeBalance: 100 },
    };
    const nextDaySnapshot = {
      date: '2026-12-07',
      reportNo: 'Z-20261207',
      closedAt: '2026-12-06T21:20:00.000Z',
      summary: {
        totalSales: 250,
        totalReturns: 0,
        netSales: 250,
        totalTax: 41.67,
        transactionCount: 2,
      },
      payments: { cash: 250, creditCard: 0, other: 0 },
      cashFlow: {
        startBalance: 100,
        cashIn: 250,
        cashOut: 0,
        safeBalance: 350,
      },
    };

    // Only previous-day snapshot exists: must NOT return 2026-12-06 snapshot
    storage.getZReportSnapshots.mockResolvedValueOnce([prevDaySnapshot]);
    const liveReport = await service.getZReport('daily');
    expect(liveReport).not.toEqual(prevDaySnapshot);
    expect(liveReport.date).toBe('07.12.2026 - 07.12.2026');
    expect(liveReport.reportNo).toBe('Z-20261207');
    expect(liveReport.cashFlow.startBalance).toBe(100);

    // Both snapshots exist: must return 2026-12-07 snapshot
    prisma.payment.findMany.mockClear();
    storage.getZReportSnapshots.mockResolvedValueOnce([
      prevDaySnapshot,
      nextDaySnapshot,
    ]);
    const matchedSnapshot = await service.getZReport('daily');
    expect(matchedSnapshot).toEqual(nextDaySnapshot);
    expect(prisma.payment.findMany).not.toHaveBeenCalled();
  });

  it('saves closed Z report snapshot with Europe/Istanbul business date across UTC midnight', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-06T21:30:00.000Z'));

    const saved = await service.closeZReport();

    expect(saved.date).toBe('2026-12-07');
    expect(saved.reportNo).toBe('Z-20261207');
    expect(storage.saveZReportSnapshots).toHaveBeenCalledTimes(1);
    expect(storage.saveZReportSnapshots).toHaveBeenCalledWith([
      expect.objectContaining({
        date: '2026-12-07',
        reportNo: 'Z-20261207',
        closedAt: '2026-12-06T21:30:00.000Z',
      }),
    ]);
  });

  it('queries daily Z report using Europe/Istanbul business day boundaries in UTC', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-06T12:00:00.000Z'));

    const report = await service.getZReport('daily');

    const expectedRange = {
      gte: new Date('2026-12-05T21:00:00.000Z'),
      lte: new Date('2026-12-06T20:59:59.999Z'),
    };

    expect(prisma.transaction.findMany).toHaveBeenCalledWith({
      where: { transactionDate: expectedRange },
    });
    expect(prisma.payment.findMany).toHaveBeenCalledWith({
      where: expect.objectContaining({
        createdAt: expectedRange,
      }),
    });
    expect(prisma.order.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          createdAt: expectedRange,
        }),
      }),
    );
    expect(prisma.returnItem.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          return: expect.objectContaining({
            completedAt: expectedRange,
          }),
        },
      }),
    );
    expect(report.date).toBe('06.12.2026 - 06.12.2026');
    expect(report.reportNo).toBe('Z-20261206');
  });

  it('includes shipping VAT in VAT report rate breakdown under shippingTaxRate and excludes legacy orders with null shippingTaxRate', async () => {
    prisma.order.findMany.mockResolvedValue([
      // New order: goods 110 TL @ 10% (base 100, vat 10) + shipping 30 TL @ 20% (base 25, vat 5) -> order.taxAmount = 15
      {
        createdAt: new Date('2026-06-10T10:00:00Z'),
        totalAmount: 140,
        shippingCost: 30,
        shippingTaxRate: 20,
        shippingTaxAmount: 5,
        taxRate: 10,
        taxAmount: 15,
      },
      // Legacy order: goods 110 TL @ 10% (base 100, vat 10) + shipping 29.99 TL (shippingTaxRate=null, 0 VAT) -> order.taxAmount = 10
      {
        createdAt: new Date('2026-06-12T10:00:00Z'),
        totalAmount: 139.99,
        shippingCost: 29.99,
        shippingTaxRate: null,
        shippingTaxAmount: 0,
        taxRate: 10,
        taxAmount: 10,
      },
    ]);
    prisma.transaction.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);

    const vatReport = await service.getVatReport(2026);
    const june = vatReport.lines[5];
    expect(june.period).toBe('2026-06');
    // salesVat = 15 + 10 = 25
    expect(june.salesVat).toBe(25);
    expect(vatReport.breakdown).toEqual([
      {
        taxRate: 10,
        base: 200, // 100 + 100
        vat: 20, // 10 + 10
        salesBase: 200,
        salesVat: 20,
        purchaseBase: 0,
        purchaseVat: 0,
      },
      {
        taxRate: 20,
        base: 25, // 30 - 5
        vat: 5,
        salesBase: 25,
        salesVat: 5,
        purchaseBase: 0,
        purchaseVat: 0,
      },
    ]);
  });

  it('includes stored shipping VAT in Z report totalTax and period summary taxPayable', async () => {
    prisma.payment.findMany.mockResolvedValue([
      {
        amount: 140,
        method: PaymentMethod.CREDIT_CARD,
        kind: PaymentKind.CHARGE,
        createdAt: new Date('2026-06-10T10:00:00Z'),
      },
    ]);
    prisma.order.findMany.mockResolvedValue([
      {
        totalAmount: 140,
        shippingCost: 30,
        shippingTaxRate: 20,
        shippingTaxAmount: 5,
        taxRate: 10,
        taxAmount: 15,
      },
    ]);

    const zReport = await service.getZReport('daily');
    expect(zReport.summary.totalTax).toBe(15);

    prisma.payment.aggregate
      .mockResolvedValueOnce({ _sum: { amount: 140 } })
      .mockResolvedValueOnce({ _sum: { amount: 0 } });
    const summary = await service.getPeriodSummary(2026, 6);
    expect(summary.taxPayable).toBe(15);
  });

  it('uses Europe/Istanbul business year/month boundaries for getVatReport and getPeriodSummary', async () => {
    await service.getVatReport(2026);

    const expectedYearRange = {
      gte: new Date('2025-12-31T21:00:00.000Z'),
      lte: new Date('2026-12-31T20:59:59.999Z'),
    };
    expect(prisma.order.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ createdAt: expectedYearRange }),
      }),
    );
    expect(prisma.returnItem.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          return: expect.objectContaining({ completedAt: expectedYearRange }),
        },
      }),
    );
    expect(prisma.transaction.findMany).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: expect.objectContaining({ transactionDate: expectedYearRange }),
      }),
    );
    expect(prisma.transaction.findMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: expect.objectContaining({ transactionDate: expectedYearRange }),
      }),
    );

    prisma.order.findMany.mockClear();
    prisma.transaction.aggregate.mockClear();
    prisma.payment.aggregate.mockClear();
    prisma.returnItem.findMany.mockClear();

    await service.getPeriodSummary(2026, 12);

    const expectedDecRange = {
      gte: new Date('2026-11-30T21:00:00.000Z'),
      lte: new Date('2026-12-31T20:59:59.999Z'),
    };
    expect(prisma.transaction.aggregate).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: expect.objectContaining({ transactionDate: expectedDecRange }),
      }),
    );
    expect(prisma.payment.aggregate).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: expect.objectContaining({ createdAt: expectedDecRange }),
      }),
    );
    expect(prisma.order.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ createdAt: expectedDecRange }),
      }),
    );
    expect(prisma.returnItem.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          return: expect.objectContaining({ completedAt: expectedDecRange }),
        },
      }),
    );
  });

  it('assigns 2026-11-30T22:30:00Z (TR 01.12 01:30) transactions to December and not November in VAT report and period summary', async () => {
    const dec1EarlyTr = new Date('2026-11-30T22:30:00.000Z');

    prisma.order.findMany.mockResolvedValue([
      {
        createdAt: dec1EarlyTr,
        totalAmount: 120,
        shippingCost: 0,
        taxRate: 20,
        taxAmount: 20,
      },
    ]);
    prisma.returnItem.findMany.mockResolvedValue([
      {
        taxRate: 20,
        refundAmount: 60,
        refundTaxAmount: 10,
        return: { completedAt: dec1EarlyTr },
      },
    ]);
    prisma.transaction.findMany
      .mockResolvedValueOnce([
        {
          amount: 110,
          taxRate: 10,
          taxAmount: 10,
          transactionDate: dec1EarlyTr,
        },
      ])
      .mockResolvedValueOnce([
        {
          amount: 55,
          taxRate: 10,
          taxAmount: 5,
          transactionDate: dec1EarlyTr,
        },
      ]);

    const vatReport = await service.getVatReport(2026);
    const november = vatReport.lines[10];
    const december = vatReport.lines[11];

    expect(november).toEqual({
      period: '2026-11',
      salesVat: 0,
      purchaseVat: 0,
      netVat: 0,
    });
    // salesVat = 20 (order) - 10 (return) + 10 (manual income) = 20; purchaseVat = 5
    expect(december).toEqual({
      period: '2026-12',
      salesVat: 20,
      purchaseVat: 5,
      netVat: 15,
    });

    // Verify period summary date range boundary includes dec1EarlyTr in Dec (not Nov)
    await service.getPeriodSummary(2026, 11);
    const novRange =
      prisma.order.findMany.mock.calls[
        prisma.order.findMany.mock.calls.length - 1
      ][0].where.createdAt;
    expect(dec1EarlyTr.getTime()).toBeGreaterThan(novRange.lte.getTime());

    await service.getPeriodSummary(2026, 12);
    const decRange =
      prisma.order.findMany.mock.calls[
        prisma.order.findMany.mock.calls.length - 1
      ][0].where.createdAt;
    expect(dec1EarlyTr.getTime()).toBeGreaterThanOrEqual(
      decRange.gte.getTime(),
    );
    expect(dec1EarlyTr.getTime()).toBeLessThanOrEqual(decRange.lte.getTime());
  });
});
