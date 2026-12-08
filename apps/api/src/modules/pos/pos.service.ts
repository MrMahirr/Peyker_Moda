import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { TaxSettingsService } from '../settings/tax-settings.service';
import {
  PosSaleDto,
  HoldSaleDto,
  OpenSessionDto,
  CloseSessionDto,
} from './dto';
import {
  DEFAULT_TAX_RATE,
  REVENUE_CHARGE_PAYMENT_WHERE,
  REVENUE_PAYMENT_WHERE,
  allocateOrderVat,
  buildOrderDeliveredAtPatch,
  findActivePosSessionId,
  fromCents,
  generateOrderNumber,
  generateOrderBarcodeValue,
  getConfiguredTaxRate,
  isRevenuePaymentMethod,
  lockOrderRow,
  resolveCatalogUnitPrice,
  assertDiscountPermission,
  calculateValidatedOrderLine,
  calculateValidatedOrderTotal,
  toCents,
} from '../../common/utils';
import {
  OrderStatus,
  PaymentKind,
  PaymentMethod,
  PaymentStatus,
  OrderSource,
  Prisma,
  ReturnStatus,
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
  id?: string;
  userId: string;
  openingBalance: Prisma.Decimal | number | string;
  openedAt: Date;
  closedAt: Date | null;
}

interface SessionPaymentKindGroup {
  method: PaymentMethod;
  kind?: PaymentKind;
  _sum: { amount: Prisma.Decimal | number | null };
  _count: number;
}

@Injectable()
export class PosService {
  private readonly logger = new Logger(PosService.name);

