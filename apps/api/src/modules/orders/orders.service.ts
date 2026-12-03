import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateOrderDto,
  UpdateOrderStatusDto,
  OrderQueryDto,
  AddPaymentDto,
} from './dto';
import {
  getPaginationParams,
  createPaginatedResult,
  generateOrderNumber,
  generateOrderBarcodeValue,
  resolveCatalogUnitPrice,
  assertDiscountPermission,
  calculateValidatedOrderLine,
  calculateValidatedOrderTotal,
  createRefundExpenseTransaction,
  fromCents,
  lockOrderRow,
  toCents,
} from '../../common/utils';
import {
  OrderSource,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  ReturnStatus,
} from '@prisma/client';
import { CargoService } from '../cargo/cargo.service';
import { EmailService } from '../email/email.service';
import { NOT_DELETED } from '../products/products.constants';

const ALLOWED_ORDER_STATUS_TRANSITIONS: Record<
  OrderStatus,
  readonly OrderStatus[]
> = {
  [OrderStatus.PENDING]: [OrderStatus.CONFIRMED],
  [OrderStatus.CONFIRMED]: [OrderStatus.PROCESSING],
  [OrderStatus.PROCESSING]: [OrderStatus.SHIPPED],
  [OrderStatus.SHIPPED]: [OrderStatus.DELIVERED],
  [OrderStatus.DELIVERED]: [],
  [OrderStatus.COMPLETED]: [],
  [OrderStatus.CANCELLED]: [],
  [OrderStatus.RETURNED]: [],
};

const CANCELLABLE_ORDER_STATUSES: readonly OrderStatus[] = [
  OrderStatus.PENDING,
  OrderStatus.CONFIRMED,
  OrderStatus.PROCESSING,
];

const NON_CANCELLABLE_FINAL_STATUSES: ReadonlySet<OrderStatus> = new Set([
  OrderStatus.COMPLETED,
  OrderStatus.RETURNED,
  OrderStatus.SHIPPED,
  OrderStatus.DELIVERED,
]);

const NON_SHIPPABLE_FINAL_STATUSES: ReadonlySet<OrderStatus> = new Set([
  OrderStatus.CANCELLED,
  OrderStatus.RETURNED,
  OrderStatus.COMPLETED,
]);

