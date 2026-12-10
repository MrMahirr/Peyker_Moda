import { getBusinessTimezone } from '../../common/utils';
import { ConfigService } from '@nestjs/config';
import { Injectable, Logger, Optional } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { DashboardQueryDto } from './dto';
import { OrderStatus, PaymentKind } from '@prisma/client';
import {
  REVENUE_CHARGE_PAYMENT_WHERE,
  REVENUE_PAYMENT_WHERE,
  REVENUE_REFUND_PAYMENT_WHERE,
  addBusinessCalendarDays,
  endOfBusinessDay,
  formatBusinessDateKey,
  isRevenuePayment,
  isRevenuePaymentMethod,
  listBusinessDates,
  startOfBusinessDay,
  startOfBusinessWeek,
} from '../../common/utils';
import { NOT_DELETED } from '../products/products.constants';

@Injectable()
export class DashboardService {
  private readonly logger = new Logger(DashboardService.name);

  constructor(
    private prisma: PrismaService,
    @Optional() private configService?: ConfigService,
  ) {}

  private get businessTimezone(): string {
    return getBusinessTimezone(this.configService);
  }

  /**
   * Genel özet istatistikleri ve trendler
   */
  async getSummary(query: DashboardQueryDto) {
    const now = new Date();
    const dateFilter = this.getDateFilter(query);
    const startOfToday = this.getStartOfDay(now);
    const startOfYesterday = addBusinessCalendarDays(
      now,
      -1,
      this.businessTimezone,
    );

    const startOfThisWeek = startOfBusinessWeek(now, this.businessTimezone);
    const startOfLastWeek = addBusinessCalendarDays(
      startOfThisWeek,
      -7,
      this.businessTimezone,
    );

    const [
      totalOrders,
      totalChargeRevenue,
      totalRefundRevenue,
      totalCustomers,
      filteredCustomers,
      totalProducts,
      pendingOrders,
      todayCharges,
      todayRefunds,
      todayOrderCount,
      yesterdayCharges,
      yesterdayRefunds,
      yesterdayOrderCount,
      thisWeekCustomers,
      lastWeekCustomers,
    ] = await Promise.all([
      // Toplam sipariş
      this.prisma.order.count({
        where: {
          createdAt: dateFilter,
          status: { not: OrderStatus.CANCELLED },
        },
      }),
      // Toplam tahsilat (CHARGE COMPLETED, STORE_CREDIT hariç)
      this.prisma.payment.aggregate({
        where: {
          createdAt: dateFilter,
          ...REVENUE_CHARGE_PAYMENT_WHERE,
        },
        _sum: { amount: true },
      }),
      // Toplam iade (REFUND COMPLETED, STORE_CREDIT hariç)
      this.prisma.payment.aggregate({
        where: {
          createdAt: dateFilter,
          ...REVENUE_REFUND_PAYMENT_WHERE,
        },
        _sum: { amount: true },
      }),
      // Toplam müşteri (Tüm zamanlar)
      this.prisma.customer.count({
        where: { isActive: true },
      }),
      // Seçili tarih aralığında yeni müşteri
      this.prisma.customer.count({
        where: { createdAt: dateFilter },
      }),
      // Toplam ürün
      this.prisma.product.count({
        where: { isActive: true, ...NOT_DELETED },
      }),
      // Bekleyen siparişler
      this.prisma.order.count({
        where: { status: OrderStatus.PENDING },
      }),
      // Bugünün satış tahsilatları
      this.prisma.payment.aggregate({
        where: {
          createdAt: { gte: startOfToday },
          ...REVENUE_CHARGE_PAYMENT_WHERE,
        },
        _sum: { amount: true },
      }),
      // Bugünün iadeleri
      this.prisma.payment.aggregate({
        where: {
          createdAt: { gte: startOfToday },
          ...REVENUE_REFUND_PAYMENT_WHERE,
        },
        _sum: { amount: true },
      }),
      // Bugün satış tahsilatı yapılan benzersiz sipariş sayısı
      this.prisma.order.count({
        where: {
          payments: {
            some: {
              createdAt: { gte: startOfToday },
              ...REVENUE_CHARGE_PAYMENT_WHERE,
            },
          },
        },
      }),
      // Dünün satış tahsilatları
      this.prisma.payment.aggregate({
        where: {
          createdAt: { gte: startOfYesterday, lt: startOfToday },
          ...REVENUE_CHARGE_PAYMENT_WHERE,
        },
        _sum: { amount: true },
      }),
      // Dünün iadeleri
      this.prisma.payment.aggregate({
        where: {
          createdAt: { gte: startOfYesterday, lt: startOfToday },
          ...REVENUE_REFUND_PAYMENT_WHERE,
        },
        _sum: { amount: true },
      }),
      // Dün satış tahsilatı yapılan benzersiz sipariş sayısı
      this.prisma.order.count({
        where: {
          payments: {
            some: {
              createdAt: { gte: startOfYesterday, lt: startOfToday },
              ...REVENUE_CHARGE_PAYMENT_WHERE,
            },
          },
        },
      }),
      // Bu hafta yeni müşteri
      this.prisma.customer.count({
        where: { createdAt: { gte: startOfThisWeek } },
      }),
      // Geçen hafta yeni müşteri
      this.prisma.customer.count({
        where: { createdAt: { gte: startOfLastWeek, lt: startOfThisWeek } },
      }),
    ]);

    const calcTrend = (current: number, prev: number) => {
      if (prev === 0) return current > 0 ? 100 : 0;
      return Number((((current - prev) / prev) * 100).toFixed(1));
    };

    const totalRevenue = Number(
      (
        Number(totalChargeRevenue._sum.amount || 0) -
        Number(totalRefundRevenue._sum.amount || 0)
      ).toFixed(2),
    );
    const todayAmount = Number(
      (
        Number(todayCharges._sum.amount || 0) -
        Number(todayRefunds._sum.amount || 0)
      ).toFixed(2),
    );
    const yesterdayAmount = Number(
      (
        Number(yesterdayCharges._sum.amount || 0) -
        Number(yesterdayRefunds._sum.amount || 0)
      ).toFixed(2),
    );

    return {
      totalOrders,
      totalRevenue,
      totalCustomers,
      filteredCustomers,
      totalProducts,
      pendingOrders,
      newCustomersThisWeek: thisWeekCustomers,
      trends: {
        salesAmount: calcTrend(todayAmount, yesterdayAmount),
        salesCount: calcTrend(todayOrderCount, yesterdayOrderCount),
        newCustomers: calcTrend(thisWeekCustomers, lastWeekCustomers),
      },
      todaySales: {
        count: todayOrderCount,
        amount: todayAmount,
      },
    };
  }

