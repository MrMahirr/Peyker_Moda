import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  OrderStatus,
  PaymentKind,
  PaymentMethod,
  PaymentStatus,
  TransactionType,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { TaxSettingsService } from '../settings/tax-settings.service';
import { CreateTransactionDto } from './dto';
import { TransactionsService } from './transactions.service';

describe('TransactionsService (VAT snapshots & CHARGE-REFUND reports)', () => {
  let service: TransactionsService;
  let taxSettingsService: { getTaxRate: jest.Mock };
  let prisma: {
    transaction: {
      create: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      findMany: jest.Mock;
      aggregate: jest.Mock;
    };
    order: { findMany: jest.Mock; groupBy: jest.Mock };
    payment: { groupBy: jest.Mock; aggregate: jest.Mock };
  };

  beforeEach(() => {
    prisma = {
      transaction: {
        create: jest.fn(({ data }) => Promise.resolve({ id: 'tx-1', ...data })),
        findUnique: jest.fn(),
        update: jest.fn(({ data }) => Promise.resolve({ id: 'tx-1', ...data })),
        findMany: jest.fn().mockResolvedValue([]),
        aggregate: jest
          .fn()
          .mockResolvedValue({ _sum: { amount: 0 }, _count: 0 }),
      },
      order: {
        findMany: jest.fn().mockResolvedValue([]),
        groupBy: jest.fn().mockResolvedValue([]),
      },
      payment: {
        groupBy: jest.fn().mockResolvedValue([]),
        aggregate: jest
          .fn()
          .mockResolvedValue({ _sum: { amount: 0 }, _count: 0 }),
      },
    };
    taxSettingsService = {
      getTaxRate: jest.fn().mockResolvedValue(20),
    };
    const configService = {
      get: jest.fn().mockReturnValue('Europe/Istanbul'),
    } as unknown as ConfigService;

    service = new TransactionsService(
      prisma as unknown as PrismaService,
      configService,
      taxSettingsService as unknown as TaxSettingsService,
    );
  });

  it('defaults manual INCOME taxRate to current TaxSettingsService rate and computes taxAmount server-side', async () => {
    taxSettingsService.getTaxRate.mockResolvedValue(10);

    const created = await service.create(
      {
        type: TransactionType.INCOME,
        amount: 110,
        description: 'Danışmanlık geliri',
        paymentMethod: PaymentMethod.CASH,
      },
      'user-1',
    );

    expect(taxSettingsService.getTaxRate).toHaveBeenCalledTimes(1);
    expect(created.taxRate).toBe(10);
    expect(created.taxAmount).toBe(10);
  });

  it('defaults manual EXPENSE taxRate and taxAmount to null unless explicitly provided', async () => {
    const nonVatExpense = await service.create(
      {
        type: TransactionType.EXPENSE,
        amount: 5000,
        description: 'Kira ödemesi',
        paymentMethod: PaymentMethod.BANK_TRANSFER,
      },
      'user-1',
    );

    expect(taxSettingsService.getTaxRate).not.toHaveBeenCalled();
    expect(nonVatExpense.taxRate).toBeNull();
    expect(nonVatExpense.taxAmount).toBeNull();

    const vatExpense = await service.create(
      {
        type: TransactionType.EXPENSE,
        amount: 120,
        taxRate: 20,
        description: 'Mal alımı',
        paymentMethod: PaymentMethod.BANK_TRANSFER,
      },
      'user-1',
    );

    expect(vatExpense.taxRate).toBe(20);
    expect(vatExpense.taxAmount).toBe(20);
  });

  it('validates taxRate (0..100 integer) and rejects client taxAmount in CreateTransactionDto', async () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    });

    await expect(
      pipe.transform(
        {
          type: TransactionType.EXPENSE,
          amount: 100,
          description: 'Test',
          taxRate: 150,
        },
        { type: 'body', metatype: CreateTransactionDto },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      pipe.transform(
        {
          type: TransactionType.INCOME,
          amount: 100,
          description: 'Test',
          taxAmount: 99,
        },
        { type: 'body', metatype: CreateTransactionDto },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('computes getZReport net sales as CHARGE minus REFUND payments', async () => {
    prisma.order.findMany.mockResolvedValue([
      { id: 'o1', status: OrderStatus.COMPLETED, totalAmount: 300 },
    ]);
    prisma.payment.groupBy.mockResolvedValue([
      {
        method: PaymentMethod.CASH,
        kind: PaymentKind.CHARGE,
        _sum: { amount: 300 },
        _count: 2,
      },
      {
        method: PaymentMethod.CASH,
        kind: PaymentKind.REFUND,
        _sum: { amount: 100 },
        _count: 1,
      },
    ]);
    prisma.transaction.findMany.mockResolvedValue([
      { type: TransactionType.INCOME, amount: 50, orderId: null },
      { type: TransactionType.EXPENSE, amount: 25, orderId: null },
    ]);

    const z = await service.getZReport('2026-05-10');

    expect(z.sales).toEqual({ gross: 300, returns: 100, net: 200 });
    expect(z.paymentMethods).toEqual([
      { method: PaymentMethod.CASH, count: 2, amount: 200 },
    ]);
    expect(z.grandTotal).toBe(225); // 200 + 50 - 25
  });

  it('subtracts REFUND payments in getCashBankBalances', async () => {
    prisma.transaction.aggregate
      .mockResolvedValueOnce({ _sum: { amount: 50 } }) // cash income
      .mockResolvedValueOnce({ _sum: { amount: 20 } }) // cash expense
      .mockResolvedValueOnce({ _sum: { amount: 100 } }) // bank income
      .mockResolvedValueOnce({ _sum: { amount: 40 } }); // bank expense
    prisma.payment.aggregate
      .mockResolvedValueOnce({ _sum: { amount: 300 } }) // cash charge
      .mockResolvedValueOnce({ _sum: { amount: 100 } }) // cash refund
      .mockResolvedValueOnce({ _sum: { amount: 500 } }) // bank charge
      .mockResolvedValueOnce({ _sum: { amount: 50 } }); // bank refund

    const balances = await service.getCashBankBalances();

    expect(balances.cashBalance).toBe(230); // 50 + 300 - 20 - 100
    expect(balances.bankBalance).toBe(510); // 100 + 500 - 40 - 50
    expect(balances.totalBalance).toBe(740);
  });

  it('excludes STORE_CREDIT from getZReport and getSummary (60 cash + exchange 60 credit + 35 cash => 95)', async () => {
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

    const z = await service.getZReport('2026-05-10');
    expect(prisma.payment.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: PaymentStatus.COMPLETED,
          method: { not: PaymentMethod.STORE_CREDIT },
        }),
      }),
    );
    expect(z.sales).toEqual({ gross: 95, returns: 0, net: 95 });
    expect(z.paymentMethods).toEqual([
      { method: PaymentMethod.CASH, count: 2, amount: 95 },
    ]);

    await service.getSummary({
      startDate: '2026-05-01',
      endDate: '2026-05-31',
    });
    expect(prisma.payment.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: PaymentStatus.COMPLETED,
          kind: PaymentKind.CHARGE,
          method: { not: PaymentMethod.STORE_CREDIT },
        }),
      }),
    );
  });

  it('groups getSalesReport keys by Europe/Istanbul day, ISO week (Monday), and month', async () => {
    const earlyMondayTr = new Date('2026-12-06T22:30:00.000Z'); // TR 2026-12-07 01:30 (Monday)
    const earlyDecTr = new Date('2026-11-30T21:30:00.000Z'); // TR 2026-12-01 00:30

    prisma.order.findMany.mockResolvedValue([
      {
        createdAt: earlyMondayTr,
        totalAmount: 200,
        status: OrderStatus.COMPLETED,
        paymentStatus: PaymentStatus.COMPLETED,
      },
    ]);

    const dayReport = await service.getSalesReport({
      startDate: '2026-12-06',
      endDate: '2026-12-07',
      groupBy: 'day',
    });
    expect(dayReport.salesByDate).toEqual([
      { date: '2026-12-07', count: 1, amount: 200 },
    ]);

    const weekReport = await service.getSalesReport({
      startDate: '2026-12-06',
      endDate: '2026-12-07',
      groupBy: 'week',
    });
    expect(weekReport.salesByDate).toEqual([
      { date: '2026-12-07', count: 1, amount: 200 },
    ]);

    prisma.order.findMany.mockResolvedValue([
      {
        createdAt: earlyDecTr,
        totalAmount: 100,
        status: OrderStatus.COMPLETED,
        paymentStatus: PaymentStatus.COMPLETED,
      },
      {
        createdAt: earlyMondayTr,
        totalAmount: 200,
        status: OrderStatus.COMPLETED,
        paymentStatus: PaymentStatus.COMPLETED,
      },
    ]);

    const monthReport = await service.getSalesReport({
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      groupBy: 'month',
    });
    expect(monthReport.salesByDate).toEqual([
      { date: '2026-12', count: 2, amount: 300 },
    ]);
  });
});