  constructor(
    private prisma: PrismaService,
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
    const exchangeReturnIds = saleDto.exchangeReturnIds ?? [];
    if (new Set(exchangeReturnIds).size !== exchangeReturnIds.length) {
      throw new BadRequestException(
        'Aynı değişim iadesi birden fazla kez eklenemez',
      );
    }

    const clientPayments = saleDto.payments ?? [];
    if (
      clientPayments.some(
        (payment) => payment.method === PaymentMethod.STORE_CREDIT,
      )
    ) {
      throw new BadRequestException(
        'Mağaza kredisi yalnızca değişim iadesi üzerinden uygulanabilir',
      );
    }

    const currentTaxRate = await this.getCurrentTaxRate();

    const result = await this.prisma.$transaction(async (tx) => {
      // Kasa oturumu zorunludur
      const activePosSessionId = await findActivePosSessionId(tx, userId);
      if (!activePosSessionId) {
        throw new BadRequestException('Satış için önce kasa oturumu açın');
      }

      // Değişim iadelerini satır kilitleriyle doğrula (gerekirse aynı transaction içinde tamamla)
      const validatedExchangeReturns: Array<{
        id: string;
        orderId: string;
        orderNumber: string;
        refundAmountCents: number;
      }> = [];

      if (exchangeReturnIds.length > 0) {
        const initialRefs = await tx.return.findMany({
          where: { id: { in: exchangeReturnIds } },
          select: { id: true, orderId: true },
        });

        if (initialRefs.length !== exchangeReturnIds.length) {
          throw new BadRequestException('Değişim iadesi bulunamadı');
        }

        const distinctOrderIds = Array.from(
          new Set(initialRefs.map((ref) => ref.orderId)),
        ).sort();
        for (const orderId of distinctOrderIds) {
          await lockOrderRow(tx, orderId);
        }

        const lockedReturns = await tx.return.findMany({
          where: { id: { in: exchangeReturnIds } },
          include: {
            items: true,
            order: {
              include: {
                items: true,
                payments: true,
                returns: {
                  where: { status: ReturnStatus.COMPLETED },
                  include: { items: true },
                },
              },
            },
          },
        });

        if (lockedReturns.length !== exchangeReturnIds.length) {
          throw new BadRequestException('Değişim iadesi bulunamadı');
        }

        for (const ret of lockedReturns) {
          if (!ret.orderId || !ret.order) {
            throw new BadRequestException(
              'Değişim iadesi geçerli bir siparişe bağlı değil',
            );
          }

          if (
            ret.order.customerId &&
            ret.order.customerId !== saleDto.customerId
          ) {
            throw new BadRequestException(
              saleDto.customerId
                ? 'Değişim iadesi farklı bir müşteriye ait sipariş için kullanılamaz'
                : 'Müşteriye ait siparişin değişim iadesi için aynı müşteri seçilmelidir',
            );
          }

          if (ret.creditedOrderId) {
            throw new BadRequestException(
              'Bu iade zaten başka bir satışta değişim kredisi olarak kullanılmış',
            );
          }

          const hasPaidRefund = (ret.order.payments ?? []).some(
            (payment) =>
              payment.kind === PaymentKind.REFUND &&
              payment.status === PaymentStatus.COMPLETED &&
              payment.reference === ret.id,
          );
          if (hasPaidRefund) {
            throw new BadRequestException(
              'Para iadesi yapılmış iade değişim kredisi olarak kullanılamaz',
            );
          }

          const refundAmountCents = toCents(Number(ret.refundAmount ?? 0));
          if (refundAmountCents <= 0) {
            throw new BadRequestException('Değişim iadesi tutarı geçersiz');
          }

          if (ret.status === ReturnStatus.REJECTED) {
            throw new BadRequestException(
              'Reddedilmiş iade değişim kredisi olarak kullanılamaz',
            );
          }

          if (ret.status === ReturnStatus.PENDING) {
            throw new BadRequestException(
              'Değişim kredisi için iade önce onaylanmalıdır',
            );
          }

          if (ret.status === ReturnStatus.APPROVED) {
            const transition = await tx.return.updateMany({
              where: {
                id: ret.id,
                status: ReturnStatus.APPROVED,
                creditedOrderId: null,
              },
              data: {
                status: ReturnStatus.COMPLETED,
                completedAt: new Date(),
                refundMethod: PaymentMethod.STORE_CREDIT,
              },
            });

            if (transition.count !== 1) {
              throw new BadRequestException(
                'Değişim iadesi başka bir işlem tarafından güncellendi',
              );
            }

            for (const item of ret.items) {
              await tx.variant.update({
                where: { id: item.variantId },
                data: { stock: { increment: item.quantity } },
              });
            }

            // Orijinal siparişin tüm kalemleri tamamlanan iadelerle kapandıysa RETURNED yap
            const orderedByVariant = new Map<string, number>();
            for (const item of ret.order.items) {
              orderedByVariant.set(
                item.variantId,
                (orderedByVariant.get(item.variantId) || 0) + item.quantity,
              );
            }
            const returnedByVariant = new Map<string, number>();
            for (const completedRet of ret.order.returns ?? []) {
              for (const item of completedRet.items) {
                returnedByVariant.set(
                  item.variantId,
                  (returnedByVariant.get(item.variantId) || 0) + item.quantity,
                );
              }
            }
            for (const item of ret.items) {
              returnedByVariant.set(
                item.variantId,
                (returnedByVariant.get(item.variantId) || 0) + item.quantity,
              );
            }
            const fullyReturned =
              orderedByVariant.size > 0 &&
              Array.from(orderedByVariant.entries()).every(
                ([variantId, qty]) =>
                  (returnedByVariant.get(variantId) || 0) >= qty,
              );
            if (fullyReturned && ret.order.status !== OrderStatus.RETURNED) {
              await tx.order.update({
                where: { id: ret.orderId },
                data: { status: OrderStatus.RETURNED },
              });
            }
          }

          validatedExchangeReturns.push({
            id: ret.id,
            orderId: ret.orderId,
            orderNumber: ret.order.orderNumber,
            refundAmountCents,
          });
        }
      }

      // Stok kontrolü ve sunucu taraflı toplam hesaplama
      let subtotalCents = 0;
      const lineTotalCentsList: number[] = [];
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
        lineTotalCentsList.push(line.totalCents);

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
        calculateValidatedOrderTotal(
          subtotalCents,
          saleDto.discountAmount ?? 0,
        );

      // Değişim kredisi toplamı yeni satış toplamını aşamaz
      const totalAmountCents = toCents(totalAmount);
      const exchangeCreditCents = validatedExchangeReturns.reduce(
        (sum, ret) => sum + ret.refundAmountCents,
        0,
      );
      if (exchangeCreditCents > totalAmountCents) {
        throw new BadRequestException(
          'Değişim tutarı yeni satıştan büyük; farkı iade akışından yapın',
        );
      }

      const remainingDueCents = totalAmountCents - exchangeCreditCents;
      const remainingDue = fromCents(remainingDueCents);

      // KDV anlık görüntüsü (sipariş indirimi satırlara orantılı dağıtılır; kargo hariçtir)
      const vatAllocation = allocateOrderVat(
        lineTotalCentsList.map((lineTotalCents) => ({ lineTotalCents })),
        toCents(discountAmount),
        currentTaxRate,
      );
      const orderItemsWithVat: Prisma.OrderItemUncheckedCreateWithoutOrderInput[] =
        orderItems.map((item, idx) => ({
          ...item,
          taxRate: vatAllocation.lines[idx].taxRate,
          taxAmount: vatAllocation.lines[idx].taxAmount,
        }));

      // Ödeme kontrolü ve para üstü mahsuplaşması (sadece kalan tutar üzerinden)
      const { settled, change, tendered } =
        remainingDueCents === 0 && clientPayments.length === 0
          ? { settled: [], change: 0, tendered: 0 }
          : settlePayments(clientPayments, remainingDue);

      // Sipariş numarası
      const orderNumber = await this.generateUniqueOrderNumber(tx);
      const barcodeValue = await this.generateUniqueBarcodeValue(tx);

      const storeCreditPayments: Prisma.PaymentCreateWithoutOrderInput[] =
        validatedExchangeReturns.map((ret) => ({
          method: PaymentMethod.STORE_CREDIT,
          kind: PaymentKind.CHARGE,
          amount: fromCents(ret.refundAmountCents),
          status: PaymentStatus.COMPLETED,
          reference: `exchange:${ret.id}`,
          posSessionId: activePosSessionId,
          notes: `Değişim kredisi (${ret.orderNumber})`,
        }));

      const settledPaymentsCreate: Prisma.PaymentCreateWithoutOrderInput[] =
        settled.map((p) => ({
          method: p.method,
          kind: PaymentKind.CHARGE,
          amount: p.amount,
          status: PaymentStatus.COMPLETED,
          posSessionId: activePosSessionId,
          ...(p.notes ? { notes: p.notes } : {}),
        }));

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
          taxRate: vatAllocation.taxRate,
          taxAmount: vatAllocation.orderTaxAmount,
          posSessionId: activePosSessionId,
          notes: saleDto.notes,
          source: OrderSource.POS,
          status: OrderStatus.COMPLETED,
          paymentStatus: PaymentStatus.COMPLETED,
          ...buildOrderDeliveredAtPatch(null),
          items: {
            create: orderItemsWithVat,
          },
          payments: {
            create: [...storeCreditPayments, ...settledPaymentsCreate],
          },
        },
        include: {
          items: { include: { variant: { include: { product: true } } } },
          payments: true,
          customer: { select: { firstName: true, lastName: true } },
        },
      });

