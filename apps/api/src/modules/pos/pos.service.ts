import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  PosSaleDto,
  HoldSaleDto,
  OpenSessionDto,
  CloseSessionDto,
} from './dto';
import {
  generateOrderNumber,
  generateOrderBarcodeValue,
  resolveCatalogUnitPrice,
  assertDiscountPermission,
  calculateValidatedOrderLine,
  calculateValidatedOrderTotal,
} from '../../common/utils';
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  OrderSource,
  Prisma,
  TransactionType,
} from '@prisma/client';
import { NOT_DELETED } from '../products/products.constants';
import { settlePayments } from './utils/settle-payments';

export interface SessionCashSummary {
  totalSales: number;
  totalTransactions: number;
  cashSales: number;
  cashRefunds: number;
  expectedBalance: number;
}

interface SessionSummaryTarget {
  userId: string;
  openingBalance: Prisma.Decimal | number | string;
  openedAt: Date;
  closedAt: Date | null;
}

interface SessionPaymentGroup {
  method: PaymentMethod;
  _sum: { amount: Prisma.Decimal | number | null };
  _count: number;
}

@Injectable()
export class PosService {
  private readonly logger = new Logger(PosService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * POS ürünlerini getirir
   */
  async getProducts(search?: string, categoryId?: string) {
    const where: any = {
      isActive: true,
      product: {
        ...NOT_DELETED,
        ...(categoryId ? { categoryId } : {}),
      },
    };

    if (search) {
      where.OR = [
        { sku: { contains: search, mode: 'insensitive' } },
        { barcode: { contains: search, mode: 'insensitive' } },
        { product: { name: { contains: search, mode: 'insensitive' } } },
        { product: { sku: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const variants = await this.prisma.variant.findMany({
      where,
      include: {
        product: { include: { category: true } },
      },
      take: 50,
      orderBy: { createdAt: 'desc' },
    });

    return variants.map((v) => {
      const hasOptions = v.size || v.color;
      const optionsStr = hasOptions
        ? ` (${[v.size, v.color].filter(Boolean).join(' / ')})`
        : '';
      let imageUrl: string | undefined = undefined;
      if (v.product.images) {
        const imgs = v.product.images as any[];
        if (Array.isArray(imgs) && imgs.length > 0) {
          imageUrl =
            typeof imgs[0] === 'object' && imgs[0] !== null
              ? imgs[0].url
              : imgs[0];
        }
      }

      return {
        id: v.id,
        name: `${v.product.name}${optionsStr}`,
        sku: v.sku,
        barcode: v.barcode,
        price: resolveCatalogUnitPrice(v),
        stock: v.stock,
        image: imageUrl,
        categoryName: v.product.category?.name || 'Diğer',
      };
    });
  }

  /**
   * Barkoda göre POS ürünü getir
   */
  async getProductByBarcode(barcode: string) {
    const variant = await this.prisma.variant.findFirst({
      where: {
        OR: [{ barcode }, { product: { barcode } }],
        isActive: true,
        product: NOT_DELETED,
      },
      include: {
        product: { include: { category: true } },
      },
    });

    if (!variant) {
      throw new NotFoundException('Ürün bulunamadı veya pasif');
    }

    const hasOptions = variant.size || variant.color;
    const optionsStr = hasOptions
      ? ` (${[variant.size, variant.color].filter(Boolean).join(' / ')})`
      : '';

    let imageUrl: string | undefined = undefined;
    if (variant.product.images) {
      const imgs = variant.product.images as any[];
      if (Array.isArray(imgs) && imgs.length > 0) {
        imageUrl =
          typeof imgs[0] === 'object' && imgs[0] !== null
            ? imgs[0].url
            : imgs[0];
      }
    }

    return {
      id: variant.id,
      name: `${variant.product.name}${optionsStr}`,
      sku: variant.sku,
      barcode: variant.barcode,
      price: resolveCatalogUnitPrice(variant),
      stock: variant.stock,
      image: imageUrl,
      categoryName: variant.product.category?.name || 'Diğer',
    };
  }

  /**
   * POS Satış işlemi
   */
  async processSale(saleDto: PosSaleDto, userId: string, userRole?: string) {
    if (!saleDto.items || saleDto.items.length === 0) {
      throw new BadRequestException('En az bir ürün kalemi gereklidir');
    }

    assertDiscountPermission(
      userRole,
      saleDto.items.map((item) => item.discount ?? 0),
      saleDto.discountAmount ?? 0,
    );

    const variantQuantities = this.getVariantQuantities(saleDto.items);

    const result = await this.prisma.$transaction(async (tx) => {
      // Stok kontrolü ve sunucu taraflı toplam hesaplama
      let subtotalCents = 0;
      const orderItems: Prisma.OrderItemUncheckedCreateWithoutOrderInput[] = [];

      for (const item of saleDto.items) {
        const variant = await tx.variant.findFirst({
          where: { id: item.variantId, product: NOT_DELETED },
          include: { product: true },
        });

        if (!variant) {
          throw new BadRequestException(`Ürün bulunamadı: ${item.variantId}`);
        }

        const requestedQuantity = variantQuantities.get(item.variantId) || 0;
        if (variant.stock < requestedQuantity) {
          throw new BadRequestException(
            `Yetersiz stok: ${variant.product.name} (${variant.size}/${variant.color})`,
          );
        }

        const catalogUnitPrice = resolveCatalogUnitPrice(variant);
        const line = calculateValidatedOrderLine(
          catalogUnitPrice,
          item.quantity,
          item.discount ?? 0,
        );
        subtotalCents += line.totalCents;

        orderItems.push({
          variantId: item.variantId,
          quantity: item.quantity,
          unitPrice: line.unitPrice,
          discount: line.discount,
          total: line.total,
        });
      }

      // İndirim ve toplam doğrulaması
      const { subtotal, discountAmount, totalAmount } =
        calculateValidatedOrderTotal(subtotalCents, saleDto.discountAmount ?? 0);

      // Ödeme kontrolü ve para üstü mahsuplaşması
      const { settled, change, tendered } = settlePayments(
        saleDto.payments,
        totalAmount,
      );

      // Sipariş numarası
      const orderNumber = await this.generateUniqueOrderNumber(tx);
      const barcodeValue = await this.generateUniqueBarcodeValue(tx);

      // Sipariş ve ödemeleri oluştur
      const order = await tx.order.create({
        data: {
          orderNumber,
          barcodeValue,
          customerId: saleDto.customerId,
          userId,
          subtotal,
          discountAmount,
          totalAmount,
          paidAmount: totalAmount,
          notes: saleDto.notes,
          source: OrderSource.POS,
          status: OrderStatus.COMPLETED,
          paymentStatus: PaymentStatus.COMPLETED,
          items: {
            create: orderItems,
          },
          payments: {
            create: settled.map((p) => ({
              method: p.method,
              amount: p.amount,
              status: PaymentStatus.COMPLETED,
              ...(p.notes ? { notes: p.notes } : {}),
            })),
          },
        },
        include: {
          items: { include: { variant: { include: { product: true } } } },
          payments: true,
          customer: { select: { firstName: true, lastName: true } },
        },
      });

      // Stokları düşür
      for (const [variantId, quantity] of variantQuantities.entries()) {
        const stockUpdate = await tx.variant.updateMany({
          where: {
            id: variantId,
            stock: { gte: quantity },
            product: NOT_DELETED,
          },
          data: { stock: { decrement: quantity } },
        });

        if (stockUpdate.count !== 1) {
          throw new BadRequestException(
            `Yetersiz stok veya urun bulunamadi: ${variantId}`,
          );
        }
      }

      return {
        order,
        subtotal,
        discountAmount,
        totalAmount,
        change,
        tendered,
      };
    });

    this.logger.log(
      `POS Satış: ${result.order.orderNumber} - ${result.totalAmount.toFixed(2)} TL`,
    );

    return {
      order: result.order,
      change: result.change,
      receipt: {
        orderNumber: result.order.orderNumber,
        barcodeValue: result.order.barcodeValue,
        items: result.order.items,
        subtotal: result.subtotal,
        discount: result.discountAmount,
        total: result.totalAmount,
        payments: result.order.payments,
        tendered: result.tendered,
        change: result.change,
        date: result.order.createdAt,
      },
    };
  }

  /**
   * Satışı beklet
   */
  async holdSale(holdDto: HoldSaleDto, userId: string, userRole?: string) {
    if (!holdDto.items || holdDto.items.length === 0) {
      throw new BadRequestException('En az bir ürün kalemi gereklidir');
    }

    assertDiscountPermission(
      userRole,
      holdDto.items.map((item) => item.discount ?? 0),
      0,
    );

    let subtotalCents = 0;
    const sanitizedItems: Array<{
      variantId: string;
      quantity: number;
      unitPrice: number;
      discount: number;
      total: number;
    }> = [];

    for (const item of holdDto.items) {
      const variant = await this.prisma.variant.findFirst({
        where: { id: item.variantId, product: NOT_DELETED },
        include: { product: true },
      });

      if (!variant) {
        throw new BadRequestException(`Ürün bulunamadı: ${item.variantId}`);
      }

      const catalogUnitPrice = resolveCatalogUnitPrice(variant);
      const line = calculateValidatedOrderLine(
        catalogUnitPrice,
        item.quantity,
        item.discount ?? 0,
      );
      subtotalCents += line.totalCents;

      sanitizedItems.push({
        variantId: item.variantId,
        quantity: item.quantity,
        unitPrice: line.unitPrice,
        discount: line.discount,
        total: line.total,
      });
    }

    calculateValidatedOrderTotal(subtotalCents, 0);

    const hold = await this.prisma.heldSale.create({
      data: {
        userId,
        customerId: holdDto.customerId,
        notes: holdDto.notes,
        items: sanitizedItems as unknown as Prisma.InputJsonValue,
      },
    });

    this.logger.log(`Satış bekletildi: ${hold.id}`);

    return hold;
  }

  /**
   * Bekleyen satışları getir
   */
  async getHeldSales(userId?: string) {
    const where = userId ? { userId } : {};

    const heldSales = await this.prisma.heldSale.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { firstName: true, lastName: true } },
        customer: { select: { firstName: true, lastName: true } },
      },
    });

    return heldSales;
  }

  /**
   * Bekleyen satışı getir
   */
  async getHeldSale(id: string) {
    const heldSale = await this.prisma.heldSale.findUnique({
      where: { id },
      include: {
        customer: {
          select: { id: true, firstName: true, lastName: true, phone: true },
        },
      },
    });

    if (!heldSale) {
      throw new NotFoundException('Bekleyen satış bulunamadı');
    }

    return heldSale;
  }

  /**
   * Bekleyen satışı iptal et
   */
  async cancelHeldSale(id: string) {
    await this.getHeldSale(id);

    await this.prisma.heldSale.delete({
      where: { id },
    });

    return { message: 'Bekleyen satış silindi' };
  }

  /**
   * Kasa oturumu (aktif)
   */
  async getCurrentSession(userId: string) {
    const session = await this.prisma.posSession.findFirst({
      where: { userId, closedAt: null },
      orderBy: { openedAt: 'desc' },
    });

    if (!session) {
      return null;
    }

    const summary = await this.calculateSessionCashSummary(session);

    return {
      ...session,
      totalSales: summary.totalSales,
      totalTransactions: summary.totalTransactions,
      cashSales: summary.cashSales,
      cashRefunds: summary.cashRefunds,
      expectedBalance: summary.expectedBalance,
    };
  }

  /**
   * Kasa oturumunu kapat (aktif oturum)
   */
  async closeCurrentSession(closeDto: CloseSessionDto, userId: string) {
    const session = await this.prisma.posSession.findFirst({
      where: { userId, closedAt: null },
      orderBy: { openedAt: 'desc' },
    });

    if (!session) {
      throw new NotFoundException('Açık oturum bulunamadı');
    }

    return this.closeSession(session.id, closeDto, userId);
  }

  async openSession(openDto: OpenSessionDto, userId: string) {
    // Açık oturum var mı kontrol et
    const existingSession = await this.prisma.posSession.findFirst({
      where: { userId, closedAt: null },
    });

    if (existingSession) {
      throw new BadRequestException('Zaten açık bir oturumunuz var');
    }

    const session = await this.prisma.posSession.create({
      data: {
        userId,
        openingBalance: openDto.openingBalance,
        notes: openDto.notes,
      },
    });

    this.logger.log(`Kasa oturumu açıldı: ${session.id}`);

    return {
      ...session,
      totalSales: 0,
      totalTransactions: 0,
      cashSales: 0,
      cashRefunds: 0,
      expectedBalance: this.roundCurrency(Number(session.openingBalance)),
    };
  }

  /**
   * Kasa oturumu kapat
   */
  async closeSession(id: string, closeDto: CloseSessionDto, userId: string) {
    const session = await this.prisma.posSession.findUnique({
      where: { id },
    });

    if (!session) {
      throw new NotFoundException('Oturum bulunamadı');
    }

    if (session.closedAt) {
      throw new BadRequestException('Oturum zaten kapatılmış');
    }

    if (session.userId !== userId) {
      throw new BadRequestException('Bu oturumu sadece açan kişi kapatabilir');
    }

    const closedAt = new Date();
    const summary = await this.calculateSessionCashSummary({
      userId: session.userId,
      openingBalance: session.openingBalance,
      openedAt: session.openedAt,
      closedAt,
    });
    const difference = this.roundCurrency(
      closeDto.closingBalance - summary.expectedBalance,
    );

    const closedSession = await this.prisma.posSession.update({
      where: { id },
      data: {
        closedAt,
        closingBalance: closeDto.closingBalance,
        expectedBalance: summary.expectedBalance,
        difference,
        totalSales: summary.totalSales,
        totalTransactions: summary.totalTransactions,
        notes: closeDto.notes,
      },
    });

    this.logger.log(`Kasa oturumu kapatıldı: ${session.id}`);

    return {
      ...closedSession,
      cashSales: summary.cashSales,
      cashRefunds: summary.cashRefunds,
    };
  }

  /**
   * Oturum raporu
   */
  async getSessionReport(id: string) {
    const session = await this.prisma.posSession.findUnique({
      where: { id },
      include: {
        user: { select: { firstName: true, lastName: true } },
      },
    });

    if (!session) {
      throw new NotFoundException('Oturum bulunamadı');
    }

    const paymentsByMethod = await this.getSessionPaymentsByMethod(session);
    const summary = await this.calculateSessionCashSummary(
      session,
      paymentsByMethod,
    );

    return {
      session,
      paymentsByMethod: paymentsByMethod.map((p) => ({
        method: p.method,
        total: this.roundCurrency(Number(p._sum.amount ?? 0)),
        count: p._count,
      })),
      totalSales: summary.totalSales,
      totalTransactions: summary.totalTransactions,
      cashSales: summary.cashSales,
      cashRefunds: summary.cashRefunds,
      expectedBalance: summary.expectedBalance,
    };
  }

  private roundCurrency(amount: number): number {
    return Number(amount.toFixed(2));
  }

  private buildSessionDateRange(session: {
    openedAt: Date;
    closedAt: Date | null;
  }): Prisma.DateTimeFilter {
    return {
      gte: session.openedAt,
      ...(session.closedAt ? { lte: session.closedAt } : {}),
    };
  }

  private async getSessionPaymentsByMethod(
    session: Pick<SessionSummaryTarget, 'userId' | 'openedAt' | 'closedAt'>,
  ): Promise<SessionPaymentGroup[]> {
    const dateRange = this.buildSessionDateRange(session);

    const groups = await this.prisma.payment.groupBy({
      by: ['method'],
      where: {
        createdAt: dateRange,
        order: { userId: session.userId },
      },
      _sum: { amount: true },
      _count: true,
    });

    return groups;
  }

  private async calculateSessionCashSummary(
    session: SessionSummaryTarget,
    precomputedPaymentsByMethod?: SessionPaymentGroup[],
  ): Promise<SessionCashSummary> {
    const dateRange = this.buildSessionDateRange(session);

    const [paymentsByMethod, cashRefundSummary] = await Promise.all([
      precomputedPaymentsByMethod
        ? Promise.resolve(precomputedPaymentsByMethod)
        : this.getSessionPaymentsByMethod(session),
      this.prisma.transaction.aggregate({
        where: {
          userId: session.userId,
          type: TransactionType.EXPENSE,
          category: 'RETURN_REFUND',
          paymentMethod: PaymentMethod.CASH,
          transactionDate: dateRange,
        },
        _sum: { amount: true },
      }),
    ]);

    const totalSales = this.roundCurrency(
      paymentsByMethod.reduce(
        (sum, payment) => sum + Number(payment._sum.amount ?? 0),
        0,
      ),
    );
    const totalTransactions = paymentsByMethod.reduce(
      (sum, payment) => sum + payment._count,
      0,
    );
    const cashPayment = paymentsByMethod.find(
      (payment) => payment.method === PaymentMethod.CASH,
    );
    const cashSales = this.roundCurrency(Number(cashPayment?._sum.amount ?? 0));
    const cashRefunds = this.roundCurrency(
      Number(cashRefundSummary._sum.amount ?? 0),
    );
    const expectedBalance = this.roundCurrency(
      Number(session.openingBalance) + cashSales - cashRefunds,
    );

    return {
      totalSales,
      totalTransactions,
      cashSales,
      cashRefunds,
      expectedBalance,
    };
  }

  /**
   * Benzersiz sipariş numarası
   */
  private getVariantQuantities(
    items: PosSaleDto['items'],
  ): Map<string, number> {
    const quantities = new Map<string, number>();
    for (const item of items) {
      quantities.set(
        item.variantId,
        (quantities.get(item.variantId) || 0) + item.quantity,
      );
    }

    return quantities;
  }

  private async generateUniqueOrderNumber(
    client: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<string> {
    let orderNumber: string;
    let exists = true;

    while (exists) {
      orderNumber = generateOrderNumber();
      const existing = await client.order.findUnique({
        where: { orderNumber },
      });
      exists = !!existing;
    }

    return orderNumber!;
  }

  private async generateUniqueBarcodeValue(
    client: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<string> {
    let barcodeValue: string;
    let exists = true;

    while (exists) {
      barcodeValue = generateOrderBarcodeValue();
      const existing = await client.order.findUnique({
        where: { barcodeValue },
      });
      exists = !!existing;
    }

    return barcodeValue!;
  }
}
