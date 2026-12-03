import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { ReportPeriod } from './dto/reports.dto';
import {
  DEFAULT_BUSINESS_TIMEZONE,
  daysInCalendarMonth,
  endOfBusinessDay,
  formatBusinessDate,
  getBusinessDateParts,
  startOfBusinessDay,
  startOfBusinessMonth,
  startOfBusinessYear,
} from '../../common/utils';

@Injectable()
export class ReportsService {
  constructor(
    private prisma: PrismaService,
    private configService: ConfigService,
  ) {}

  private get businessTimezone(): string {
    return this.configService.get<string>(
      'app.businessTimezone',
      DEFAULT_BUSINESS_TIMEZONE,
    );
  }

  private getDateRange(
    period?: ReportPeriod,
    referenceDate: Date = new Date(),
  ): {
    startDate: Date;
    endDate: Date;
  } {
    const tz = this.businessTimezone;
    const endDate = new Date(referenceDate.getTime());

    switch (period) {
      case ReportPeriod.LAST_MONTH: {
        const { year, month } = getBusinessDateParts(referenceDate, tz);
        const prevYear = month === 1 ? year - 1 : year;
        const prevMonth = month === 1 ? 12 : month - 1;
        const monthPrefix = `${String(prevYear).padStart(4, '0')}-${String(prevMonth).padStart(2, '0')}`;
        const lastDay = daysInCalendarMonth(prevYear, prevMonth);
        return {
          startDate: startOfBusinessDay(`${monthPrefix}-01`, tz),
          endDate: endOfBusinessDay(
            `${monthPrefix}-${String(lastDay).padStart(2, '0')}`,
            tz,
          ),
        };
      }
      case ReportPeriod.LAST_3_MONTHS: {
        const { year, month, day } = getBusinessDateParts(referenceDate, tz);
        const totalMonths = year * 12 + (month - 1) - 3;
        const targetYear = Math.floor(totalMonths / 12);
        const targetMonth = (totalMonths % 12) + 1;
        const targetDay = Math.min(
          day,
          daysInCalendarMonth(targetYear, targetMonth),
        );
        const targetDateStr = `${String(targetYear).padStart(4, '0')}-${String(targetMonth).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
        return {
          startDate: startOfBusinessDay(targetDateStr, tz),
          endDate,
        };
      }
      case ReportPeriod.THIS_YEAR:
        return {
          startDate: startOfBusinessYear(referenceDate, tz),
          endDate,
        };
      case ReportPeriod.THIS_MONTH:
      default:
        return {
          startDate: startOfBusinessMonth(referenceDate, tz),
          endDate,
        };
    }
  }

  async getSalesStats(period?: ReportPeriod) {
    const { startDate, endDate } = this.getDateRange(period);

    const orders = await this.prisma.order.findMany({
      where: {
        createdAt: {
          gte: startDate,
          lte: endDate,
        },
        status: {
          not: 'CANCELLED',
        },
      },
      include: {
        items: {
          include: {
            variant: {
              include: {
                product: true,
              },
            },
          },
        },
        returns: true,
      },
    });

    let totalRevenue = 0;
    let totalCost = 0;
    let returnCount = 0;

    // Group by date (YYYY-MM-DD)
    const dailyStats: Record<string, { revenue: number; cost: number }> = {};

    for (const order of orders) {
      const dateStr = formatBusinessDate(
        order.createdAt,
        this.businessTimezone,
      );
      if (!dailyStats[dateStr]) dailyStats[dateStr] = { revenue: 0, cost: 0 };
      // Sadece ödemesi tamamlanmış olanları ciroya katabiliriz, ama basitlik adına
      // CANCELLED olmayan her şey ciro olarak sayılabilir. (TotalAmount kullanarak)
      if (
        order.paymentStatus === 'COMPLETED' ||
        order.paymentStatus === 'PARTIAL'
      ) {
        const revenue = Number(order.totalAmount);
        totalRevenue += revenue;
        dailyStats[dateStr].revenue += revenue;

        let orderCost = 0;
        for (const item of order.items) {
          const cost = Number(item.variant?.product?.cost || 0);
          orderCost += cost * item.quantity;
        }
        totalCost += orderCost;
        dailyStats[dateStr].cost += orderCost;
      }

      if (order.returns && order.returns.length > 0) {
        returnCount++;
      }
    }

    const netProfit = totalRevenue - totalCost;
    const salesCount = orders.length;
    const returnRate = salesCount > 0 ? (returnCount / salesCount) * 100 : 0;

    const chartData = Object.keys(dailyStats)
      .sort()
      .map((date) => ({
        date,
        revenue: dailyStats[date].revenue,
        profit: dailyStats[date].revenue - dailyStats[date].cost,
      }));

    return {
      totalRevenue,
      netProfit,
      salesCount,
      returnRate,
      period: { startDate, endDate },
      chartData,
    };
  }

  async getProductPerformance(period?: ReportPeriod) {
    const { startDate, endDate } = this.getDateRange(period);

    const orderItems = await this.prisma.orderItem.findMany({
      where: {
        order: {
          createdAt: {
            gte: startDate,
            lte: endDate,
          },
          status: {
            not: 'CANCELLED',
          },
          paymentStatus: {
            in: ['COMPLETED', 'PARTIAL'],
          },
        },
      },
      include: {
        variant: {
          include: {
            product: {
              include: {
                category: true,
              },
            },
          },
        },
      },
    });

    const productSales: Record<
      string,
      { id: string; name: string; quantity: number; revenue: number }
    > = {};
    const categorySales: Record<
      string,
      { id: string; name: string; quantity: number; revenue: number }
    > = {};

    for (const item of orderItems) {
      const product = item.variant?.product;
      if (!product) continue;

      // Aggregate Product
      if (!productSales[product.id]) {
        productSales[product.id] = {
          id: product.id,
          name: product.name,
          quantity: 0,
          revenue: 0,
        };
      }
      productSales[product.id].quantity += item.quantity;
      productSales[product.id].revenue += Number(item.total);

      // Aggregate Category
      const category = product.category;
      if (category) {
        if (!categorySales[category.id]) {
          categorySales[category.id] = {
            id: category.id,
            name: category.name,
            quantity: 0,
            revenue: 0,
          };
        }
        categorySales[category.id].quantity += item.quantity;
        categorySales[category.id].revenue += Number(item.total);
      }
    }

    const topProducts = Object.values(productSales)
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5);

    const topCategories = Object.values(categorySales)
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5);

    return {
      topProducts,
      topCategories,
    };
  }
}
