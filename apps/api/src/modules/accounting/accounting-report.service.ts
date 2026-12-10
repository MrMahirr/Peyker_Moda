import { Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  OrderStatus,
  PaymentKind,
  PaymentStatus,
  Prisma,
  ReturnStatus,
  TransactionType,
} from '@prisma/client';
import {
  DEFAULT_BUSINESS_TIMEZONE,
  REVENUE_CHARGE_PAYMENT_WHERE,
  REVENUE_PAYMENT_WHERE,
  REVENUE_REFUND_PAYMENT_WHERE,
  computeInclusiveVat,
  endOfBusinessDay,
  extractIncludedVat,
  formatBusinessDate,
  fromCents,
  getBusinessDateParts,
  getBusinessMonthDateRange,
  getBusinessYearDateRange,
  isRevenuePayment,
  startOfBusinessDay,
  startOfBusinessMonth,
  startOfBusinessWeek,
  toCents,
} from '../../common/utils';
import { PrismaService } from '../../prisma/prisma.service';
import { TaxSettingsService } from '../settings/tax-settings.service';
import { AccountingPeriodSummary } from './accounting.types';
import { AccountingStorageService } from './accounting-storage.service';

export interface VatRateBreakdownItem {
  taxRate: number;
  base: number;
  vat: number;
  salesBase: number;
  salesVat: number;
  purchaseBase: number;
  purchaseVat: number;
}

const SOLD_ORDER_PAYMENT_STATUSES: PaymentStatus[] = [
  PaymentStatus.COMPLETED,
  PaymentStatus.PARTIAL,
  PaymentStatus.REFUNDED,
];

