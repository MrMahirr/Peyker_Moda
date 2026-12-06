import { ConflictException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AccountingDuePaymentService } from './accounting-due-payment.service';
import { AccountingReportService } from './accounting-report.service';
import { AccountingService } from './accounting.service';
import { AccountingStorageService } from './accounting-storage.service';
import {
  AccountingCheckStatus,
  AccountingCheckType,
  AccountingDuePaymentStatus,
  AccountingInstallmentStatus,
} from './accounting.types';

describe('AccountingDuePaymentService & AccountingService.closePeriod (Europe/Istanbul TZ)', () => {
  let duePaymentService: AccountingDuePaymentService;

  beforeEach(() => {
    duePaymentService = new AccountingDuePaymentService();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('calculates check overdue days using Europe/Istanbul business date between 00:00 and 03:00 TR', () => {
    // 2026-12-06T22:30:00Z = 2026-12-07 01:30 Europe/Istanbul
    jest.useFakeTimers().setSystemTime(new Date('2026-12-06T22:30:00.000Z'));

    const duePayments = duePaymentService.fromChecks([
      {
        id: 'chk-1',
        type: AccountingCheckType.RECEIVED,
        checkNumber: 'CHK-1',
        bankName: 'Is Bankasi',
        amount: 1000,
        dueDate: '2026-12-06T00:00:00.000Z',
        status: AccountingCheckStatus.PENDING,
        createdAt: '2026-11-01T00:00:00.000Z',
      },
      {
        id: 'chk-2',
        type: AccountingCheckType.GIVEN,
        checkNumber: 'CHK-2',
        bankName: 'Ziraat',
        amount: 2000,
        dueDate: '2026-12-07',
        status: AccountingCheckStatus.PENDING,
        createdAt: '2026-11-01T00:00:00.000Z',
      },
      {
        id: 'chk-3',
        type: AccountingCheckType.RECEIVED,
        checkNumber: 'CHK-3',
        bankName: 'Garanti',
        amount: 3000,
        dueDate: '2026-12-08T00:00:00.000Z',
        status: AccountingCheckStatus.PENDING,
        createdAt: '2026-11-01T00:00:00.000Z',
      },
    ]);

    expect(duePayments[0]).toMatchObject({
      id: 'check-chk-1',
      status: AccountingDuePaymentStatus.OVERDUE,
      daysOverdue: 1,
    });
    expect(duePayments[1]).toMatchObject({
      id: 'check-chk-2',
      status: AccountingDuePaymentStatus.DUE_TODAY,
      daysOverdue: 0,
    });
    expect(duePayments[2]).toMatchObject({
      id: 'check-chk-3',
      status: AccountingDuePaymentStatus.UPCOMING,
      daysOverdue: 0,
    });
  });

  it('evaluates installment nextDueDate in Europe/Istanbul across UTC midnight', () => {
    // 2026-12-06T22:30:00Z = 2026-12-07 01:30 Europe/Istanbul
    jest.useFakeTimers().setSystemTime(new Date('2026-12-06T22:30:00.000Z'));

    const duePayments = duePaymentService.fromInstallments([
      {
        id: 'inst-1',
        orderId: 'ord-1',
        orderNumber: 'PM-1',
        customerName: 'Ayse Yilmaz',
        totalAmount: 1000,
        paidAmount: 500,
        remainingAmount: 500,
        installmentCount: 2,
        paidInstallments: 1,
        // 2026-12-06T22:00:00Z is 2026-12-07 01:00 TR -> same business day
        nextDueDate: '2026-12-06T22:00:00.000Z',
        status: AccountingInstallmentStatus.ACTIVE,
      },
      {
        id: 'inst-2',
        orderId: 'ord-2',
        orderNumber: 'PM-2',
        customerName: 'Fatma Kaya',
        totalAmount: 1000,
        paidAmount: 500,
        remainingAmount: 500,
        installmentCount: 2,
        paidInstallments: 1,
        // 2026-12-05T22:00:00Z is 2026-12-06 01:00 TR -> 1 day overdue
        nextDueDate: '2026-12-05T22:00:00.000Z',
        status: AccountingInstallmentStatus.OVERDUE,
      },
    ]);

    expect(duePayments[0]).toMatchObject({
      id: 'installment-inst-1',
      status: AccountingDuePaymentStatus.DUE_TODAY,
      daysOverdue: 0,
    });
    expect(duePayments[1]).toMatchObject({
      id: 'installment-inst-2',
      status: AccountingDuePaymentStatus.OVERDUE,
      daysOverdue: 1,
    });
  });

  it('allows closing November at 2026-11-30T21:30:00Z (TR 2026-12-01 00:30) and blocks December', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-11-30T21:30:00.000Z'));

    const storage = {
      getClosedPeriods: jest.fn().mockResolvedValue([]),
      saveClosedPeriods: jest.fn().mockResolvedValue(undefined),
    };
    const reportService = {
      getPeriodSummary: jest.fn().mockResolvedValue({
        period: '2026-11',
        totalIncome: 1000,
        totalExpense: 200,
        netProfit: 800,
        taxPayable: 100,
        isClosed: false,
      }),
    };
    const accountingService = new AccountingService(
      {} as PrismaService,
      storage as unknown as AccountingStorageService,
      reportService as unknown as AccountingReportService,
      duePaymentService,
    );

    const closed = await accountingService.closePeriod(
      { year: 2026, month: 11 },
      'user-1',
    );
    expect(closed.year).toBe(2026);
    expect(closed.month).toBe(11);
    expect(closed.summary.period).toBe('2026-11');

    await expect(
      accountingService.closePeriod({ year: 2026, month: 12 }, 'user-1'),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