  /**
   * Satış grafiği verisi
   */
  async getSalesChart(query: DashboardQueryDto) {
    const dateFilter = this.getDateFilter(query);
    const groupBy = query.groupBy || 'day';

    // Satış verisi: CHARGE COMPLETED - REFUND COMPLETED (STORE_CREDIT hariç, ödeme tarihine göre)
    const payments = await this.prisma.payment.findMany({
      where: {
        createdAt: dateFilter,
        ...REVENUE_PAYMENT_WHERE,
      },
      select: {
        createdAt: true,
        amount: true,
        kind: true,
        method: true,
      },
      orderBy: { createdAt: 'asc' },
    });

    // Gider verisi
    const expenses = await this.prisma.transaction.findMany({
      where: {
        transactionDate: dateFilter,
        type: 'EXPENSE',
      },
      select: {
        transactionDate: true,
        amount: true,
      },
    });

    // Tarihe göre grupla
    const salesByDate = new Map<
      string,
      { count: number; amount: number; expense: number }
    >();

    // Eksik günleri 0 ile doldur (sadece day gruplaması için)
    if (groupBy === 'day') {
      const start = dateFilter.gte
        ? new Date(dateFilter.gte)
        : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const end = dateFilter.lte ? new Date(dateFilter.lte) : new Date();
      for (const key of listBusinessDates(start, end, this.businessTimezone)) {
        salesByDate.set(key, { count: 0, amount: 0, expense: 0 });
      }
    }

    for (const payment of payments) {
      if (!isRevenuePayment(payment)) {
        continue;
      }
      const dateKey = formatBusinessDateKey(
        payment.createdAt,
        groupBy,
        this.businessTimezone,
      );
      const existing = salesByDate.get(dateKey) || {
        count: 0,
        amount: 0,
        expense: 0,
      };
      const value = Number(payment.amount);
      if (payment.kind === PaymentKind.REFUND) {
        salesByDate.set(dateKey, {
          count: existing.count,
          amount: existing.amount - value,
          expense: existing.expense,
        });
      } else {
        salesByDate.set(dateKey, {
          count: existing.count + 1,
          amount: existing.amount + value,
          expense: existing.expense,
        });
      }
    }

    for (const exp of expenses) {
      const dateKey = formatBusinessDateKey(
        exp.transactionDate,
        groupBy,
        this.businessTimezone,
      );
      const existing = salesByDate.get(dateKey) || {
        count: 0,
        amount: 0,
        expense: 0,
      };
      salesByDate.set(dateKey, {
        count: existing.count,
        amount: existing.amount,
        expense: existing.expense + Number(exp.amount),
      });
    }

    return Array.from(salesByDate.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, data]) => ({
        date,
        count: data.count,
        amount: data.amount,
        expense: data.expense,
      }));
  }

  /**
   * En çok satan ürünler
   */
  async getTopProducts(query: DashboardQueryDto, limit = 10) {
    const dateFilter = this.getDateFilter(query);
    const topProducts = await this.prisma.orderItem.groupBy({
      by: ['variantId'],
      where: {
        order: {
          createdAt: dateFilter,
          status: { not: OrderStatus.CANCELLED },
        },
        variant: {
          product: NOT_DELETED,
        },
      },
      _sum: { quantity: true, total: true },
      orderBy: { _sum: { quantity: 'desc' } },
      take: limit ? Number(limit) : 10,
    });

    // Ürün detaylarını getir
    const products = await Promise.all(
      topProducts.map(async (item) => {
        const variant = await this.prisma.variant.findFirst({
          where: { id: item.variantId, product: NOT_DELETED },
          include: {
            product: {
              select: { id: true, name: true, sku: true },
            },
          },
        });

        return {
          product: variant?.product,
          variant: variant
            ? { id: variant.id, size: variant.size, color: variant.color }
            : null,
          totalQuantity: item._sum.quantity || 0,
          totalRevenue: item._sum.total || 0,
        };
      }),
    );

    return products.filter((p) => p.product);
  }

  /**
   * Kritik stok uyarısı
   */
  async getLowStockProducts(threshold = 10, limit = 20) {
    const lowStock = await this.prisma.variant.findMany({
      where: {
        stock: { lte: threshold },
        product: { isActive: true, ...NOT_DELETED },
      },
      include: {
        product: {
          select: { id: true, name: true, sku: true },
        },
      },
      orderBy: { stock: 'asc' },
      take: limit,
    });

    return lowStock.map((v) => ({
      product: v.product,
      variant: { id: v.id, size: v.size, color: v.color, sku: v.sku },
      stock: v.stock,
      critical: v.stock <= 5,
    }));
  }

  /**
   * Son siparişler
   */
  async getRecentOrders(query: DashboardQueryDto, limit = 10) {
    const dateFilter = this.getDateFilter(query);
    const orders = await this.prisma.order.findMany({
      where: {
        createdAt: dateFilter,
      },
      take: limit ? Number(limit) : 10,
      orderBy: { createdAt: 'desc' },
      include: {
        customer: {
          select: { firstName: true, lastName: true },
        },
        user: {
          select: { firstName: true, lastName: true },
        },
        _count: {
          select: { items: true },
        },
      },
    });

    return orders.map((order) => ({
      id: order.id,
      orderNumber: order.orderNumber,
      customer: order.customer
        ? `${order.customer.firstName} ${order.customer.lastName}`
        : 'Misafir',
      staff: order.user
        ? `${order.user.firstName} ${order.user.lastName}`
        : 'Sistem',
      status: order.status,
      paymentStatus: order.paymentStatus,
      totalAmount: order.totalAmount,
      itemCount: order._count.items,
      createdAt: order.createdAt,
    }));
  }

  /**
   * Sipariş durumu dağılımı
   */
  async getOrderStatusDistribution() {
    const distribution = await this.prisma.order.groupBy({
      by: ['status'],
      _count: true,
    });

    return distribution.map((d) => ({
      status: d.status,
      count: d._count,
    }));
  }

  /**
   * Ödeme yöntemi dağılımı
   */
  async getPaymentMethodDistribution(query: DashboardQueryDto) {
    const dateFilter = this.getDateFilter(query);

    const distribution = await this.prisma.payment.groupBy({
      by: ['method', 'kind'],
      where: {
        createdAt: dateFilter,
        ...REVENUE_PAYMENT_WHERE,
      },
      _sum: { amount: true },
      _count: true,
    });

    const byMethod = new Map<
      string,
      { method: string; count: number; amount: number }
    >();
    for (const row of distribution) {
      if (!isRevenuePaymentMethod(row.method)) {
        continue;
      }
      const existing = byMethod.get(row.method) ?? {
        method: row.method,
        count: 0,
        amount: 0,
      };
      const value = Number(row._sum.amount ?? 0);
      if (row.kind === PaymentKind.REFUND) {
        existing.amount = Number((existing.amount - value).toFixed(2));
      } else {
        existing.count += row._count;
        existing.amount = Number((existing.amount + value).toFixed(2));
      }
      byMethod.set(row.method, existing);
    }

    return Array.from(byMethod.values());
  }

  /**
   * En iyi müşteriler
   */
  async getTopCustomers(limit = 10) {
    const customers = await this.prisma.customer.findMany({
      where: { isActive: true },
      include: {
        _count: { select: { orders: true } },
        orders: {
          where: { status: { not: OrderStatus.CANCELLED } },
          select: { totalAmount: true },
        },
      },
      take: limit * 2, // Daha fazla al, sonra sırala
    });

    // Toplam harcamaya göre sırala
    const customersWithSpending = customers
      .map((c) => ({
        id: c.id,
        name: `${c.firstName} ${c.lastName}`,
        phone: c.phone,
        email: c.email,
        totalOrders: c._count.orders,
        totalSpent: c.orders.reduce((sum, o) => sum + Number(o.totalAmount), 0),
      }))
      .sort((a, b) => b.totalSpent - a.totalSpent)
      .slice(0, limit);

    return customersWithSpending;
  }

  /**
   * Tüm projede arama (Global Search)
   */
  async globalSearch(q: string) {
    const [products, orders, customers] = await Promise.all([
      // Ürünler
      this.prisma.product.findMany({
        where: {
          ...NOT_DELETED,
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { sku: { contains: q, mode: 'insensitive' } },
          ],
        },
        take: 5,
        select: { id: true, name: true, sku: true, basePrice: true },
      }),
      // Siparişler
      this.prisma.order.findMany({
        where: {
          orderNumber: { contains: q, mode: 'insensitive' },
        },
        take: 5,
        select: {
          id: true,
          orderNumber: true,
          totalAmount: true,
          status: true,
          createdAt: true,
          customer: { select: { firstName: true, lastName: true } },
        },
      }),
      // Müşteriler
      this.prisma.customer.findMany({
        where: {
          OR: [
            { firstName: { contains: q, mode: 'insensitive' } },
            { lastName: { contains: q, mode: 'insensitive' } },
            { phone: { contains: q, mode: 'insensitive' } },
            { email: { contains: q, mode: 'insensitive' } },
          ],
        },
        take: 5,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          phone: true,
          email: true,
        },
      }),
    ]);

    return { products, orders, customers };
  }

  // Yardımcı fonksiyonlar
  private getDateFilter(query: DashboardQueryDto) {
    const filter: { gte?: Date; lte?: Date } = {};

    if (query.startDate) {
      filter.gte = startOfBusinessDay(query.startDate, this.businessTimezone);
    } else {
      // Varsayılan: son 30 gün
      filter.gte = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    }

    if (query.endDate) {
      filter.lte = endOfBusinessDay(query.endDate, this.businessTimezone);
    }

    return filter;
  }

  private getStartOfDay(referenceDate: Date = new Date()): Date {
    return addBusinessCalendarDays(referenceDate, 0, this.businessTimezone);
  }
}