      // Değişim iadelerini yeni siparişe bağla (atomik creditedOrderId kontrolü)
      for (const ret of validatedExchangeReturns) {
        const creditLink = await tx.return.updateMany({
          where: {
            id: ret.id,
            creditedOrderId: null,
          },
          data: {
            creditedOrderId: order.id,
          },
        });

        if (creditLink.count !== 1) {
          throw new BadRequestException(
            'Değişim iadesi başka bir satışta kullanıldı',
          );
        }
      }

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
        exchangeCredit: fromCents(exchangeCreditCents),
        amountDue: remainingDue,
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
        exchangeCredit: result.exchangeCredit,
        amountDue: result.amountDue,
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
   * Bekleyen satışları getir (admin/manager hepsini, staff yalnızca kendi beklettiklerini görür)
   */
  async getHeldSales(userId?: string, userRole?: string) {
    const canSeeAll = this.isManagerOrAdmin(userRole);
    const where: Prisma.HeldSaleWhereInput =
      canSeeAll || !userId ? {} : { userId };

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
   * Bekleyen satışı devam ettirmek için getir (açık kasa oturumu zorunlu)
   */
  async getHeldSale(id: string, userId?: string, userRole?: string) {
    if (userId) {
      const activePosSessionId = await findActivePosSessionId(
        this.prisma as unknown as Prisma.TransactionClient,
        userId,
      );
      if (!activePosSessionId) {
        throw new BadRequestException('Satış için önce kasa oturumu açın');
      }
    }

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

    if (
      userId &&
      !this.isManagerOrAdmin(userRole) &&
      heldSale.userId !== userId
    ) {
      throw new NotFoundException('Bekleyen satış bulunamadı');
    }

    return heldSale;
  }

  /**
   * Bekleyen satışı iptal et (staff yalnızca kendi beklettiği satışı silebilir)
   */
  async cancelHeldSale(id: string, userId?: string, userRole?: string) {
    const heldSale = await this.prisma.heldSale.findUnique({
      where: { id },
    });

    if (!heldSale) {
      throw new NotFoundException('Bekleyen satış bulunamadı');
    }

    if (
      userId &&
      !this.isManagerOrAdmin(userRole) &&
      heldSale.userId !== userId
    ) {
      throw new NotFoundException('Bekleyen satış bulunamadı');
    }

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
      id: session.id,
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
   * Oturum raporu (staff yalnızca kendi oturumunu okuyabilir; admin/manager tümünü)
   */
  async getSessionReport(id: string, userId?: string, userRole?: string) {
    const session = await this.prisma.posSession.findUnique({
      where: { id },
      include: {
        user: { select: { firstName: true, lastName: true } },
      },
    });

    if (!session) {
      throw new NotFoundException('Oturum bulunamadı');
    }

    if (
      userId &&
      !this.isManagerOrAdmin(userRole) &&
      session.userId !== userId
    ) {
      throw new NotFoundException('Oturum bulunamadı');
    }

    const [paymentGroups, distinctOrderCount] = await Promise.all([
      this.getSessionPaymentsByMethodAndKind(session),
      this.getSessionDistinctOrderCount(session),
    ]);
    const summary = this.summarizeSessionPayments(
      session,
      paymentGroups,
      distinctOrderCount,
    );

    const methodMap = new Map<
      PaymentMethod,
      { method: PaymentMethod; total: number; count: number }
    >();
    for (const group of paymentGroups) {
      if (!isRevenuePaymentMethod(group.method)) {
        continue;
      }
      const existing = methodMap.get(group.method) ?? {
        method: group.method,
        total: 0,
        count: 0,
      };
      const amount = Number(group._sum.amount ?? 0);
      if (group.kind === PaymentKind.REFUND) {
        existing.total = this.roundCurrency(existing.total - amount);
      } else {
        existing.total = this.roundCurrency(existing.total + amount);
        existing.count += group._count;
      }
      methodMap.set(group.method, existing);
    }

    return {
      session,
      paymentsByMethod: Array.from(methodMap.values()),
      totalSales: summary.totalSales,
      totalTransactions: summary.totalTransactions,
      cashSales: summary.cashSales,
      cashRefunds: summary.cashRefunds,
      expectedBalance: summary.expectedBalance,
    };
  }

  private isManagerOrAdmin(userRole?: string | null): boolean {
    const normalized = userRole?.toLowerCase();
    return normalized === 'admin' || normalized === 'manager';
  }

  private roundCurrency(amount: number): number {
    return Number(amount.toFixed(2));
  }

  private async getSessionPaymentsByMethodAndKind(
    session: Pick<
      SessionSummaryTarget,
      'id' | 'userId' | 'openedAt' | 'closedAt'
    >,
  ): Promise<SessionPaymentKindGroup[]> {
    if (!session.id) {
      return [];
    }

    const groups = await this.prisma.payment.groupBy({
      by: ['method', 'kind'],
      where: {
        posSessionId: session.id,
        ...REVENUE_PAYMENT_WHERE,
      },
      _sum: { amount: true },
      _count: true,
    });

    return groups;
  }

  private async getSessionDistinctOrderCount(
    session: Pick<SessionSummaryTarget, 'id'>,
  ): Promise<number> {
    if (!session.id) {
      return 0;
    }

    const orderGroups = await this.prisma.payment.groupBy({
      by: ['orderId'],
      where: {
        posSessionId: session.id,
        ...REVENUE_CHARGE_PAYMENT_WHERE,
      },
    });

    return orderGroups.length;
  }

  private summarizeSessionPayments(
    session: Pick<SessionSummaryTarget, 'openingBalance'>,
    paymentGroups: SessionPaymentKindGroup[],
    distinctOrderCount: number,
  ): SessionCashSummary {
    let totalCharges = 0;
    let totalRefunds = 0;
    let cashSales = 0;
    let cashRefunds = 0;

    for (const group of paymentGroups) {
      if (!isRevenuePaymentMethod(group.method)) {
        continue;
      }
      const amount = Number(group._sum.amount ?? 0);
      if (group.kind === PaymentKind.REFUND) {
        totalRefunds += amount;
        if (group.method === PaymentMethod.CASH) {
          cashRefunds += amount;
        }
      } else {
        totalCharges += amount;
        if (group.method === PaymentMethod.CASH) {
          cashSales += amount;
        }
      }
    }

    const totalSales = this.roundCurrency(totalCharges - totalRefunds);
    const roundedCashSales = this.roundCurrency(cashSales);
    const roundedCashRefunds = this.roundCurrency(cashRefunds);
    const expectedBalance = this.roundCurrency(
      Number(session.openingBalance) + roundedCashSales - roundedCashRefunds,
    );

    return {
      totalSales,
      totalTransactions: distinctOrderCount,
      cashSales: roundedCashSales,
      cashRefunds: roundedCashRefunds,
      expectedBalance,
    };
  }

  private async calculateSessionCashSummary(
    session: SessionSummaryTarget,
  ): Promise<SessionCashSummary> {
    const [paymentGroups, distinctOrderCount] = await Promise.all([
      this.getSessionPaymentsByMethodAndKind(session),
      this.getSessionDistinctOrderCount(session),
    ]);
    return this.summarizeSessionPayments(
      session,
      paymentGroups,
      distinctOrderCount,
    );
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
