import {
  Injectable,
  NotFoundException,
  Logger,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { TaxSettingsService } from '../settings/tax-settings.service';
import {
  CreateTransactionDto,
  UpdateTransactionDto,
  TransactionQueryDto,
  ReportQueryDto,
} from './dto';
import {
  DEFAULT_TAX_RATE,
  REVENUE_CHARGE_PAYMENT_WHERE,
  REVENUE_PAYMENT_WHERE,
  REVENUE_REFUND_PAYMENT_WHERE,
  extractIncludedVat,
  fromCents,
  getConfiguredTaxRate,
  getPaginationParams,
  isRevenuePaymentMethod,
  createPaginatedResult,
  toBusinessDayRange,
  toCents,
  DEFAULT_BUSINESS_TIMEZONE,
} from '../../common/utils';
import {
  TransactionType,
  OrderStatus,
  PaymentKind,
  PaymentStatus,
} from '@prisma/client';

@Injectable()
export class TransactionsService {
  private readonly logger = new Logger(TransactionsService.name);

  constructor(
    private prisma: PrismaService,
    private configService: ConfigService,
    @Optional()
    private readonly taxSettingsService?: TaxSettingsService,
  ) {}

  private async getCurrentTaxRate(): Promise<number> {
    if (this.taxSettingsService) {
      return this.taxSettingsService.getTaxRate();
    }
    if (typeof this.prisma.setting?.findUnique === 'function') {
      return getConfiguredTaxRate(this.prisma, DEFAULT_TAX_RATE);
    }
    return DEFAULT_TAX_RATE;
  }

  private computeTransactionTaxAmount(
    amount: number,
    taxRate: number | null | undefined,
  ): number | null {
    if (taxRate === null || taxRate === undefined) {
      return null;
    }
    return fromCents(extractIncludedVat(toCents(Number(amount)), taxRate));
  }

  private get businessTimezone(): string {
    return this.configService.get<string>(
      'app.businessTimezone',
      DEFAULT_BUSINESS_TIMEZONE,
    );
  }

  /**
   * İşlem listesi
   */
  async findAll(query: TransactionQueryDto) {
    const { page, limit, skip } = getPaginationParams(query);

    const where: any = {};

    if (query.type) {
      where.type = query.type;
    }

    if (query.category) {
      where.category = { contains: query.category, mode: 'insensitive' };
    }

    if (query.startDate || query.endDate) {
      where.transactionDate = toBusinessDayRange(
        query.startDate,
        query.endDate,
        this.businessTimezone,
      );
    }

    const [transactions, total] = await Promise.all([
      this.prisma.transaction.findMany({
        where,
        skip,
        take: limit,
        orderBy: { transactionDate: 'desc' },
        include: {
          order: {
            select: { id: true, orderNumber: true },
          },
          user: {
            select: { firstName: true, lastName: true },
          },
        },
      }),
      this.prisma.transaction.count({ where }),
    ]);

    return createPaginatedResult(transactions, total, page, limit);
  }

  /**
   * Tekil işlem
   */
  async findOne(id: string) {
    const transaction = await this.prisma.transaction.findUnique({
      where: { id },
      include: {
        order: {
          select: { id: true, orderNumber: true, totalAmount: true },
        },
        user: {
          select: { firstName: true, lastName: true },
        },
      },
    });

    if (!transaction) {
      throw new NotFoundException('İşlem bulunamadı');
    }

    return transaction;
  }

  /**
   * Yeni işlem oluştur
   */
  async create(createTransactionDto: CreateTransactionDto, userId: string) {
    // INCOME için taxRate gönderilmezse güncel KDV oranı; EXPENSE için varsayılan null (KDV'siz)
    const effectiveTaxRate: number | null =
      createTransactionDto.taxRate !== undefined
        ? createTransactionDto.taxRate
        : createTransactionDto.type === TransactionType.INCOME
          ? await this.getCurrentTaxRate()
          : null;
    const taxAmount = this.computeTransactionTaxAmount(
      createTransactionDto.amount,
      effectiveTaxRate,
    );

    const transaction = await this.prisma.transaction.create({
      data: {
        type: createTransactionDto.type,
        amount: createTransactionDto.amount,
        description: createTransactionDto.description,
        category: createTransactionDto.category,
        paymentMethod: createTransactionDto.paymentMethod,
        orderId: createTransactionDto.orderId,
        reference: createTransactionDto.reference,
        taxRate: effectiveTaxRate,
        taxAmount,
        transactionDate: createTransactionDto.transactionDate
          ? new Date(createTransactionDto.transactionDate)
          : new Date(),
        userId,
      },
    });

    return transaction;
  }

  /**
   * İşlem güncelle
   */
  async update(id: string, updateTransactionDto: UpdateTransactionDto) {
    const transaction = await this.prisma.transaction.findUnique({
      where: { id },
    });
    if (!transaction) throw new NotFoundException('İşlem bulunamadı');

    const nextAmount =
      updateTransactionDto.amount !== undefined
        ? updateTransactionDto.amount
        : Number(transaction.amount);
    const nextTaxRate =
      updateTransactionDto.taxRate !== undefined
        ? updateTransactionDto.taxRate
        : transaction.taxRate;
    const shouldRecomputeTax =
      updateTransactionDto.amount !== undefined ||
      updateTransactionDto.taxRate !== undefined;

    return this.prisma.transaction.update({
      where: { id },
      data: {
        ...(updateTransactionDto.type !== undefined
          ? { type: updateTransactionDto.type }
          : {}),
        ...(updateTransactionDto.amount !== undefined
          ? { amount: updateTransactionDto.amount }
          : {}),
        ...(updateTransactionDto.description !== undefined
          ? { description: updateTransactionDto.description }
          : {}),
        ...(updateTransactionDto.category !== undefined
          ? { category: updateTransactionDto.category }
          : {}),
        ...(updateTransactionDto.paymentMethod !== undefined
          ? { paymentMethod: updateTransactionDto.paymentMethod }
          : {}),
        ...(updateTransactionDto.orderId !== undefined
          ? { orderId: updateTransactionDto.orderId }
          : {}),
        ...(updateTransactionDto.reference !== undefined
          ? { reference: updateTransactionDto.reference }
          : {}),
        ...(updateTransactionDto.transactionDate !== undefined
          ? { transactionDate: new Date(updateTransactionDto.transactionDate) }
          : {}),
        ...(shouldRecomputeTax
          ? {
              taxRate: nextTaxRate,
              taxAmount: this.computeTransactionTaxAmount(
                nextAmount,
                nextTaxRate,
              ),
            }
          : {}),
      },
    });
  }

  /**
   * İşlem sil
   */
  async remove(id: string) {
    const transaction = await this.prisma.transaction.findUnique({
      where: { id },
    });
    if (!transaction) throw new NotFoundException('İşlem bulunamadı');

    return this.prisma.transaction.delete({ where: { id } });
  }

  /**
   * Özet rapor
   */
  async getSummary(query: ReportQueryDto) {
    const dateFilter = toBusinessDayRange(
      query.startDate,
      query.endDate,
      this.businessTimezone,
    );

    // Gelir/Gider toplamları (satışlar = CHARGE COMPLETED - REFUND COMPLETED)
    const [income, expense, chargePayments, refundPayments] = await Promise.all(
      [
        this.prisma.transaction.aggregate({
          where: {
            type: TransactionType.INCOME,
            orderId: null,
            transactionDate: dateFilter,
          },
          _sum: { amount: true },
          _count: true,
        }),
        this.prisma.transaction.aggregate({
          where: { type: TransactionType.EXPENSE, transactionDate: dateFilter },
          _sum: { amount: true },
          _count: true,
        }),
        this.prisma.payment.aggregate({
          where: {
            createdAt: dateFilter,
            ...REVENUE_CHARGE_PAYMENT_WHERE,
          },
          _sum: { amount: true },
          _count: true,
        }),
        this.prisma.payment.aggregate({
          where: {
            createdAt: dateFilter,
            ...REVENUE_REFUND_PAYMENT_WHERE,
          },
          _sum: { amount: true },
        }),
      ],
    );

    const netSales = Number(
      (
        Number(chargePayments._sum.amount || 0) -
        Number(refundPayments._sum.amount || 0)
      ).toFixed(2),
    );
    const totalIncome = Number(
      (Number(income._sum.amount || 0) + netSales).toFixed(2),
    );
    const totalExpense = Number(expense._sum.amount || 0);

    return {
      period: {
        start: query.startDate,
        end: query.endDate,
      },
      income: {
        transactions: Number(income._sum.amount || 0),
        sales: netSales,
        total: totalIncome,
        count: income._count + chargePayments._count,
      },
      expense: {
        total: totalExpense,
        count: expense._count,
      },
      netProfit: Number((totalIncome - totalExpense).toFixed(2)),
    };
  }

  /**
   * Nakit ve Banka Bakiyeleri
   * Gerçek işlem kayıtlarından (Payment ve Transaction) nakit ve banka bakiyelerini dinamik hesaplar.
   */
  async getCashBankBalances() {
    // Nakit (CASH) giriş/çıkış hesaplamaları
    const [
      cashTransactionsIncome,
      cashTransactionsExpense,
      cashChargePayments,
      cashRefundPayments,
    ] = await Promise.all([
      this.prisma.transaction.aggregate({
        where: {
          type: TransactionType.INCOME,
          orderId: null,
          paymentMethod: 'CASH',
        },
        _sum: { amount: true },
      }),
      this.prisma.transaction.aggregate({
        where: { type: TransactionType.EXPENSE, paymentMethod: 'CASH' },
        _sum: { amount: true },
      }),
      this.prisma.payment.aggregate({
        where: {
          status: PaymentStatus.COMPLETED,
          kind: PaymentKind.CHARGE,
          method: 'CASH',
        },
        _sum: { amount: true },
      }),
      this.prisma.payment.aggregate({
        where: {
          status: PaymentStatus.COMPLETED,
          kind: PaymentKind.REFUND,
          method: 'CASH',
        },
        _sum: { amount: true },
      }),
    ]);

    // Banka (Kredi Kartı, Havale vb.) giriş/çıkış hesaplamaları
    const bankMethods = ['CREDIT_CARD', 'DEBIT_CARD', 'BANK_TRANSFER'];

    const [
      bankTransactionsIncome,
      bankTransactionsExpense,
      bankChargePayments,
      bankRefundPayments,
    ] = await Promise.all([
      this.prisma.transaction.aggregate({
        where: {
          type: TransactionType.INCOME,
          orderId: null,
          paymentMethod: { in: bankMethods as any },
        },
        _sum: { amount: true },
      }),
      this.prisma.transaction.aggregate({
        where: {
          type: TransactionType.EXPENSE,
          paymentMethod: { in: bankMethods as any },
        },
        _sum: { amount: true },
      }),
      this.prisma.payment.aggregate({
        where: {
          status: PaymentStatus.COMPLETED,
          kind: PaymentKind.CHARGE,
          method: { in: bankMethods as any },
        },
        _sum: { amount: true },
      }),
      this.prisma.payment.aggregate({
        where: {
          status: PaymentStatus.COMPLETED,
          kind: PaymentKind.REFUND,
          method: { in: bankMethods as any },
        },
        _sum: { amount: true },
      }),
    ]);

    const totalCashIncome =
      Number(cashTransactionsIncome._sum.amount || 0) +
      Number(cashChargePayments._sum.amount || 0);
    const totalCashExpense =
      Number(cashTransactionsExpense._sum.amount || 0) +
      Number(cashRefundPayments._sum.amount || 0);
    const cashBalance = Number((totalCashIncome - totalCashExpense).toFixed(2));

    const totalBankIncome =
      Number(bankTransactionsIncome._sum.amount || 0) +
      Number(bankChargePayments._sum.amount || 0);
    const totalBankExpense =
      Number(bankTransactionsExpense._sum.amount || 0) +
      Number(bankRefundPayments._sum.amount || 0);
    const bankBalance = Number((totalBankIncome - totalBankExpense).toFixed(2));

    return {
      cashBalance,
      bankBalance,
      totalBalance: Number((cashBalance + bankBalance).toFixed(2)),
    };
  }

  /**
   * Satış raporu
   */
  async getSalesReport(query: ReportQueryDto) {
    const dateFilter = toBusinessDayRange(
      query.startDate,
      query.endDate,
      this.businessTimezone,
    );

    // Siparişler
    const orders = await this.prisma.order.findMany({
      where: {
        createdAt: dateFilter,
        status: { not: OrderStatus.CANCELLED },
      },
      select: {
        createdAt: true,
        totalAmount: true,
        status: true,
        paymentStatus: true,
      },
    });

    // Tarihe göre grupla
    const salesByDate = new Map<string, { count: number; amount: number }>();

    for (const order of orders) {
      const dateKey = this.getDateKey(order.createdAt, query.groupBy || 'day');
      const existing = salesByDate.get(dateKey) || { count: 0, amount: 0 };
      salesByDate.set(dateKey, {
        count: existing.count + 1,
        amount: existing.amount + Number(order.totalAmount),
      });
    }

    // Durum dağılımı
    const statusDistribution = await this.prisma.order.groupBy({
      by: ['status'],
      where: { createdAt: dateFilter },
      _count: true,
      _sum: { totalAmount: true },
    });

    return {
      period: { start: query.startDate, end: query.endDate },
      totalOrders: orders.length,
      totalAmount: orders.reduce((sum, o) => sum + Number(o.totalAmount), 0),
      averageOrderValue:
        orders.length > 0
          ? orders.reduce((sum, o) => sum + Number(o.totalAmount), 0) /
            orders.length
          : 0,
      salesByDate: Array.from(salesByDate.entries()).map(([date, data]) => ({
        date,
        ...data,
      })),
      statusDistribution: statusDistribution.map((s) => ({
        status: s.status,
        count: s._count,
        amount: s._sum.totalAmount || 0,
      })),
    };
  }

  /**
   * Ürün raporu
   */
  async getProductsReport(query: ReportQueryDto) {
    const dateFilter = toBusinessDayRange(
      query.startDate,
      query.endDate,
      this.businessTimezone,
    );

    // En çok satanlar
    const topProducts = await this.prisma.orderItem.groupBy({
      by: ['variantId'],
      where: {
        order: {
          createdAt: dateFilter,
          status: { not: OrderStatus.CANCELLED },
        },
      },
      _sum: { quantity: true, total: true },
      orderBy: { _sum: { quantity: 'desc' } },
      take: 20,
    });

    // Ürün detaylarını getir
    const products = await Promise.all(
      topProducts.map(async (item) => {
        const variant = await this.prisma.variant.findUnique({
          where: { id: item.variantId },
          include: {
            product: { select: { id: true, name: true, sku: true } },
          },
        });

        return {
          product: variant?.product,
          variant: variant
            ? { size: variant.size, color: variant.color }
            : null,
          quantity: item._sum.quantity || 0,
          revenue: item._sum.total || 0,
        };
      }),
    );

    // Kategori bazlı satış
    const categoryStats = await this.prisma.orderItem.findMany({
      where: {
        order: {
          createdAt: dateFilter,
          status: { not: OrderStatus.CANCELLED },
        },
      },
      include: {
        variant: {
          include: {
            product: {
              include: { category: { select: { id: true, name: true } } },
            },
          },
        },
      },
    });

    const categoryMap = new Map<
      string,
      { name: string; count: number; amount: number }
    >();
    for (const item of categoryStats) {
      const cat = item.variant?.product?.category;
      if (cat) {
        const existing = categoryMap.get(cat.id) || {
          name: cat.name,
          count: 0,
          amount: 0,
        };
        categoryMap.set(cat.id, {
          name: cat.name,
          count: existing.count + item.quantity,
          amount: existing.amount + Number(item.total),
        });
      }
    }

    return {
      period: { start: query.startDate, end: query.endDate },
      topProducts: products.filter((p) => p.product),
      categoryStats: Array.from(categoryMap.values()),
    };
  }

  /**
   * Z Raporu (günlük kasa kapanış)
   */
  async getZReport(date: string) {
    const dateFilter = toBusinessDayRange(date, date, this.businessTimezone);

    const [orders, paymentGroups, transactions] = await Promise.all([
      // Siparişler
      this.prisma.order.findMany({
        where: {
          createdAt: dateFilter,
        },
        select: {
          id: true,
          orderNumber: true,
          totalAmount: true,
          status: true,
          paymentStatus: true,
        },
      }),
      // Ödemeler (yöntem ve CHARGE/REFUND türü bazında, STORE_CREDIT hariç)
      this.prisma.payment.groupBy({
        by: ['method', 'kind'],
        where: {
          createdAt: dateFilter,
          ...REVENUE_PAYMENT_WHERE,
        },
        _sum: { amount: true },
        _count: true,
      }),
      // Manuel işlemler
      this.prisma.transaction.findMany({
        where: {
          transactionDate: dateFilter,
        },
        select: {
          type: true,
          amount: true,
          description: true,
          orderId: true,
        },
      }),
    ]);

    const completedOrders = orders.filter(
      (o) => o.status !== OrderStatus.CANCELLED,
    );
    const cancelledOrders = orders.filter(
      (o) => o.status === OrderStatus.CANCELLED,
    );

    let grossSales = 0;
    let totalReturns = 0;
    const byMethod = new Map<
      string,
      { method: string; count: number; amount: number }
    >();

    for (const p of paymentGroups) {
      if (!isRevenuePaymentMethod(p.method)) {
        continue;
      }
      const amount = Number(p._sum.amount ?? 0);
      const entry = byMethod.get(p.method) ?? {
        method: p.method,
        count: 0,
        amount: 0,
      };
      if (p.kind === PaymentKind.REFUND) {
        totalReturns += amount;
        entry.amount = Number((entry.amount - amount).toFixed(2));
      } else {
        grossSales += amount;
        entry.count += p._count;
        entry.amount = Number((entry.amount + amount).toFixed(2));
      }
      byMethod.set(p.method, entry);
    }

    const netPaymentSales = Number((grossSales - totalReturns).toFixed(2));

    const manualIncome = transactions
      .filter((t) => t.type === TransactionType.INCOME && !t.orderId)
      .reduce((sum, t) => sum + Number(t.amount), 0);
    const manualExpense = transactions
      .filter((t) => t.type === TransactionType.EXPENSE)
      .reduce((sum, t) => sum + Number(t.amount), 0);

    return {
      date,
      orders: {
        total: orders.length,
        completed: completedOrders.length,
        cancelled: cancelledOrders.length,
      },
      sales: {
        gross: Number(grossSales.toFixed(2)),
        returns: Number(totalReturns.toFixed(2)),
        net: netPaymentSales,
      },
      paymentMethods: Array.from(byMethod.values()),
      manualTransactions: {
        income: Number(manualIncome.toFixed(2)),
        expense: Number(manualExpense.toFixed(2)),
      },
      grandTotal: Number(
        (netPaymentSales + manualIncome - manualExpense).toFixed(2),
      ),
    };
  }

  /**
   * Finansal Rapor (Gelir/Gider/Kar)
   */
  async getFinancialReport(query: ReportQueryDto) {
    const { startDate, endDate } = query;
    const where: any = {};

    if (startDate || endDate) {
      where.transactionDate = toBusinessDayRange(
        startDate,
        endDate,
        this.businessTimezone,
      );
    }

    // Calculate totals using aggregation
    const aggregations = await this.prisma.transaction.groupBy({
      by: ['type'],
      where,
      _sum: {
        amount: true,
      },
    });

    let totalIncome = 0;
    let totalExpense = 0;

    aggregations.forEach((agg) => {
      if (agg.type === TransactionType.INCOME) {
        totalIncome = Number(agg._sum.amount || 0);
      } else if (agg.type === TransactionType.EXPENSE) {
        totalExpense = Number(agg._sum.amount || 0);
      }
    });

    return {
      period: {
        startDate: startDate || 'All Time',
        endDate: endDate || 'All Time',
      },
      totalIncome,
      totalExpense,
      netProfit: totalIncome - totalExpense,
      currency: 'TRY',
    };
  }

  private getDateKey(date: Date, groupBy: string): string {
    const d = new Date(date);
    switch (groupBy) {
      case 'week':
        const weekStart = new Date(d);
        weekStart.setDate(d.getDate() - d.getDay());
        return weekStart.toISOString().split('T')[0];
      case 'month':
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      default:
        return d.toISOString().split('T')[0];
    }
  }
}