@Injectable()
export class AccountingReportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: AccountingStorageService,
    @Optional()
    private readonly taxSettingsService?: TaxSettingsService,
    @Optional()
    private readonly configService?: ConfigService,
  ) {}

  private get businessTimezone(): string {
    return (
      this.configService?.get<string>(
        'app.businessTimezone',
        DEFAULT_BUSINESS_TIMEZONE,
      ) ?? DEFAULT_BUSINESS_TIMEZONE
    );
  }

  async getZReport(period: string = 'daily') {
    const now = new Date();
    const todayBusinessDate = this.getBusinessDateKey(now);
    const endDate = endOfBusinessDay(todayBusinessDate, this.businessTimezone);
    let startDate: Date;

    if (period === 'weekly') {
      startDate = startOfBusinessWeek(now, this.businessTimezone);
    } else if (period === 'monthly') {
      startDate = startOfBusinessMonth(now, this.businessTimezone);
    } else {
      // daily
      startDate = startOfBusinessDay(todayBusinessDate, this.businessTimezone);
    }

    // Kasa başlangıç bakiyesi & kapatılmış günlük Z-raporu kontrolü
    const snapshots = await this.storage.getZReportSnapshots();
    let startBalance = 0;

    if (period === 'daily') {
      const existingSnapshot = snapshots.find(
        (s) => s.date === todayBusinessDate,
      );
      if (existingSnapshot) {
        return existingSnapshot;
      }

      if (snapshots.length > 0) {
        const lastSnapshot = snapshots[snapshots.length - 1];
        startBalance = lastSnapshot.cashFlow.safeBalance;
      }
    }

    const dateRange = { gte: startDate, lte: endDate };

    const [transactions, paymentsList, soldOrders, refundedReturnItems] =
      await Promise.all([
        this.prisma.transaction.findMany({
          where: { transactionDate: dateRange },
        }),
        this.prisma.payment.findMany({
          where: {
            ...REVENUE_PAYMENT_WHERE,
            createdAt: dateRange,
          },
        }),
        this.prisma.order.findMany({
          where: {
            createdAt: dateRange,
            status: { not: OrderStatus.CANCELLED },
            paymentStatus: { in: SOLD_ORDER_PAYMENT_STATUSES },
          },
          select: {
            totalAmount: true,
            shippingCost: true,
            shippingTaxAmount: true,
            shippingTaxRate: true,
            taxRate: true,
            taxAmount: true,
          },
        }),
        this.prisma.returnItem.findMany({
          where: {
            return: {
              status: ReturnStatus.COMPLETED,
              completedAt: dateRange,
            },
          },
          select: {
            taxRate: true,
            refundAmount: true,
            refundTaxAmount: true,
          },
        }),
      ]);

    let totalSales = 0;
    let totalReturns = 0;
    let cash = 0;
    let creditCard = 0;
    let other = 0;
    let cashIn = 0;
    let cashOut = 0;
    let manualIncomeVatCents = 0;

    // 1. Manuel İşlemler (Gelir / Gider) — kategori/açıklama eşleştirmesi yapılmaz
    for (const t of transactions) {
      const amount = Number(t.amount);
      if (t.type === TransactionType.INCOME) {
        if (!t.orderId) {
          totalSales += amount;
          cashIn += amount;

          if (t.paymentMethod === 'CASH') cash += amount;
          else if (t.paymentMethod === 'CREDIT_CARD') creditCard += amount;
          else other += amount;

          if (t.taxAmount !== null && t.taxAmount !== undefined) {
            manualIncomeVatCents += toCents(Number(t.taxAmount));
          }
        }
      } else if (t.type === TransactionType.EXPENSE) {
        cashOut += amount;
      }
    }

    // 2. Ödemeler (CHARGE tahsilatlar + REFUND iadeler; STORE_CREDIT gelir/kasa dışı tutulur)
    const revenuePayments = paymentsList.filter((p) => isRevenuePayment(p));
    for (const p of revenuePayments) {
      const amount = Number(p.amount);
      if (p.kind === PaymentKind.REFUND) {
        totalReturns += amount;
        cashOut += amount;

        if (p.method === 'CASH') cash -= amount;
        else if (p.method === 'CREDIT_CARD') creditCard -= amount;
        else other -= amount;
      } else {
        totalSales += amount;
        cashIn += amount;

        if (p.method === 'CASH') cash += amount;
        else if (p.method === 'CREDIT_CARD') creditCard += amount;
        else other += amount;
      }
    }

    const soldOrdersVatCents = soldOrders.reduce(
      (sum, order) => sum + this.resolveOrderTaxBreakdown(order).totalTaxCents,
      0,
    );
    const returnItemsVatCents = refundedReturnItems.reduce(
      (sum, item) => sum + this.resolveReturnItemTaxCents(item).taxCents,
      0,
    );

    const netSales = this.roundCurrency(totalSales - totalReturns);
    const totalTax = fromCents(
      soldOrdersVatCents - returnItemsVatCents + manualIncomeVatCents,
    );
    const safeBalance = this.roundCurrency(startBalance + cashIn - cashOut);

    let titlePrefix = 'Z';
    if (period === 'weekly') titlePrefix = 'W';
    if (period === 'monthly') titlePrefix = 'M';

    const startBusinessDate =
      period === 'daily'
        ? todayBusinessDate
        : this.getBusinessDateKey(startDate);

    return {
      date: `${this.formatDisplayDate(startBusinessDate)} - ${this.formatDisplayDate(todayBusinessDate)}`,
      reportNo: `${titlePrefix}-${todayBusinessDate.replace(/-/g, '')}`,
      summary: {
        totalSales: this.roundCurrency(totalSales),
        totalReturns: this.roundCurrency(totalReturns),
        netSales,
        totalTax,
        transactionCount: transactions.length + revenuePayments.length,
      },
      payments: {
        cash: this.roundCurrency(cash),
        creditCard: this.roundCurrency(creditCard),
        other: this.roundCurrency(other),
      },
      cashFlow: {
        startBalance: this.roundCurrency(startBalance),
        cashIn: this.roundCurrency(cashIn),
        cashOut: this.roundCurrency(cashOut),
        safeBalance,
      },
    };
  }

  async closeZReport() {
    const currentReport = await this.getZReport('daily');
    const now = new Date();
    const todayBusinessDate = this.getBusinessDateKey(now);

    const snapshots = await this.storage.getZReportSnapshots();

    if (snapshots.some((s) => s.date === todayBusinessDate)) {
      return currentReport;
    }

    const snapshot = {
      ...currentReport,
      date: todayBusinessDate,
      closedAt: now.toISOString(),
    };

    snapshots.push(snapshot);
    await this.storage.saveZReportSnapshots(snapshots);

    return snapshot;
  }

  async getVatReport(year: number) {
    const dateRange = this.getYearDateRange(year);

    const [soldOrders, refundedReturnItems, manualIncomes, expenses] =
      await Promise.all([
        this.prisma.order.findMany({
          where: {
            createdAt: dateRange,
            status: { not: OrderStatus.CANCELLED },
            paymentStatus: { in: SOLD_ORDER_PAYMENT_STATUSES },
          },
          select: {
            createdAt: true,
            totalAmount: true,
            shippingCost: true,
            shippingTaxAmount: true,
            shippingTaxRate: true,
            taxRate: true,
            taxAmount: true,
          },
        }),
        this.prisma.returnItem.findMany({
          where: {
            return: {
              status: ReturnStatus.COMPLETED,
              completedAt: dateRange,
            },
          },
          select: {
            taxRate: true,
            refundAmount: true,
            refundTaxAmount: true,
            return: {
              select: {
                completedAt: true,
              },
            },
          },
        }),
        this.prisma.transaction.findMany({
          where: {
            type: TransactionType.INCOME,
            orderId: null,
            transactionDate: dateRange,
          },
          select: {
            amount: true,
            taxRate: true,
            taxAmount: true,
            transactionDate: true,
          },
        }),
        this.prisma.transaction.findMany({
          where: {
            type: TransactionType.EXPENSE,
            transactionDate: dateRange,
          },
          select: {
            amount: true,
            taxRate: true,
            taxAmount: true,
            transactionDate: true,
          },
        }),
      ]);

    const lines = Array.from({ length: 12 }, (_, index) => ({
      period: `${year}-${String(index + 1).padStart(2, '0')}`,
      salesVatCents: 0,
      purchaseVatCents: 0,
    }));

    const breakdownMap = new Map<
      number,
      {
        salesBaseCents: number;
        salesVatCents: number;
        purchaseBaseCents: number;
        purchaseVatCents: number;
      }
    >();

    const getBucket = (rate: number) => {
      const normalizedRate = Math.max(0, Math.round(rate));
      let bucket = breakdownMap.get(normalizedRate);
      if (!bucket) {
        bucket = {
          salesBaseCents: 0,
          salesVatCents: 0,
          purchaseBaseCents: 0,
          purchaseVatCents: 0,
        };
        breakdownMap.set(normalizedRate, bucket);
      }
      return bucket;
    };

    for (const order of soldOrders) {
      const monthIndex = this.getBusinessMonthIndex(order.createdAt);
      const {
        goodsTaxRate,
        goodsGrossCents,
        goodsTaxCents,
        shippingTaxRate,
        shippingGrossCents,
        shippingTaxCents,
        totalTaxCents,
      } = this.resolveOrderTaxBreakdown(order);
      lines[monthIndex].salesVatCents += totalTaxCents;

      const goodsBucket = getBucket(goodsTaxRate);
      goodsBucket.salesVatCents += goodsTaxCents;
      goodsBucket.salesBaseCents += goodsGrossCents - goodsTaxCents;

      if (shippingGrossCents > 0 && shippingTaxRate !== null) {
        const shippingBucket = getBucket(shippingTaxRate);
        shippingBucket.salesVatCents += shippingTaxCents;
        shippingBucket.salesBaseCents += shippingGrossCents - shippingTaxCents;
      }
    }

    for (const item of refundedReturnItems) {
      if (!item.return.completedAt) {
        continue;
      }
      const monthIndex = this.getBusinessMonthIndex(item.return.completedAt);
      const { taxRate, grossCents, taxCents } =
        this.resolveReturnItemTaxCents(item);
      lines[monthIndex].salesVatCents -= taxCents;

      const bucket = getBucket(taxRate);
      bucket.salesVatCents -= taxCents;
      bucket.salesBaseCents -= grossCents - taxCents;
    }

    for (const income of manualIncomes) {
      if (income.taxAmount === null || income.taxAmount === undefined) {
        continue;
      }
      const monthIndex = this.getBusinessMonthIndex(income.transactionDate);
      const taxCents = toCents(Number(income.taxAmount));
      const grossCents = toCents(Number(income.amount));
      const rate = income.taxRate ?? 0;

      lines[monthIndex].salesVatCents += taxCents;

      const bucket = getBucket(rate);
      bucket.salesVatCents += taxCents;
      bucket.salesBaseCents += grossCents - taxCents;
    }

    for (const expense of expenses) {
      // KDV kaydı olmayan (taxAmount = null) giderler 0 KDV kabul edilir
      if (expense.taxAmount === null || expense.taxAmount === undefined) {
        continue;
      }
      const monthIndex = this.getBusinessMonthIndex(expense.transactionDate);
      const taxCents = toCents(Number(expense.taxAmount));
      const grossCents = toCents(Number(expense.amount));
      const rate = expense.taxRate ?? 0;

      lines[monthIndex].purchaseVatCents += taxCents;

      const bucket = getBucket(rate);
      bucket.purchaseVatCents += taxCents;
      bucket.purchaseBaseCents += grossCents - taxCents;
    }

    const breakdown: VatRateBreakdownItem[] = Array.from(breakdownMap.entries())
      .sort(([rateA], [rateB]) => rateA - rateB)
      .map(([taxRate, bucket]) => ({
        taxRate,
        base: fromCents(bucket.salesBaseCents),
        vat: fromCents(bucket.salesVatCents),
        salesBase: fromCents(bucket.salesBaseCents),
        salesVat: fromCents(bucket.salesVatCents),
        purchaseBase: fromCents(bucket.purchaseBaseCents),
        purchaseVat: fromCents(bucket.purchaseVatCents),
      }));

    return {
      lines: lines.map((line) => ({
        period: line.period,
        salesVat: fromCents(line.salesVatCents),
        purchaseVat: fromCents(line.purchaseVatCents),
        netVat: fromCents(line.salesVatCents - line.purchaseVatCents),
      })),
      breakdown,
    };
  }

  async getPeriodSummary(
    year: number,
    month: number,
  ): Promise<AccountingPeriodSummary> {
    // 1. Önce bu dönemin kapatılıp kapatılmadığını kontrol et
    const closedPeriods = await this.storage.getClosedPeriods();
    const existingClosedPeriod = closedPeriods.find(
      (period) => period.year === year && period.month === month,
    );

    if (existingClosedPeriod) {
      return {
        ...existingClosedPeriod.summary,
        isClosed: true,
      };
    }

    const dateRange = this.getMonthDateRange(year, month);

    const [
      incomeAggregate,
      expenseAggregate,
      chargePaymentAggregate,
      refundPaymentAggregate,
      soldOrders,
      refundedReturnItems,
    ] = await Promise.all([
      this.prisma.transaction.aggregate({
        where: {
          type: TransactionType.INCOME,
          orderId: null,
          transactionDate: dateRange,
        },
        _sum: {
          amount: true,
          taxAmount: true,
        },
      }),
      this.prisma.transaction.aggregate({
        where: {
          type: TransactionType.EXPENSE,
          transactionDate: dateRange,
        },
        _sum: {
          amount: true,
          taxAmount: true,
        },
      }),
      this.prisma.payment.aggregate({
        where: {
          ...REVENUE_CHARGE_PAYMENT_WHERE,
          createdAt: dateRange,
        },
        _sum: {
          amount: true,
        },
      }),
      this.prisma.payment.aggregate({
        where: {
          ...REVENUE_REFUND_PAYMENT_WHERE,
          createdAt: dateRange,
        },
        _sum: {
          amount: true,
        },
      }),
      this.prisma.order.findMany({
        where: {
          createdAt: dateRange,
          status: { not: OrderStatus.CANCELLED },
          paymentStatus: { in: SOLD_ORDER_PAYMENT_STATUSES },
        },
        select: {
          totalAmount: true,
          shippingCost: true,
          shippingTaxAmount: true,
          shippingTaxRate: true,
          taxRate: true,
          taxAmount: true,
        },
      }),
      this.prisma.returnItem.findMany({
        where: {
          return: {
            status: ReturnStatus.COMPLETED,
            completedAt: dateRange,
          },
        },
        select: {
          taxRate: true,
          refundAmount: true,
          refundTaxAmount: true,
        },
      }),
    ]);

    const transactionIncome = Number(incomeAggregate._sum.amount ?? 0);
    const transactionExpense = Number(expenseAggregate._sum.amount ?? 0);
    const chargeIncome = Number(chargePaymentAggregate._sum.amount ?? 0);
    const refundTotal = Number(refundPaymentAggregate._sum.amount ?? 0);
    const paymentIncome = chargeIncome - refundTotal;
    const totalIncome = transactionIncome + paymentIncome;
    const totalExpense = transactionExpense;

    const soldOrdersVatCents = soldOrders.reduce(
      (sum, order) => sum + this.resolveOrderTaxBreakdown(order).totalTaxCents,
      0,
    );
    const returnItemsVatCents = refundedReturnItems.reduce(
      (sum, item) => sum + this.resolveReturnItemTaxCents(item).taxCents,
      0,
    );
    const manualIncomeVatCents = toCents(
      Number(incomeAggregate._sum.taxAmount ?? 0),
    );
    const salesVat = fromCents(
      soldOrdersVatCents - returnItemsVatCents + manualIncomeVatCents,
    );
    const purchaseVat = Number(expenseAggregate._sum.taxAmount ?? 0);

    return {
      period: `${year}-${String(month).padStart(2, '0')}`,
      totalIncome: this.roundCurrency(totalIncome),
      totalExpense: this.roundCurrency(totalExpense),
      netProfit: this.roundCurrency(totalIncome - totalExpense),
      taxPayable: this.roundCurrency(Math.max(0, salesVat - purchaseVat)),
      isClosed: false,
    };
  }

  private resolveOrderTaxBreakdown(order: {
    totalAmount?: Prisma.Decimal | number | string | null;
    shippingCost?: Prisma.Decimal | number | string | null;
    shippingTaxAmount?: Prisma.Decimal | number | string | null;
    shippingTaxRate?: Prisma.Decimal | number | string | null;
    taxRate?: number | null;
    taxAmount?: Prisma.Decimal | number | string | null;
  }): {
    goodsTaxRate: number;
    goodsGrossCents: number;
    goodsTaxCents: number;
    shippingTaxRate: number | null;
    shippingGrossCents: number;
    shippingTaxCents: number;
    totalTaxCents: number;
  } {
    const totalCents = toCents(Number(order.totalAmount ?? 0));
    const shippingGrossCents = Math.max(
      0,
      toCents(Number(order.shippingCost ?? 0)),
    );
    const goodsGrossCents = Math.max(0, totalCents - shippingGrossCents);
    const goodsTaxRate = order.taxRate ?? 0;

    const hasShippingTaxRate =
      order.shippingTaxRate !== null && order.shippingTaxRate !== undefined;
    const parsedShippingTaxRate = hasShippingTaxRate
      ? Number(order.shippingTaxRate)
      : null;
    const storedShippingTaxCents =
      order.shippingTaxAmount !== null && order.shippingTaxAmount !== undefined
        ? Math.max(0, toCents(Number(order.shippingTaxAmount)))
        : 0;

    let shippingTaxRate: number | null = parsedShippingTaxRate;
    let shippingTaxCents = 0;

    if (shippingGrossCents > 0 && parsedShippingTaxRate !== null) {
      shippingTaxCents =
        storedShippingTaxCents > 0 || parsedShippingTaxRate <= 0
          ? storedShippingTaxCents
          : computeInclusiveVat(shippingGrossCents, parsedShippingTaxRate);
    } else if (storedShippingTaxCents > 0) {
      shippingTaxCents = storedShippingTaxCents;
      shippingTaxRate = goodsTaxRate;
    }

    const hasStoredTaxAmount =
      order.taxAmount !== null && order.taxAmount !== undefined;
    const storedTaxCents = hasStoredTaxAmount
      ? toCents(Number(order.taxAmount))
      : null;
    const storedGoodsTaxCents =
      storedTaxCents !== null
        ? Math.max(0, storedTaxCents - shippingTaxCents)
        : null;

    let goodsTaxCents: number;
    if (
      storedGoodsTaxCents !== null &&
      (storedGoodsTaxCents > 0 || goodsTaxRate <= 0 || goodsGrossCents === 0)
    ) {
      goodsTaxCents = storedGoodsTaxCents;
    } else {
      // Legacy siparişlerde taxAmount boş/0 ise siparişin saklı taxRate değeriyle ayrıştır
      goodsTaxCents = extractIncludedVat(goodsGrossCents, goodsTaxRate);
    }

    return {
      goodsTaxRate,
      goodsGrossCents,
      goodsTaxCents,
      shippingTaxRate,
      shippingGrossCents,
      shippingTaxCents,
      totalTaxCents: goodsTaxCents + shippingTaxCents,
    };
  }

  private resolveReturnItemTaxCents(item: {
    taxRate?: number | null;
    refundAmount?: Prisma.Decimal | number | string | null;
    refundTaxAmount?: Prisma.Decimal | number | string | null;
  }): { taxRate: number; grossCents: number; taxCents: number } {
    const grossCents = Math.max(0, toCents(Number(item.refundAmount ?? 0)));
    const taxRate = item.taxRate ?? 0;

    const hasStoredTax =
      item.refundTaxAmount !== null && item.refundTaxAmount !== undefined;
    const storedTaxCents = hasStoredTax
      ? toCents(Number(item.refundTaxAmount))
      : null;

    if (
      storedTaxCents !== null &&
      (storedTaxCents > 0 || taxRate <= 0 || grossCents === 0)
    ) {
      return { taxRate, grossCents, taxCents: storedTaxCents };
    }

    return {
      taxRate,
      grossCents,
      taxCents: extractIncludedVat(grossCents, taxRate),
    };
  }

  private getBusinessDateKey(date: Date = new Date()): string {
    return formatBusinessDate(date, this.businessTimezone);
  }

  private formatDisplayDate(businessDate: string): string {
    const [year, month, day] = businessDate.split('-');
    return `${day}.${month}.${year}`;
  }

  private roundCurrency(value: number) {
    return Number(value.toFixed(2));
  }

  private getBusinessMonthIndex(date: Date): number {
    return getBusinessDateParts(date, this.businessTimezone).month - 1;
  }

  private getYearDateRange(year: number) {
    return getBusinessYearDateRange(year, this.businessTimezone);
  }

  private getMonthDateRange(year: number, month: number) {
    return getBusinessMonthDateRange(year, month, this.businessTimezone);
  }
}
