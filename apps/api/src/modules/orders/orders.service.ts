import { getBusinessTimezone } from '../../common/utils';
import { ConfigService } from '@nestjs/config';
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Logger,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  ALLOWED_ORDER_SORT_FIELDS,
  CreateOrderDto,
  UpdateOrderStatusDto,
  OrderQueryDto,
  AddPaymentDto,
} from './dto';
import {
  DEFAULT_TAX_RATE,
  allocateOrderVat,
  getPaginationParams,
  createPaginatedResult,
  generateOrderNumber,
  generateOrderBarcodeValue,
  getConfiguredTaxRate,
  resolveCatalogUnitPrice,
  assertDiscountPermission,
  calculateValidatedOrderLine,
  calculateValidatedOrderTotal,
  createRefundPayment,
  toBusinessDayRange,
  findActivePosSessionId,
  fromCents,
  buildOrderDeliveredAtPatch,
  lockOrderRow,
  toCents,
} from '../../common/utils';
import {
  OrderSource,
  OrderStatus,
  PaymentAttemptStatus,
  PaymentKind,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  ReturnStatus,
} from '@prisma/client';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { CargoService } from '../cargo/cargo.service';
import { EmailService } from '../email/email.service';
import { TaxSettingsService } from '../settings/tax-settings.service';
import { PaymentService } from '../payment/payment.service';
import {
  ADMIN_PAYMENT_ATTEMPT_SELECT,
  serializeAdminPaymentAttempt,
} from '../payment/payment.types';
import { NOT_DELETED } from '../products/products.constants';
import {
  SETTLED_PAYMENT_ATTEMPT_STATUSES,
  UNPAID_ORDER_CANCEL_CONFIG,
  UnpaidOrderCancelOptions,
  UnpaidOrderCancelResult,
} from './order-unpaid-cancel.types';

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
    @Optional()
    private readonly taxSettingsService?: TaxSettingsService,
    @Optional()
    private readonly paymentService?: PaymentService,
    @Optional()
    private readonly auditLogsService?: AuditLogsService,
    @Optional()
    private readonly configService?: ConfigService,
  ) {}

  private get businessTimezone(): string {
    return getBusinessTimezone(this.configService);
  }

  private formatOrderNoteTimestamp(date: Date): string {
    return date.toLocaleString('tr-TR', { timeZone: this.businessTimezone });
  }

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
          ? `${order.notes}\n[${this.formatOrderNoteTimestamp(new Date())}] Sipariş kargoya verildi: ${cargoProvider} - ${cargoTrackingCode}`
          : `[${this.formatOrderNoteTimestamp(new Date())}] Sipariş kargoya verildi: ${cargoProvider} - ${cargoTrackingCode}`,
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
      where.createdAt = toBusinessDayRange(
        query.startDate,
        query.endDate,
        this.businessTimezone,
      );
    }

    // Sıralama (beyaz liste doğrulaması)
    const allowedSortFields = new Set<string>(ALLOWED_ORDER_SORT_FIELDS);
    if (query.sortBy && !allowedSortFields.has(query.sortBy)) {
      throw new BadRequestException(
        'Geçersiz sıralama alanı. İzin verilenler: createdAt, totalAmount, orderNumber, status',
      );
    }
    const sortField = query.sortBy || 'createdAt';
    const sortDirection: 'asc' | 'desc' =
      query.sortOrder === 'asc' ? 'asc' : 'desc';
    const orderBy: Prisma.OrderOrderByWithRelationInput = {
      [sortField]: sortDirection,
    };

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
        paymentAttempts: {
          orderBy: { createdAt: 'desc' },
          select: ADMIN_PAYMENT_ATTEMPT_SELECT,
        },
      },
    });

    if (!order) {
      throw new NotFoundException('Sipariş bulunamadı');
    }

    return {
      ...order,
      shippingTaxAmount: Number(order.shippingTaxAmount ?? 0),
      paymentAttempts: (order.paymentAttempts ?? []).map(
        serializeAdminPaymentAttempt,
      ),
    };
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

    const currentTaxRate = await this.getCurrentTaxRate();

    const order = await this.prisma.$transaction(async (tx) => {
      // Sipariş numarası oluştur
      const orderNumber = await this.generateUniqueOrderNumber(tx);
      const barcodeValue = await this.generateUniqueBarcodeValue(tx);

      // Stok kontrolü ve sunucu taraflı toplam hesaplama
      let subtotalCents = 0;
      const lineTotalCentsList: number[] = [];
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
          createOrderDto.discountAmount ?? 0,
        );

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
          taxRate: vatAllocation.taxRate,
          taxAmount: vatAllocation.orderTaxAmount,
          notes: createOrderDto.notes,
          status: OrderStatus.PENDING,
          paymentStatus: PaymentStatus.PENDING,
          items: {
            create: orderItemsWithVat,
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
        ? `${order.notes || ''}\n[${this.formatOrderNoteTimestamp(new Date())}] ${updateStatusDto.note}`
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

      const deliveredAtPatch =
        nextStatus === OrderStatus.DELIVERED
          ? buildOrderDeliveredAtPatch(order.deliveredAt)
          : {};

      const orderUpdateData: Prisma.OrderUpdateManyMutationInput = {
        status: nextStatus,
        notes: nextNotes,
        ...deliveredAtPatch,
        ...(shouldSettleCodPayment
          ? {
              paymentStatus: PaymentStatus.COMPLETED,
              paidAmount: fromCents(totalCents),
              reservationExpiresAt: null,
            }
          : {}),
      };

      const updateResult = await tx.order.updateMany({
        where: {
          id,
          status: expectedCurrentStatus,
        },
        data: orderUpdateData,
      });

      if (updateResult.count !== 1) {
        throw new ConflictException(
          'Sipariş durumu değişti, sayfayı yenileyin',
        );
      }

      if (shouldSettleCodPayment) {
        const originalCodPayment = this.getOriginalPayment(paymentsForOrder);
        const completedPaidCents = paymentsForOrder
          .filter(
            (payment) =>
              payment.status === PaymentStatus.COMPLETED &&
              payment.kind !== PaymentKind.REFUND,
          )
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
                kind: PaymentKind.CHARGE,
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
        ...deliveredAtPatch,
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

  private computeCancelPaymentBreakdown(order: {
    paidAmount?: any;
    payments?: Array<{
      id?: string;
      method: PaymentMethod;
      kind?: PaymentKind;
      status: PaymentStatus;
      amount?: any;
      providerPaymentId?: string | null;
      attemptId?: string | null;
      provider?: string | null;
    }>;
  }) {
    const payments = order.payments ?? [];
    const completedChargePayments = payments.filter(
      (payment) =>
        payment.status === PaymentStatus.COMPLETED &&
        payment.kind !== PaymentKind.REFUND,
    );
    const completedRefundPayments = payments.filter(
      (payment) =>
        payment.status === PaymentStatus.COMPLETED &&
        payment.kind === PaymentKind.REFUND,
    );
    const orderPaidCents = toCents(Number(order.paidAmount ?? 0));
    const completedChargeCents = completedChargePayments.reduce(
      (sum, payment) => sum + toCents(Number(payment.amount ?? 0)),
      0,
    );
    const alreadyRefundedCents = completedRefundPayments.reduce(
      (sum, payment) => sum + toCents(Number(payment.amount ?? 0)),
      0,
    );
    const totalChargedCents =
      orderPaidCents > 0 ? orderPaidCents : completedChargeCents;
    const refundAmountCents = Math.max(
      0,
      totalChargedCents - alreadyRefundedCents,
    );
    const isPaidOrder =
      totalChargedCents > 0 || completedChargePayments.length > 0;

    const relevantPayments =
      completedChargePayments.length > 0
        ? completedChargePayments
        : payments.filter((p) => p.kind !== PaymentKind.REFUND);

    const chargedByMethodCents = new Map<PaymentMethod, number>();
    for (const payment of completedChargePayments) {
      const cents = toCents(Number(payment.amount ?? 0));
      if (cents <= 0) continue;
      chargedByMethodCents.set(
        payment.method,
        (chargedByMethodCents.get(payment.method) ?? 0) + cents,
      );
    }

    const refundedByMethodCents = new Map<PaymentMethod, number>();
    for (const payment of completedRefundPayments) {
      const cents = toCents(Number(payment.amount ?? 0));
      if (cents <= 0) continue;
      refundedByMethodCents.set(
        payment.method,
        (refundedByMethodCents.get(payment.method) ?? 0) + cents,
      );
    }

    const refundAllocations: Array<{
      method: PaymentMethod;
      amountCents: number;
    }> = [];
    let remainingOrderRefundCents = refundAmountCents;

    if (chargedByMethodCents.size > 0) {
      for (const [method, chargedCents] of chargedByMethodCents.entries()) {
        if (remainingOrderRefundCents <= 0) break;
        const priorRefundCents = refundedByMethodCents.get(method) ?? 0;
        const methodRemainingCents = Math.max(
          0,
          chargedCents - priorRefundCents,
        );
        const allocatedCents = Math.min(
          methodRemainingCents,
          remainingOrderRefundCents,
        );
        if (allocatedCents > 0) {
          refundAllocations.push({ method, amountCents: allocatedCents });
          remainingOrderRefundCents -= allocatedCents;
        }
      }
    } else if (remainingOrderRefundCents > 0) {
      const fallbackMethod = relevantPayments[0]?.method ?? PaymentMethod.OTHER;
      refundAllocations.push({
        method: fallbackMethod,
        amountCents: remainingOrderRefundCents,
      });
    }

    const providerCreditCardCharges = completedChargePayments.filter(
      (payment) =>
        payment.method === PaymentMethod.CREDIT_CARD &&
        typeof payment.providerPaymentId === 'string' &&
        payment.providerPaymentId.trim().length > 0,
    );

    const creditCardRefundAllocationCents =
      refundAllocations.find(
        (alloc) => alloc.method === PaymentMethod.CREDIT_CARD,
      )?.amountCents ?? 0;

    return {
      isPaidOrder,
      refundAmountCents,
      refundAllocations,
      relevantPayments,
      providerCreditCardCharges,
      creditCardRefundAllocationCents,
    };
  }

  private assertCancellableOrder(
    order: {
      status: OrderStatus;
    } | null,
    isPaidOrder: boolean,
    userRole?: string,
  ): asserts order is { status: OrderStatus } {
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

    if (
      isPaidOrder &&
      (!userRole || !CANCEL_PAID_ORDER_ROLES.has(userRole.toLowerCase()))
    ) {
      throw new ForbiddenException(
        'Ödenmiş siparişleri yalnızca yönetici veya mağaza müdürü iptal edebilir',
      );
    }
  }

  /**
   * Sipariş iptal et (atomik durum geçişi, kart sağlayıcı iadesi, iade edilen miktar düşülerek stok iadesi ve kupon serbest bırakma)
   */
  async cancel(
    id: string,
    reason: string,
    userId: string,
    userRole?: string,
    options?: { providerRefundConfirmed?: boolean },
  ) {
    const providerRefundConfirmed = Boolean(options?.providerRefundConfirmed);
    if (providerRefundConfirmed && userRole?.toLowerCase() !== 'admin') {
      throw new ForbiddenException(
        'Sağlayıcı iadesi doğrulaması yalnızca admin rolü tarafından yapılabilir',
      );
    }

    if (providerRefundConfirmed && !this.paymentService) {
      throw new BadRequestException(
        'Ödeme sağlayıcısı servisi kullanılamıyor; iade doğrulaması yapılamadı',
      );
    }

    let providerRefundedCardCents = 0;
    const providerRefundRefs: string[] = [];
    const providerRefundAttemptIds: string[] = [];
    const confirmedManualRefunds: Array<{
      attemptId: string;
      providerPaymentId: string;
      amountCents: number;
    }> = [];

    if (this.paymentService) {
      const preOrder = await this.prisma.order.findUnique({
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

      const preBreakdown = preOrder
        ? this.computeCancelPaymentBreakdown(preOrder)
        : null;
      this.assertCancellableOrder(
        preOrder,
        Boolean(preBreakdown?.isPaidOrder),
        userRole,
      );

      const hasProviderCardRefund = Boolean(
        preBreakdown &&
          preBreakdown.isPaidOrder &&
          preBreakdown.creditCardRefundAllocationCents > 0 &&
          preBreakdown.providerCreditCardCharges.length > 0,
      );

      if (providerRefundConfirmed && !hasProviderCardRefund) {
        throw new BadRequestException(
          'Sağlayıcı iade doğrulaması yalnızca REFUND_REQUIRED durumundaki kart ödemeleri için yapılabilir',
        );
      }

      if (hasProviderCardRefund && preBreakdown) {
        let remainingCardCents = preBreakdown.creditCardRefundAllocationCents;

        for (const cardPayment of preBreakdown.providerCreditCardCharges) {
          if (remainingCardCents <= 0) {
            break;
          }
          const chargeCents = toCents(Number(cardPayment.amount ?? 0));
          const targetRefundCents = Math.min(chargeCents, remainingCardCents);
          if (targetRefundCents <= 0) {
            continue;
          }

          if (cardPayment.attemptId) {
            providerRefundAttemptIds.push(cardPayment.attemptId);
          }

          if (providerRefundConfirmed) {
            const manualConfirmation =
              await this.paymentService.confirmManualProviderRefund({
                orderId: preOrder.id,
                providerPaymentId: cardPayment.providerPaymentId!.trim(),
                attemptId: cardPayment.attemptId ?? null,
                userId,
              });

            providerRefundedCardCents += targetRefundCents;
            remainingCardCents -= targetRefundCents;
            if (manualConfirmation.providerRefId) {
              providerRefundRefs.push(manualConfirmation.providerRefId);
            }
            if (
              manualConfirmation.attemptId &&
              !providerRefundAttemptIds.includes(manualConfirmation.attemptId)
            ) {
              providerRefundAttemptIds.push(manualConfirmation.attemptId);
            }
            confirmedManualRefunds.push({
              attemptId: manualConfirmation.attemptId,
              providerPaymentId: cardPayment.providerPaymentId!.trim(),
              amountCents: targetRefundCents,
            });
            continue;
          }

          const providerRefund =
            await this.paymentService.refundOrderCardPayment({
              orderId: preOrder.id,
              providerPaymentId: cardPayment.providerPaymentId!.trim(),
              attemptId: cardPayment.attemptId ?? null,
              provider: cardPayment.provider ?? null,
              amount: fromCents(targetRefundCents),
              isPartial: targetRefundCents < chargeCents,
            });

          if (providerRefund.status === 'UNKNOWN') {
            this.logger.error(
              `Admin iptalinde sağlayıcı kart iade sonucu belirsiz (orderId=${preOrder.id}, providerPaymentId=${cardPayment.providerPaymentId}): ${providerRefund.errorMessage || 'Zaman aşımı'}`,
            );
            throw new BadRequestException(
              "İade sonucu belirsiz, ödeme sağlayıcı panelinden kontrol edip 'iade doğrulandı' ile iptal edebilirsiniz",
            );
          }

          if (providerRefund.status !== 'SUCCESS') {
            this.logger.error(
              `Admin iptalinde sağlayıcı kart iadesi başarısız oldu (orderId=${preOrder.id}, providerPaymentId=${cardPayment.providerPaymentId}): ${providerRefund.errorMessage || 'Bilinmeyen hata'}`,
            );
            throw new BadRequestException(
              providerRefund.errorMessage
                ? `Kart ödemesi sağlayıcıda iade edilemedi: ${providerRefund.errorMessage}`
                : 'Kart ödemesi sağlayıcıda iade edilemedi; sipariş iptal edilmedi',
            );
          }

          providerRefundedCardCents += targetRefundCents;
          remainingCardCents -= targetRefundCents;
          if (providerRefund.providerRefId) {
            providerRefundRefs.push(providerRefund.providerRefId);
          }
        }

        if (providerRefundConfirmed && confirmedManualRefunds.length > 0) {
          const auditPayload = {
            userId,
            action: 'MANUAL_PROVIDER_REFUND_CONFIRMED',
            resource: 'Order',
            resourceId: preOrder.id,
            oldData: {
              orderStatus: preOrder.status,
              paymentStatus: preOrder.paymentStatus,
              attemptStatus: PaymentAttemptStatus.REFUND_REQUIRED,
              attemptIds: confirmedManualRefunds.map((item) => item.attemptId),
            },
            newData: {
              attemptStatus: PaymentAttemptStatus.REFUNDED,
              providerRefundConfirmed: true,
              providerRefundRefs,
              refundedCardAmount: fromCents(providerRefundedCardCents),
              reason: reason || null,
              note: `İade iyzico panelinde yönetici tarafından doğrulandı (${userId})`,
            },
          };

          if (this.auditLogsService) {
            await this.auditLogsService.log(auditPayload);
          } else if (typeof this.prisma.auditLog?.create === 'function') {
            try {
              await this.prisma.auditLog.create({
                data: {
                  userId: auditPayload.userId,
                  action: auditPayload.action,
                  resource: auditPayload.resource,
                  resourceId: auditPayload.resourceId,
                  oldData: auditPayload.oldData,
                  newData: auditPayload.newData,
                },
              });
            } catch (auditErr: unknown) {
              this.logger.error(
                `Manuel sağlayıcı iade doğrulaması için audit log yazılamadı (orderId=${preOrder.id}, userId=${userId}): ${auditErr instanceof Error ? auditErr.message : String(auditErr)}`,
              );
            }
          }
        }
      }
    }

    let updatedOrder;
    try {
      updatedOrder = await this.prisma.$transaction(async (tx) => {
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

        const breakdown = order
          ? this.computeCancelPaymentBreakdown(order)
          : null;
        this.assertCancellableOrder(
          order,
          Boolean(breakdown?.isPaidOrder),
          userRole,
        );

        const {
          isPaidOrder,
          refundAmountCents,
          refundAllocations,
          relevantPayments,
          providerCreditCardCharges,
          creditCardRefundAllocationCents,
        } = breakdown!;

        if (
          !this.paymentService &&
          isPaidOrder &&
          creditCardRefundAllocationCents > 0 &&
          providerCreditCardCharges.length > 0
        ) {
          throw new BadRequestException(
            'Ödeme sağlayıcısı servisi kullanılamıyor; kart ödemesi iade edilemedi',
          );
        }

        const nextNotes = `${order.notes || ''}\n[İPTAL - ${this.formatOrderNoteTimestamp(new Date())}] ${reason || 'Belirtilmedi'}`;

        const cancelResult = await tx.order.updateMany({
          where: {
            id,
            status: { in: [...CANCELLABLE_ORDER_STATUSES] },
          },
          data: {
            status: OrderStatus.CANCELLED,
            reservationExpiresAt: null,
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
        let refundedAmount = fromCents(refundAmountCents);

        if (isPaidOrder) {
          const allocatedTotalCents = refundAllocations.reduce(
            (sum, alloc) => sum + alloc.amountCents,
            0,
          );
          refundedAmount = fromCents(allocatedTotalCents);

          const hasDebitCardRefund = refundAllocations.some(
            (alloc) => alloc.method === PaymentMethod.DEBIT_CARD,
          );
          const hasUncoveredCreditCardRefund =
            creditCardRefundAllocationCents > providerRefundedCardCents;
          const legacyCardFallback =
            refundAllocations.length === 0 &&
            relevantPayments.some(
              (payment) =>
                payment.method === PaymentMethod.CREDIT_CARD ||
                payment.method === PaymentMethod.DEBIT_CARD,
            ) &&
            providerRefundedCardCents === 0;

          cardRefundRequired =
            hasDebitCardRefund ||
            hasUncoveredCreditCardRefund ||
            legacyCardFallback;

          const needsCashSession = refundAllocations.some(
            (alloc) => alloc.method === PaymentMethod.CASH,
          );
          const activePosSessionId = needsCashSession
            ? await findActivePosSessionId(tx, userId)
            : null;

          for (const allocation of refundAllocations) {
            const baseNotes = reason
              ? `Sipariş iptali (${order.orderNumber}): ${reason}`
              : `Sipariş iptali iadesi (${order.orderNumber})`;
            const notes =
              allocation.method === PaymentMethod.CREDIT_CARD &&
              providerRefundRefs.length > 0
                ? `${baseNotes} [Sağlayıcı iade ref: ${providerRefundRefs.join(',')}]`
                : baseNotes;

            await createRefundPayment(tx, {
              orderId: order.id,
              amount: fromCents(allocation.amountCents),
              method: allocation.method,
              reference: `cancel:${order.id}:${allocation.method}`,
              notes,
              posSessionId:
                allocation.method === PaymentMethod.CASH
                  ? activePosSessionId
                  : null,
            });
          }

          refundMessage = cardRefundRequired
            ? 'Sipariş iptal edildi ve ödeme iade olarak kaydedildi. Kart ödemesinin gerçek iadesi ödeme sağlayıcı panelinden yapılmalıdır.'
            : providerRefundedCardCents > 0
              ? 'Sipariş iptal edildi ve kart ödemesi ödeme sağlayıcı üzerinden iade edildi.'
              : 'Sipariş iptal edildi ve ödeme iade olarak kaydedildi.';
        }

        await this.restockOrderItems(tx, order);
        await this.releaseOrderCoupon(tx, order.couponCode);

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
    } catch (error: unknown) {
      if (providerRefundedCardCents > 0) {
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        this.logger.error(
          `SAĞLAYICIDA İADE EDİLDİ, SİPARİŞ İPTAL EDİLEMEDİ (orderId=${id}, userId=${userId}, attemptId=${providerRefundAttemptIds.join(',') || 'yok'}, refundedCardCents=${providerRefundedCardCents}, refs=${providerRefundRefs.join(',') || 'yok'}, error=${errorMessage})`,
        );
      }
      throw error;
    }

    this.logger.log(
      `Sipariş iptal edildi: ${updatedOrder.orderNumber} (user=${userId})`,
    );

    return updatedOrder;
  }

  /**
   * Ödeme süresi (rezervasyon) dolmuş ödenmemiş PENDING siparişi atomik olarak iptal eder.
   * Çoklu API örneği (instance) altında güvenlidir: yalnızca koşullu updateMany count === 1
   * döndürdüğünde stok iadesi ve kupon serbest bırakma uygulanır.
   */
  async cancelUnpaidExpired(orderId: string): Promise<boolean> {
    const result = await this.cancelUnpaidPendingOrder(orderId, {
      trigger: 'RESERVATION_EXPIRED',
    });
    return result.outcome === 'CANCELLED';
  }

  /**
   * Ödenmemiş PENDING siparişi iptal eden TEK ortak akış (rezervasyon süresi dolumu +
   * müşteri iptali). Sipariş satırı kilitlenir (lockOrderRow); durum ve ödeme bilgisi
   * kilit altında yeniden okunur, böylece webhook/ödeme onayıyla yarış güvenli olur.
   * Yalnızca koşullu updateMany count === 1 döndüğünde stok iadesi, kupon kullanım
   * geri alma ve ödeme/deneme kapatma uygulanır; ardından denetim kaydı yazılır.
   */
  async cancelUnpaidPendingOrder(
    orderId: string,
    options: UnpaidOrderCancelOptions,
  ): Promise<UnpaidOrderCancelResult> {
    const config = UNPAID_ORDER_CANCEL_CONFIG[options.trigger];

    const result = await this.prisma.$transaction(
      async (tx): Promise<UnpaidOrderCancelResult> => {
        await lockOrderRow(tx, orderId);

        const order = await tx.order.findUnique({
          where: { id: orderId },
          include: {
            items: true,
            payments: true,
            paymentAttempts: { select: { id: true, status: true } },
            returns: {
              where: { status: ReturnStatus.COMPLETED },
              include: { items: true },
            },
          },
        });

        if (
          !order ||
          (options.customerId && order.customerId !== options.customerId)
        ) {
          return { outcome: 'NOT_FOUND' };
        }

        if (order.status === OrderStatus.CANCELLED) {
          return {
            outcome: 'ALREADY_CANCELLED',
            orderNumber: order.orderNumber,
          };
        }

        const chargePayments = order.payments.filter(
          (payment) => payment.kind === PaymentKind.CHARGE,
        );
        const hasSettledPayment =
          order.paymentStatus !== PaymentStatus.PENDING ||
          chargePayments.some(
            (payment) => payment.status === PaymentStatus.COMPLETED,
          ) ||
          order.paymentAttempts.some((attempt) =>
            SETTLED_PAYMENT_ATTEMPT_STATUSES.has(attempt.status),
          );

        if (hasSettledPayment) {
          return { outcome: 'PAYMENT_IN_PROGRESS' };
        }

        if (order.status !== OrderStatus.PENDING) {
          return { outcome: 'NOT_CANCELLABLE' };
        }

        if (
          config.requireCardPayment &&
          !chargePayments.some(
            (payment) =>
              payment.method === PaymentMethod.CREDIT_CARD ||
              payment.method === PaymentMethod.DEBIT_CARD,
          )
        ) {
          return { outcome: 'NOT_CANCELLABLE' };
        }

        const hasOpenAttempt = order.paymentAttempts.some(
          (attempt) => attempt.status === PaymentAttemptStatus.INITIALIZED,
        );
        // Açık (INITIALIZED) ödeme denemesi varsa (ör. sağlayıcı sorgusu pending döndüyse)
        // otomatik akış bu turda iptal etmez.
        if (hasOpenAttempt && config.skipWhenOpenAttempt) {
          return { outcome: 'SKIPPED' };
        }

        const now = new Date();
        const nextNotes = `${order.notes ? `${order.notes}\n` : ''}[${config.noteLabel} - ${this.formatOrderNoteTimestamp(now)}] ${config.noteText}`;

        const cancelResult = await tx.order.updateMany({
          where: {
            id: orderId,
            status: OrderStatus.PENDING,
            paymentStatus: PaymentStatus.PENDING,
            ...(config.requireExpiredReservation
              ? { reservationExpiresAt: { lt: now } }
              : {}),
          },
          data: {
            status: OrderStatus.CANCELLED,
            reservationExpiresAt: null,
            notes: nextNotes,
          },
        });

        if (cancelResult.count !== 1) {
          // Eşzamanlı ödeme onayı/iptal kazandı: müşteri akışında ödeme işleniyor sayılır.
          return {
            outcome: config.requireExpiredReservation
              ? 'SKIPPED'
              : 'PAYMENT_IN_PROGRESS',
          };
        }

        await tx.payment.updateMany({
          where: {
            orderId,
            status: PaymentStatus.PENDING,
            kind: PaymentKind.CHARGE,
          },
          data: {
            status: PaymentStatus.FAILED,
            notes: config.paymentNote,
          },
        });

        if (hasOpenAttempt) {
          // Açık deneme CANCELLED yerine EXPIRED olarak kapatılır (süre dolumu/mutabakat akışıyla tutarlı):
          // PaymentService içinde CANCELLED = "tahsil edildi ve sağlayıcıda iptal/iade edildi" anlamına gelir;
          // EXPIRED ise CLAIMABLE_ATTEMPT_STATUSES içinde olduğundan geç gelen başarılı callback/webhook
          // denemeyi devralıp otomatik cancelPayment -> iade -> manuel iade akışını çalıştırabilir.
          await tx.paymentAttempt.updateMany({
            where: { orderId, status: PaymentAttemptStatus.INITIALIZED },
            data: { status: PaymentAttemptStatus.EXPIRED },
          });
        }

        await this.restockOrderItems(tx, order);
        await this.releaseOrderCoupon(tx, order.couponCode);

        return { outcome: 'CANCELLED', orderNumber: order.orderNumber };
      },
    );

    if (result.outcome === 'CANCELLED') {
      this.logger.log(`${config.logMessage}: ${result.orderNumber}`);
      await this.auditLogsService?.log({
        action: config.auditAction,
        resource: 'Order',
        resourceId: orderId,
        oldData: {
          orderStatus: OrderStatus.PENDING,
          paymentStatus: PaymentStatus.PENDING,
        },
        newData: {
          orderStatus: OrderStatus.CANCELLED,
          trigger: options.trigger,
          ...(options.customerId ? { customerId: options.customerId } : {}),
        },
      });
    }

    return result;
  }

  private async restockOrderItems(
    tx: Prisma.TransactionClient,
    order: {
      items: Array<{ variantId: string; quantity: number }>;
      returns?: Array<{
        items: Array<{ variantId: string; quantity: number }>;
      }>;
    },
  ): Promise<void> {
    const orderedByVariant = new Map<string, number>();
    for (const item of order.items) {
      orderedByVariant.set(
        item.variantId,
        (orderedByVariant.get(item.variantId) || 0) + item.quantity,
      );
    }

    const returnedByVariant = new Map<string, number>();
    for (const ret of order.returns ?? []) {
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
  }

  private async releaseOrderCoupon(
    tx: Prisma.TransactionClient,
    couponCode?: string | null,
  ): Promise<void> {
    if (!couponCode) {
      return;
    }

    await tx.coupon.updateMany({
      where: {
        code: couponCode.toUpperCase(),
        usageCount: { gt: 0 },
      },
      data: { usageCount: { decrement: 1 } },
    });
  }

  private getOriginalPayment<
    T extends {
      id?: string;
      method: PaymentMethod;
      kind?: PaymentKind;
      status?: PaymentStatus;
      amount?: Prisma.Decimal | number | string;
      createdAt?: Date | string;
    },
  >(payments?: T[]): T | undefined {
    if (!payments || payments.length === 0) {
      return undefined;
    }

    const chargePayments = payments.filter(
      (payment) => payment.kind !== PaymentKind.REFUND,
    );
    if (chargePayments.length === 0) {
      return undefined;
    }

    const withTimestamps = chargePayments.filter(
      (payment) =>
        payment.createdAt !== undefined && payment.createdAt !== null,
    );
    if (withTimestamps.length === chargePayments.length) {
      return [...chargePayments].sort(
        (a, b) =>
          new Date(a.createdAt!).getTime() - new Date(b.createdAt!).getTime(),
      )[0];
    }

    return chargePayments[0];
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
    if ((paymentDto.method as PaymentMethod) === PaymentMethod.STORE_CREDIT) {
      throw new BadRequestException(
        'Mağaza kredisi yalnızca değişim akışıyla kullanılabilir',
      );
    }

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
          .filter(
            (p) =>
              p.status === PaymentStatus.COMPLETED &&
              p.kind !== PaymentKind.REFUND,
          )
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

        const activePosSessionId =
          paymentDto.method === PaymentMethod.CASH
            ? await findActivePosSessionId(tx, userId)
            : null;

        const settledPayment = canSettleOriginalPending
          ? await tx.payment.update({
              where: { id: originalPayment!.id },
              data: {
                method: paymentDto.method,
                amount: normalizedAmount,
                status: PaymentStatus.COMPLETED,
                ...(activePosSessionId
                  ? { posSessionId: activePosSessionId }
                  : {}),
                ...(paymentDto.note !== undefined
                  ? { notes: paymentDto.note }
                  : {}),
              },
            })
          : await tx.payment.create({
              data: {
                orderId,
                method: paymentDto.method,
                kind: PaymentKind.CHARGE,
                amount: normalizedAmount,
                status: PaymentStatus.COMPLETED,
                ...(activePosSessionId
                  ? { posSessionId: activePosSessionId }
                  : {}),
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
                p.kind !== PaymentKind.REFUND &&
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
            ...(isFullyPaid ? { reservationExpiresAt: null } : {}),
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