const CANCEL_PAID_ORDER_ROLES: ReadonlySet<string> = new Set([
  'admin',
  'manager',
]);

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private prisma: PrismaService,
    private cargoService: CargoService,
    private emailService: EmailService,
  ) {}

  /**
   * Siparişi kargoya ver
   */
  async shipOrder(
    id: string,
    cargoProvider: string,
    cargoTrackingCode: string,
  ) {
    if (!cargoProvider || !cargoTrackingCode) {
      throw new BadRequestException(
        'Kargo firması ve takip numarası zorunludur',
      );
    }

    const order = await this.prisma.order.findUnique({
      where: { id },
      include: {
        customer: true,
        payments: {
          orderBy: { createdAt: 'asc' },
        },
        items: { include: { variant: { include: { product: true } } } },
      },
    });

    if (!order) {
      throw new NotFoundException('Sipariş bulunamadı');
    }

    if (
      order.status === OrderStatus.SHIPPED ||
      order.status === OrderStatus.DELIVERED
    ) {
      throw new BadRequestException('Sipariş zaten kargoya verilmiş');
    }

    if (NON_SHIPPABLE_FINAL_STATUSES.has(order.status)) {
      throw new BadRequestException(
        'İptal edilmiş, iade edilmiş veya tamamlanmış siparişler kargoya verilemez',
      );
    }

    if (order.status === OrderStatus.PENDING) {
      throw new BadRequestException(
        'Beklemedeki sipariş kargoya verilmeden önce onaylanmalıdır',
      );
    }

    this.assertOnlinePaymentSatisfiedForFulfillment(order);

    // Update order status
    const updatedOrder = await this.prisma.order.update({
      where: { id },
      data: {
        status: OrderStatus.SHIPPED,
        cargoProvider: cargoProvider,
        cargoTrackingCode: cargoTrackingCode,
        notes: order.notes
          ? `${order.notes}\n[${new Date().toLocaleString('tr-TR')}] Sipariş kargoya verildi: ${cargoProvider} - ${cargoTrackingCode}`
          : `[${new Date().toLocaleString('tr-TR')}] Sipariş kargoya verildi: ${cargoProvider} - ${cargoTrackingCode}`,
      },
    });

    // Send email
    if (order.customer?.email) {
      await this.emailService.sendShippingNotification(order.customer.email, {
        customerName: order.customer.firstName,
        orderNumber: order.orderNumber,
        carrier: cargoProvider,
        trackingNumber: cargoTrackingCode,
        trackingUrl: `https://www.google.com/search?q=${cargoProvider}+kargo+takip+${cargoTrackingCode}`,
      });
    }

    return updatedOrder;
  }

  /**
   * Sipariş listesi
   */
  async findAll(query: OrderQueryDto) {
    const { page, limit, skip } = getPaginationParams(query);

    const where: any = {};

    // Arama
    if (query.search) {
      where.AND = [
        ...(Array.isArray(where.AND) ? where.AND : []),
        {
          OR: [
            { orderNumber: { contains: query.search, mode: 'insensitive' } },
            // Fiş barkodu taranınca gelen değer birebir bu alanda tutuluyor
            // (bkz. Order.barcodeValue) — orderNumber'ın görünen formatından
            // bağımsız, tam eşleşme.
            { barcodeValue: query.search },
            {
              customer: {
                is: {
                  firstName: { contains: query.search, mode: 'insensitive' },
                },
              },
            },
            {
              customer: {
                is: {
                  lastName: { contains: query.search, mode: 'insensitive' },
                },
              },
            },
            {
              customer: {
                is: {
                  phone: { contains: query.search, mode: 'insensitive' },
                },
              },
            },
            {
              customer: {
                is: {
                  email: { contains: query.search, mode: 'insensitive' },
                },
              },
            },
          ],
        },
      ];
    }

    // Müşteri filtresi
    if (query.customerId) {
      where.customerId = query.customerId;
    }

    // Durum filtresi
    if (query.status) {
      where.status = query.status;
    }

    // Satis kanali filtresi. Eski web siparisleri source defaultu nedeniyle
    // POS kaydedilmis olabilir; shippingAddress dolu kayitlari web sayariz.
    if (query.source === OrderSource.ONLINE) {
      where.OR = [
        { source: OrderSource.ONLINE },
        { shippingAddress: { not: Prisma.DbNull } },
      ];
    } else if (query.source === OrderSource.POS) {
      where.source = OrderSource.POS;
      where.shippingAddress = { equals: Prisma.DbNull };
    } else if (query.source) {
      where.source = query.source;
    }

    // Tarih aralığı
    if (query.startDate || query.endDate) {
      where.createdAt = {};
      if (query.startDate) {
        where.createdAt.gte = new Date(query.startDate);
      }
      if (query.endDate) {
        where.createdAt.lte = new Date(query.endDate + 'T23:59:59.999Z');
      }
    }

    // Sıralama
    const orderBy: any = {};
    if (query.sortBy) {
      orderBy[query.sortBy] = query.sortOrder || 'desc';
    } else {
      orderBy.createdAt = 'desc';
    }

    const [orders, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: {
          customer: {
            select: { id: true, firstName: true, lastName: true, phone: true },
          },
          user: {
            select: { id: true, firstName: true, lastName: true },
          },
          _count: {
            select: { items: true, payments: true },
          },
        },
      }),
      this.prisma.order.count({ where }),
    ]);

    return createPaginatedResult(orders, total, page, limit);
  }

  /**
   * Sipariş detayı
   */
  async findOne(id: string) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: {
        customer: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            phone: true,
            email: true,
          },
        },
        user: {
          select: { id: true, firstName: true, lastName: true },
        },
        items: {
          include: {
            variant: {
              include: {
                product: {
                  select: { id: true, name: true, sku: true },
                },
              },
            },
          },
        },
        payments: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!order) {
      throw new NotFoundException('Sipariş bulunamadı');
    }

    return order;
  }

  /**
   * Yeni sipariş oluştur
   */
  async create(
    createOrderDto: CreateOrderDto,
    userId: string,
    userRole?: string,
  ) {
    if (!createOrderDto.items || createOrderDto.items.length === 0) {
      throw new BadRequestException('En az bir sipariş kalemi gereklidir');
    }

    assertDiscountPermission(
      userRole,
      createOrderDto.items.map((item) => item.discount ?? 0),
      createOrderDto.discountAmount ?? 0,
    );

    const variantQuantities = new Map<string, number>();
    for (const item of createOrderDto.items) {
      variantQuantities.set(
        item.variantId,
        (variantQuantities.get(item.variantId) || 0) + item.quantity,
      );
    }

    const order = await this.prisma.$transaction(async (tx) => {
      // Sipariş numarası oluştur
      const orderNumber = await this.generateUniqueOrderNumber(tx);
      const barcodeValue = await this.generateUniqueBarcodeValue(tx);

      // Stok kontrolü ve sunucu taraflı toplam hesaplama
      let subtotalCents = 0;
      const orderItems: Prisma.OrderItemUncheckedCreateWithoutOrderInput[] = [];

      for (const item of createOrderDto.items) {
        const variant = await tx.variant.findFirst({
          where: { id: item.variantId, product: NOT_DELETED },
          include: { product: true },
        });

        if (!variant) {
          throw new BadRequestException(
            `Varyant bulunamadı: ${item.variantId}`,
          );
        }

        const requestedQuantity = variantQuantities.get(item.variantId) || 0;
        if (variant.stock < requestedQuantity) {
          throw new BadRequestException(
            `Yetersiz stok: ${variant.product.name} (${variant.size}/${variant.color}) - Mevcut: ${variant.stock}`,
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
        calculateValidatedOrderTotal(
          subtotalCents,
          createOrderDto.discountAmount ?? 0,
        );

      // Sipariş oluştur
      const createdOrder = await tx.order.create({
        data: {
          orderNumber,
          barcodeValue,
          customerId: createOrderDto.customerId,
          userId,
          subtotal,
          discountAmount,
          totalAmount,
          notes: createOrderDto.notes,
          status: OrderStatus.PENDING,
          paymentStatus: PaymentStatus.PENDING,
          items: {
            create: orderItems,
          },
        },
        include: {
          items: true,
          customer: {
            select: { id: true, firstName: true, lastName: true },
          },
        },
      });

      // Stokları atomik olarak düşür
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
            `Yetersiz stok veya ürün bulunamadı: ${variantId}`,
          );
        }
      }

      return createdOrder;
    });

    this.logger.log(`Yeni sipariş oluşturuldu: ${order.orderNumber}`);

    return order;
  }

  /**
   * Sipariş durumu güncelle (satır kilidi ve koşullu updateMany ile atomik geçiş)
   */
  async updateStatus(
    id: string,
    updateStatusDto: UpdateOrderStatusDto,
    userId: string,
  ) {
    const nextStatus = updateStatusDto.status;

    if (nextStatus === OrderStatus.CANCELLED) {
      throw new BadRequestException(
        'Sipariş iptali yalnızca iptal işlemi üzerinden yapılabilir',
      );
    }

    if (nextStatus === OrderStatus.RETURNED) {
      throw new BadRequestException(
        'İade durumu yalnızca iade akışı üzerinden güncellenebilir',
      );
    }

    if (nextStatus === OrderStatus.COMPLETED) {
      throw new BadRequestException(
        'Tamamlandı durumu yalnızca POS satış işlemi tarafından atanabilir',
      );
    }

    const updatedOrder = await this.prisma.$transaction(async (tx) => {
      await lockOrderRow(tx, id);

      const order = await tx.order.findUnique({
        where: { id },
        include: {
          payments: {
            orderBy: { createdAt: 'asc' },
          },
        },
      });

      if (!order) {
        throw new NotFoundException('Sipariş bulunamadı');
      }

      if (order.status === nextStatus) {
        throw new BadRequestException('Sipariş zaten bu durumda');
      }

      const expectedCurrentStatus = order.status;
      const allowedNext =
        ALLOWED_ORDER_STATUS_TRANSITIONS[expectedCurrentStatus] ?? [];
      if (!allowedNext.includes(nextStatus)) {
        throw new BadRequestException(
          `Geçersiz sipariş durum geçişi: ${expectedCurrentStatus} -> ${nextStatus}`,
        );
      }

      if (
        nextStatus === OrderStatus.SHIPPED ||
        nextStatus === OrderStatus.DELIVERED
      ) {
        this.assertOnlinePaymentSatisfiedForFulfillment(order);
      }

      const nextNotes = updateStatusDto.note
        ? `${order.notes || ''}\n[${new Date().toLocaleString('tr-TR')}] ${updateStatusDto.note}`
        : order.notes;

      const paymentsForOrder = order.payments ?? [];
      const totalCents = toCents(Number(order.totalAmount ?? 0));
      const isCashOnDelivery = this.isCashOnDeliveryOrder({
        payments: paymentsForOrder,
      });
      const shouldSettleCodPayment =
        nextStatus === OrderStatus.DELIVERED &&
        isCashOnDelivery &&
        (order.paymentStatus !== PaymentStatus.COMPLETED ||
          toCents(Number(order.paidAmount ?? 0)) < totalCents);

      const updateResult = await tx.order.updateMany({
        where: {
          id,
          status: expectedCurrentStatus,
        },
        data: {
          status: nextStatus,
          notes: nextNotes,
          ...(shouldSettleCodPayment
            ? {
                paymentStatus: PaymentStatus.COMPLETED,
                paidAmount: fromCents(totalCents),
              }
            : {}),
        },
      });

      if (updateResult.count !== 1) {
        throw new ConflictException(
          'Sipariş durumu değişti, sayfayı yenileyin',
        );
      }

      if (shouldSettleCodPayment) {
        const originalCodPayment = this.getOriginalPayment(paymentsForOrder);
        const completedPaidCents = paymentsForOrder
          .filter((payment) => payment.status === PaymentStatus.COMPLETED)
          .reduce(
            (sum, payment) => sum + toCents(Number(payment.amount ?? 0)),
            0,
          );
        const remainingCents = Math.max(0, totalCents - completedPaidCents);
        const remainingAmount = fromCents(remainingCents);

        if (remainingCents > 0) {
          if (
            originalCodPayment?.id &&
            originalCodPayment.method === PaymentMethod.CASH &&
            originalCodPayment.status === PaymentStatus.PENDING
          ) {
            await tx.payment.update({
              where: { id: originalCodPayment.id },
              data: {
                status: PaymentStatus.COMPLETED,
                amount: remainingAmount,
              },
            });
          } else {
            await tx.payment.create({
              data: {
                orderId: id,
                amount: remainingAmount,
                method: PaymentMethod.CASH,
                status: PaymentStatus.COMPLETED,
                notes: 'Kapıda ödeme teslimatta tahsil edildi',
              },
            });
          }
        }
      }

      return {
        ...order,
        status: nextStatus,
        notes: nextNotes,
        ...(shouldSettleCodPayment
          ? {
              paymentStatus: PaymentStatus.COMPLETED,
              paidAmount: fromCents(totalCents),
            }
          : {}),
      };
    });

    this.logger.log(
      `Sipariş durumu güncellendi: ${updatedOrder.orderNumber} -> ${nextStatus} (user=${userId})`,
    );

    return updatedOrder;
  }

  /**
   * Sipariş iptal et (atomik durum geçişi, iade edilen miktar düşülerek stok iadesi ve kupon serbest bırakma)
   */
  async cancel(id: string, reason: string, userId: string, userRole?: string) {
    const updatedOrder = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id },
        include: {
          items: true,
          payments: true,
          returns: {
            where: { status: ReturnStatus.COMPLETED },
            include: { items: true },
          },
        },
      });

      if (!order) {
        throw new NotFoundException('Sipariş bulunamadı');
      }

      if (order.status === OrderStatus.CANCELLED) {
        throw new BadRequestException('Sipariş zaten iptal edilmiş');
      }

      if (NON_CANCELLABLE_FINAL_STATUSES.has(order.status)) {
        throw new BadRequestException(
          'Bu durumdaki sipariş iptal edilemez; tamamlanmış satışlar iade akışıyla geri alınır',
        );
      }

      const payments = order.payments ?? [];
      const completedPayments = payments.filter(
        (payment) => payment.status === PaymentStatus.COMPLETED,
      );
      const orderPaidCents = toCents(Number(order.paidAmount ?? 0));
      const completedPaymentsCents = completedPayments.reduce(
        (sum, payment) => sum + toCents(Number(payment.amount ?? 0)),
        0,
      );
      const refundAmountCents =
        orderPaidCents > 0 ? orderPaidCents : completedPaymentsCents;
      const isPaidOrder = refundAmountCents > 0 || completedPayments.length > 0;

      if (
        isPaidOrder &&
        (!userRole || !CANCEL_PAID_ORDER_ROLES.has(userRole.toLowerCase()))
      ) {
        throw new ForbiddenException(
          'Ödenmiş siparişleri yalnızca yönetici veya mağaza müdürü iptal edebilir',
        );
      }

      const nextNotes = `${order.notes || ''}\n[İPTAL - ${new Date().toLocaleString('tr-TR')}] ${reason || 'Belirtilmedi'}`;

      const cancelResult = await tx.order.updateMany({
        where: {
          id,
          status: { in: [...CANCELLABLE_ORDER_STATUSES] },
        },
        data: {
          status: OrderStatus.CANCELLED,
          ...(isPaidOrder ? { paymentStatus: PaymentStatus.REFUNDED } : {}),
          notes: nextNotes,
        },
      });

      if (cancelResult.count !== 1) {
        throw new BadRequestException(
          'Sipariş iptal edilemedi veya zaten iptal edilmiş',
        );
      }

      let refundMessage: string | undefined;
      let cardRefundRequired = false;
      const refundedAmount = fromCents(refundAmountCents);

      if (isPaidOrder) {
        if (completedPayments.length > 0) {
          await tx.payment.updateMany({
            where: {
              orderId: id,
              status: PaymentStatus.COMPLETED,
            },
            data: {
              status: PaymentStatus.REFUNDED,
            },
          });
        }

        const relevantPayments =
          completedPayments.length > 0 ? completedPayments : payments;
        cardRefundRequired = relevantPayments.some(
          (payment) =>
            payment.method === PaymentMethod.CREDIT_CARD ||
            payment.method === PaymentMethod.DEBIT_CARD,
        );
        const refundMethod =
          relevantPayments[0]?.method ?? PaymentMethod.OTHER;

        if (refundedAmount > 0) {
          await createRefundExpenseTransaction(tx, {
            orderId: order.id,
            orderNumber: order.orderNumber,
            amount: refundedAmount,
            paymentMethod: refundMethod,
            reference: order.orderNumber,
            notes: reason
              ? `Sipariş iptali: ${reason}`
              : 'Sipariş iptali iadesi',
            userId,
          });
        }

        refundMessage = cardRefundRequired
          ? 'Sipariş iptal edildi ve ödeme iade olarak kaydedildi. Kart ödemesinin gerçek iadesi ödeme sağlayıcı panelinden yapılmalıdır.'
          : 'Sipariş iptal edildi ve ödeme iade olarak kaydedildi.';
      }

      // Sipariş edilen miktar - tamamlanmış iadelerde zaten iade edilmiş miktar
      const orderedByVariant = new Map<string, number>();
      for (const item of order.items) {
        orderedByVariant.set(
          item.variantId,
          (orderedByVariant.get(item.variantId) || 0) + item.quantity,
        );
      }

      const returnedByVariant = new Map<string, number>();
      for (const ret of order.returns) {
        for (const item of ret.items) {
          returnedByVariant.set(
            item.variantId,
            (returnedByVariant.get(item.variantId) || 0) + item.quantity,
          );
        }
      }

      for (const [variantId, orderedQty] of orderedByVariant.entries()) {
        const alreadyReturned = returnedByVariant.get(variantId) || 0;
        const restockQty = Math.max(0, orderedQty - alreadyReturned);
        if (restockQty > 0) {
          await tx.variant.update({
            where: { id: variantId },
            data: { stock: { increment: restockQty } },
          });
        }
      }

      // Kupon kullanımını geri bırak (0'ın altına düşmez)
      if (order.couponCode) {
        await tx.coupon.updateMany({
          where: {
            code: order.couponCode.toUpperCase(),
            usageCount: { gt: 0 },
          },
          data: { usageCount: { decrement: 1 } },
        });
      }

      return {
        ...order,
        status: OrderStatus.CANCELLED,
        ...(isPaidOrder ? { paymentStatus: PaymentStatus.REFUNDED } : {}),
        notes: nextNotes,
        ...(isPaidOrder
          ? {
              refundedAmount,
              cardRefundRequired,
              message: refundMessage,
            }
          : {}),
      };
    });

    this.logger.log(
      `Sipariş iptal edildi: ${updatedOrder.orderNumber} (user=${userId})`,
    );

    return updatedOrder;
  }

  private getOriginalPayment<
    T extends {
      id?: string;
      method: PaymentMethod;
      status?: PaymentStatus;
      amount?: Prisma.Decimal | number | string;
      createdAt?: Date | string;
    },
  >(payments?: T[]): T | undefined {
    if (!payments || payments.length === 0) {
      return undefined;
    }

    const withTimestamps = payments.filter(
      (payment) =>
        payment.createdAt !== undefined && payment.createdAt !== null,
    );
    if (withTimestamps.length === payments.length) {
      return [...payments].sort(
        (a, b) =>
          new Date(a.createdAt!).getTime() - new Date(b.createdAt!).getTime(),
      )[0];
    }

    return payments[0];
  }

  private isCashOnDeliveryOrder(order: {
    payments?: Array<{
      id?: string;
      method: PaymentMethod;
      status?: PaymentStatus;
      createdAt?: Date | string;
    }>;
  }): boolean {
    const originalPayment = this.getOriginalPayment(order.payments);
    return originalPayment?.method === PaymentMethod.CASH;
  }

  private assertOnlinePaymentSatisfiedForFulfillment(order: {
    source: OrderSource;
    shippingAddress?: Prisma.JsonValue | null;
    paymentStatus: PaymentStatus;
    paidAmount?: Prisma.Decimal | number | string | null;
    totalAmount?: Prisma.Decimal | number | string | null;
    payments?: Array<{
      id?: string;
      method: PaymentMethod;
      status?: PaymentStatus;
      createdAt?: Date | string;
    }>;
  }): void {
    const isOnlineOrder =
      order.source === OrderSource.ONLINE ||
      (order.source === OrderSource.POS && Boolean(order.shippingAddress));

    if (!isOnlineOrder) {
      return;
    }

    if (this.isCashOnDeliveryOrder(order)) {
      return;
    }

    const totalCents = toCents(Number(order.totalAmount ?? 0));
    const paidCents = toCents(Number(order.paidAmount ?? 0));
    const isPaidInFull =
      order.paymentStatus === PaymentStatus.COMPLETED ||
      (totalCents > 0 && paidCents >= totalCents);

    if (!isPaidInFull) {
      throw new BadRequestException(
        'Online siparişler ödeme tamamlanmadan kargoya verilemez veya teslim edildi olarak işaretlenemez (kapıda ödeme hariç)',
      );
    }
  }

  /**
   * Siparişe ödeme ekle (satır kilidi ve kuruş bazlı atomik işlem)
   */
  async addPayment(orderId: string, paymentDto: AddPaymentDto, userId: string) {
    const amountCents = toCents(Number(paymentDto.amount));
    if (!Number.isFinite(Number(paymentDto.amount)) || amountCents <= 0) {
      throw new BadRequestException('Ödeme tutarı 0 TL’den büyük olmalıdır');
    }

    const { payment, orderNumber, normalizedAmount } =
      await this.prisma.$transaction(async (tx) => {
        await lockOrderRow(tx, orderId);

        const order = await tx.order.findUnique({
          where: { id: orderId },
          include: {
            payments: {
              orderBy: { createdAt: 'asc' },
            },
          },
        });

        if (!order) {
          throw new NotFoundException('Sipariş bulunamadı');
        }

        if (
          order.status === OrderStatus.CANCELLED ||
          order.status === OrderStatus.RETURNED
        ) {
          throw new BadRequestException(
            'İptal edilmiş veya iade edilmiş siparişlere ödeme eklenemez',
          );
        }

        const totalCents = toCents(Number(order.totalAmount ?? 0));
        const completedPaidCents = (order.payments ?? [])
          .filter((p) => p.status === PaymentStatus.COMPLETED)
          .reduce((sum, p) => sum + toCents(Number(p.amount ?? 0)), 0);
        const remainingCents = Math.max(0, totalCents - completedPaidCents);

        if (amountCents > remainingCents) {
          throw new BadRequestException(
            `Ödeme tutarı kalan borçtan fazla olamaz. Kalan: ${fromCents(remainingCents).toFixed(2)} TL`,
          );
        }

        const normalizedAmount = fromCents(amountCents);
        const orderPayments = order.payments ?? [];
        const originalPayment = this.getOriginalPayment(orderPayments);
        const canSettleOriginalPending = Boolean(
          originalPayment?.id &&
            originalPayment.status === PaymentStatus.PENDING &&
            toCents(Number(originalPayment.amount ?? 0)) === amountCents,
        );

        const settledPayment = canSettleOriginalPending
          ? await tx.payment.update({
              where: { id: originalPayment!.id },
              data: {
                method: paymentDto.method,
                amount: normalizedAmount,
                status: PaymentStatus.COMPLETED,
                ...(paymentDto.note !== undefined
                  ? { notes: paymentDto.note }
                  : {}),
              },
            })
          : await tx.payment.create({
              data: {
                orderId,
                method: paymentDto.method,
                amount: normalizedAmount,
                status: PaymentStatus.COMPLETED,
                notes: paymentDto.note,
              },
            });

        const newTotalPaidCents = completedPaidCents + amountCents;
        const newTotalPaid = fromCents(newTotalPaidCents);
        const isFullyPaid = newTotalPaidCents >= totalCents;
        const paymentStatus = isFullyPaid
          ? PaymentStatus.COMPLETED
          : PaymentStatus.PARTIAL;

        if (isFullyPaid) {
          const remainingPendingIds = orderPayments
            .filter(
              (p) =>
                p.status === PaymentStatus.PENDING &&
                p.id !== settledPayment.id,
            )
            .map((p) => p.id);

          if (remainingPendingIds.length > 0) {
            await tx.payment.updateMany({
              where: {
                orderId,
                id: { in: remainingPendingIds },
                status: PaymentStatus.PENDING,
              },
              data: {
                status: PaymentStatus.FAILED,
                notes:
                  'Sipariş tamamen ödendiği için bekleyen ödeme kaydı geçersiz kılındı',
              },
            });
          }
        }

        await tx.order.update({
          where: { id: orderId },
          data: {
            paymentStatus,
            paidAmount: newTotalPaid,
          },
        });

        return {
          payment: settledPayment,
          orderNumber: order.orderNumber,
          normalizedAmount,
        };
      });

    this.logger.log(
      `Ödeme eklendi: ${orderNumber} - ${normalizedAmount.toFixed(2)} TL (user=${userId})`,
    );

    return payment;
  }

  /**
   * Benzersiz sipariş numarası oluştur
   */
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

  /**
   * Benzersiz fiş/barkod değeri oluştur (bkz. helpers.util.ts
   * generateOrderBarcodeValue — orderNumber'dan bağımsız, ayrı bir alan)
   */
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
