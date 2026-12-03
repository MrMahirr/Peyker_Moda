import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  OrderStatus,
  PaymentStatus,
  Prisma,
  ReturnStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  ApproveReturnDto,
  ApprovedReturnItemDto,
  CompleteReturnDto,
  CreateCustomerReturnDto,
  CreateReturnDto,
  CustomerReturnItemDto,
  RefundReturnDto,
  RejectReturnDto,
  ReturnQueryDto,
} from './dto';
import {
  createPaginatedResult,
  createRefundExpenseTransaction,
  fromCents,
  getPaginationParams,
  lockOrderRow,
  PaginatedResult,
  toCents,
} from '../../common/utils';

const productSelect = Prisma.validator<Prisma.ProductSelect>()({
  id: true,
  name: true,
  sku: true,
  images: true,
});

const variantWithProductInclude = Prisma.validator<Prisma.VariantInclude>()({
  product: { select: productSelect },
});

const returnInclude = Prisma.validator<Prisma.ReturnInclude>()({
  items: true,
  order: {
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
            include: variantWithProductInclude,
          },
        },
      },
      payments: true,
    },
  },
});

const orderForReturnInclude = Prisma.validator<Prisma.OrderInclude>()({
  customer: true,
  items: {
    include: {
      variant: {
        include: variantWithProductInclude,
      },
    },
  },
  payments: true,
  returns: {
    where: {
      status: { not: ReturnStatus.REJECTED },
    },
    include: { items: true },
  },
});

const completedReturnOrderInclude = Prisma.validator<Prisma.OrderInclude>()({
  items: true,
  returns: {
    where: { status: ReturnStatus.COMPLETED },
    include: { items: true },
  },
});

type ReturnWithRelations = Prisma.ReturnGetPayload<{
  include: typeof returnInclude;
}>;

type OrderForReturn = Prisma.OrderGetPayload<{
  include: typeof orderForReturnInclude;
}>;

type VariantWithProduct = Prisma.VariantGetPayload<{
  include: typeof variantWithProductInclude;
}>;

type HydratedReturnItem = ReturnWithRelations['items'][number] & {
  variant: VariantWithProduct | null;
};

export type HydratedReturn = Omit<ReturnWithRelations, 'items'> & {
  items: HydratedReturnItem[];
};

type ReturnLineInput = {
  orderItemId?: string;
  variantId: string;
  quantity: number;
  reason?: string;
};

type ReturnLine = {
  variantId: string;
  quantity: number;
  reason?: string;
  refundAmount: number;
};

type DbClient = Prisma.TransactionClient | PrismaService;

type ReturnCompletionOptions = {
  updatePaymentStatus: boolean;
};

type OrderReturnSummary = {
  hasReturn: boolean;
  latestStatus: ReturnStatus | null;
  returnCount: number;
  totalReturnableQuantity: number;
  totalRequestedQuantity: number;
  totalCompletedQuantity: number;
  returnableAmount: number;
  returnableItems: Array<{
    orderItemId: string;
    variantId: string;
    orderedQuantity: number;
    requestedQuantity: number;
    completedQuantity: number;
    returnableQuantity: number;
    unitRefundAmount: number;
  }>;
  returns: Array<{
    id: string;
    status: ReturnStatus;
    reason: string;
    refundAmount: number;
    createdAt: Date;
    updatedAt: Date;
    items: Array<{
      variantId: string;
      quantity: number;
      reason: string | null;
    }>;
  }>;
};

@Injectable()
export class ReturnsService {
  private readonly logger = new Logger(ReturnsService.name);

  constructor(private prisma: PrismaService) {}

  async findAll(
    query: ReturnQueryDto,
  ): Promise<PaginatedResult<HydratedReturn>> {
    const { page, limit, skip } = getPaginationParams(query);
    const where: Prisma.ReturnWhereInput = {};
    const orderWhere: Prisma.OrderWhereInput = {};

    if (query.status) {
      where.status = query.status;
    }

    if (query.dateFrom || query.dateTo) {
      where.createdAt = {};
      if (query.dateFrom) {
        where.createdAt.gte = new Date(query.dateFrom);
      }
      if (query.dateTo) {
        where.createdAt.lte = new Date(`${query.dateTo}T23:59:59.999Z`);
      }
    }

    if (query.source) {
      orderWhere.source = query.source;
    }

    if (query.orderNumber) {
      orderWhere.orderNumber = {
        contains: query.orderNumber,
        mode: 'insensitive',
      };
    }

    if (query.search) {
      orderWhere.OR = [
        { orderNumber: { contains: query.search, mode: 'insensitive' } },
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
      ];
    }

    if (query.customerId) {
      orderWhere.customerId = query.customerId;
    }

    if (Object.keys(orderWhere).length > 0) {
      where.order = { is: orderWhere };
    }

    const [returns, total] = await Promise.all([
      this.prisma.return.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: returnInclude,
      }),
      this.prisma.return.count({ where }),
    ]);

    const hydrated = await this.hydrateReturns(returns);
    return createPaginatedResult(hydrated, total, page, limit);
  }

  async findOne(id: string): Promise<HydratedReturn> {
    const ret = await this.prisma.return.findUnique({
      where: { id },
      include: returnInclude,
    });

    if (!ret) {
      throw new NotFoundException('Return request not found');
    }

    return this.hydrateReturn(ret);
  }

  async create(
    createReturnDto: CreateReturnDto,
    userId?: string,
  ): Promise<HydratedReturn> {
    const { ret, orderNumber } = await this.prisma.$transaction(async (tx) => {
      const orderRef = await tx.order.findFirst({
        where: {
          OR: [
            { id: createReturnDto.orderId },
            { orderNumber: createReturnDto.orderId },
          ],
        },
        select: { id: true },
      });

      if (!orderRef) {
        throw new NotFoundException('Order not found');
      }

      await lockOrderRow(tx, orderRef.id);

      const order = await this.getOrderForReturn(orderRef.id, tx);
      const lines = this.buildReturnLines(order, createReturnDto.items);

      if (lines.length === 0) {
        throw new BadRequestException('No returnable items found for this order');
      }

      const rawCandidateCents = lines.reduce(
        (sum, item) => sum + toCents(item.refundAmount),
        0,
      );
      const coversAllRemaining = this.coversAllRemainingReturnableUnits(
        order,
        lines,
      );
      const returnedUnits = lines.reduce((sum, item) => sum + item.quantity, 0);
      const totalOrderedUnits = order.items.reduce(
        (sum, item) => sum + item.quantity,
        0,
      );

      const refundCents = await this.resolveAndAssertRefundWithinPaidCap(
        order,
        rawCandidateCents,
        {
          client: tx,
          preloadedReturns: order.returns,
          coversAllRemaining,
          returnedUnits,
          totalOrderedUnits,
        },
      );
      const refundAmount = fromCents(refundCents);

      const created = await tx.return.create({
        data: {
          orderId: order.id,
          reason: createReturnDto.reason,
          refundAmount,
          status: ReturnStatus.PENDING,
          notes: this.appendSystemNote(
            createReturnDto.notes,
            `Created by ${userId || 'system'}`,
          ),
          items: {
            create: lines.map((item) => ({
              variantId: item.variantId,
              quantity: item.quantity,
              reason: item.reason,
            })),
          },
        },
        include: returnInclude,
      });

      return { ret: created, orderNumber: order.orderNumber };
    });

    this.logger.log(`Return created: ${ret.id} for order ${orderNumber}`);
    return this.hydrateReturn(ret);
  }

  async createCustomerReturn(
    customerId: string,
    orderId: string,
    body: CreateCustomerReturnDto,
  ): Promise<HydratedReturn> {
    const order = await this.getOrderForReturn(orderId);

    if (order.customerId !== customerId) {
      throw new NotFoundException('Order not found');
    }

    return this.create({
      orderId: order.id,
      reason: body.reason || 'Customer return request',
      notes: body.notes,
      items: this.mapCustomerReturnItems(body.items),
    });
  }

  async getOrderReturnSummary(orderId: string): Promise<OrderReturnSummary> {
    const summaries = await this.getOrderReturnSummaries([orderId]);
    return summaries.get(orderId) || this.createEmptyReturnSummary();
  }

  async getOrderReturnSummaries(
    orderIds: string[],
  ): Promise<Map<string, OrderReturnSummary>> {
    const summaries = new Map<string, OrderReturnSummary>();
    const uniqueOrderIds = Array.from(new Set(orderIds.filter(Boolean)));

    if (uniqueOrderIds.length === 0) {
      return summaries;
    }

    const orders = await this.prisma.order.findMany({
      where: { id: { in: uniqueOrderIds } },
      include: orderForReturnInclude,
    });

    for (const order of orders) {
      summaries.set(order.id, this.buildOrderReturnSummary(order));
    }

    for (const orderId of uniqueOrderIds) {
      if (!summaries.has(orderId)) {
        summaries.set(orderId, this.createEmptyReturnSummary());
      }
    }

    return summaries;
  }

  async approve(
    id: string,
    approveReturnDto: ApproveReturnDto,
    userId: string,
  ): Promise<HydratedReturn> {
    await this.prisma.$transaction(async (tx) => {
      const retRef = await this.getReturnOrThrow(id, tx);
      await lockOrderRow(tx, retRef.orderId);

      const ret = await this.getReturnOrThrow(id, tx);

      if (ret.status !== ReturnStatus.PENDING) {
        throw new BadRequestException('Only pending returns can be approved');
      }

      const approvedLines = approveReturnDto.approvedItems
        ? this.buildApprovedReturnLines(ret, approveReturnDto.approvedItems)
        : null;
      const rawCandidateCents = approvedLines
        ? approvedLines.reduce(
            (sum, item) => sum + toCents(item.refundAmount),
            0,
          )
        : toCents(Number(ret.refundAmount));

      const activeReturns = await tx.return.findMany({
        where: {
          orderId: ret.orderId,
          status: { not: ReturnStatus.REJECTED },
          id: { not: ret.id },
        },
        select: {
          id: true,
          status: true,
          refundAmount: true,
          items: {
            select: {
              variantId: true,
              quantity: true,
            },
          },
        },
      });

      const effectiveLines = approvedLines ?? ret.items;
      const coversAllRemaining = this.coversAllRemainingReturnableUnits(
        { items: ret.order.items, returns: activeReturns },
        effectiveLines,
      );
      const returnedUnits = effectiveLines.reduce(
        (sum, item) => sum + item.quantity,
        0,
      );
      const totalOrderedUnits = ret.order.items.reduce(
        (sum, item) => sum + item.quantity,
        0,
      );

      const refundCents = await this.resolveAndAssertRefundWithinPaidCap(
        ret.order,
        rawCandidateCents,
        {
          excludeReturnId: ret.id,
          client: tx,
          preloadedReturns: activeReturns,
          coversAllRemaining,
          returnedUnits,
          totalOrderedUnits,
        },
      );
      const refundAmount = fromCents(refundCents);

      const restockNote =
        approveReturnDto.restock === undefined
          ? ''
          : ` Restock requested: ${approveReturnDto.restock ? 'yes' : 'no'}.`;

      const transition = await tx.return.updateMany({
        where: {
          id,
          status: ReturnStatus.PENDING,
        },
        data: {
          status: ReturnStatus.APPROVED,
          refundAmount,
          notes: this.appendSystemNote(
            ret.notes,
            `Approved by ${userId}.${restockNote}${approveReturnDto.notes ? ` ${approveReturnDto.notes}` : ''}`,
          ),
        },
      });

      if (transition.count !== 1) {
        throw new BadRequestException(
          'İade talebi başka bir işlem tarafından güncellendi; onaylanamadı',
        );
      }

      if (approvedLines) {
        await tx.returnItem.deleteMany({ where: { returnId: id } });
        await tx.returnItem.createMany({
          data: approvedLines.map((item) => ({
            returnId: id,
            variantId: item.variantId,
            quantity: item.quantity,
            reason: item.reason,
          })),
        });
      }
    });

    return this.findOne(id);
  }

  async reject(
    id: string,
    rejectReturnDto: RejectReturnDto,
    userId: string,
  ): Promise<HydratedReturn> {
    await this.prisma.$transaction(async (tx) => {
      const retRef = await this.getReturnOrThrow(id, tx);
      await lockOrderRow(tx, retRef.orderId);

      const ret = await this.getReturnOrThrow(id, tx);

      if (ret.status === ReturnStatus.COMPLETED) {
        throw new BadRequestException('Tamamlanmış iadeler reddedilemez');
      }

      if (ret.status === ReturnStatus.REJECTED) {
        throw new BadRequestException('İade talebi zaten reddedilmiş');
      }

      const transition = await tx.return.updateMany({
        where: {
          id,
          status: { in: [ReturnStatus.PENDING, ReturnStatus.APPROVED] },
        },
        data: {
          status: ReturnStatus.REJECTED,
          notes: this.appendSystemNote(
            ret.notes,
            `Rejected by ${userId}: ${rejectReturnDto.reason}`,
          ),
        },
      });

      if (transition.count !== 1) {
        throw new BadRequestException(
          'İade talebi başka bir işlem tarafından güncellendi; reddedilemedi',
        );
      }
    });

    return this.findOne(id);
  }

  async refund(
    id: string,
    refundReturnDto: RefundReturnDto,
    userId: string,
  ): Promise<HydratedReturn> {
    const updatedId = await this.prisma.$transaction(async (tx) => {
      const retRef = await this.getReturnOrThrow(id, tx);
      await lockOrderRow(tx, retRef.orderId);

      const ret = await this.getReturnOrThrow(id, tx);

      if (ret.status !== ReturnStatus.APPROVED) {
        throw new BadRequestException('Only approved returns can be refunded');
      }

      const amount = Number(ret.refundAmount);
      if (amount <= 0) {
        throw new BadRequestException('İade tutarı geçersiz');
      }

      await this.resolveAndAssertRefundWithinPaidCap(
        ret.order,
        toCents(amount),
        {
          excludeReturnId: ret.id,
          client: tx,
          allowRoundingClamp: false,
        },
      );

      await this.completeReturnInTransaction(
        ret,
        {
          restock: refundReturnDto.restock ?? true,
          notes: refundReturnDto.notes || 'Refund completed',
        },
        userId,
        tx,
        { updatePaymentStatus: true },
      );

      await createRefundExpenseTransaction(tx, {
        orderId: ret.orderId,
        orderNumber: ret.order.orderNumber,
        amount,
        paymentMethod: refundReturnDto.method,
        reference: refundReturnDto.reference || ret.id,
        notes: refundReturnDto.notes,
        userId,
      });

      return ret.id;
    });

    return this.findOne(updatedId);
  }

  async complete(
    id: string,
    completeReturnDto: CompleteReturnDto,
    userId: string,
  ): Promise<HydratedReturn> {
    const updatedId = await this.prisma.$transaction(async (tx) => {
      const retRef = await this.getReturnOrThrow(id, tx);
      await lockOrderRow(tx, retRef.orderId);

      const ret = await this.getReturnOrThrow(id, tx);

      if (ret.status === ReturnStatus.APPROVED) {
        const amount = Number(ret.refundAmount);
        if (amount > 0) {
          await this.resolveAndAssertRefundWithinPaidCap(
            ret.order,
            toCents(amount),
            {
              excludeReturnId: ret.id,
              client: tx,
              allowRoundingClamp: false,
            },
          );
        }
      }

      await this.completeReturnInTransaction(
        ret,
        completeReturnDto,
        userId,
        tx,
        { updatePaymentStatus: false },
      );

      return ret.id;
    });

    return this.findOne(updatedId);
  }

  private async completeReturnInTransaction(
    ret: ReturnWithRelations,
    completeReturnDto: CompleteReturnDto,
    userId: string,
    tx: Prisma.TransactionClient,
    options: ReturnCompletionOptions,
  ): Promise<void> {
    if (ret.status === ReturnStatus.COMPLETED) {
      throw new BadRequestException('Return is already completed');
    }

    if (ret.status === ReturnStatus.REJECTED) {
      throw new BadRequestException('Rejected returns cannot be completed');
    }

    if (ret.status !== ReturnStatus.APPROVED) {
      throw new BadRequestException('Only approved returns can be completed');
    }

    const transition = await tx.return.updateMany({
      where: {
        id: ret.id,
        status: ReturnStatus.APPROVED,
      },
      data: {
        status: ReturnStatus.COMPLETED,
        notes: this.appendSystemNote(
          ret.notes,
          `Completed by ${userId}${completeReturnDto.notes ? `: ${completeReturnDto.notes}` : ''}`,
        ),
      },
    });

    if (transition.count !== 1) {
      throw new BadRequestException(
        'İade talebi başka bir işlem tarafından zaten tamamlandı veya güncellendi',
      );
    }

    const restock = completeReturnDto.restock ?? true;

    if (restock) {
      for (const item of ret.items) {
        await tx.variant.update({
          where: { id: item.variantId },
          data: { stock: { increment: item.quantity } },
        });
      }
    }

    await this.updateOrderAfterCompletedReturn(ret.orderId, tx, options);
  }

  private async getReturnOrThrow(
    id: string,
    client: DbClient = this.prisma,
  ): Promise<ReturnWithRelations> {
    const ret = await client.return.findUnique({
      where: { id },
      include: returnInclude,
    });

    if (!ret) {
      throw new NotFoundException('Return request not found');
    }

    return ret;
  }

  private async getOrderForReturn(
    orderId: string,
    client: DbClient = this.prisma,
  ): Promise<OrderForReturn> {
    const order = await client.order.findFirst({
      where: {
        OR: [{ id: orderId }, { orderNumber: orderId }],
      },
      include: orderForReturnInclude,
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (order.status === OrderStatus.CANCELLED) {
      throw new BadRequestException('Cancelled orders cannot be returned');
    }

    if (
      order.status !== OrderStatus.COMPLETED &&
      order.status !== OrderStatus.DELIVERED
    ) {
      throw new BadRequestException(
        'Only completed or delivered orders can be returned',
      );
    }

    return order;
  }

  private buildReturnLines(
    order: OrderForReturn,
    requestedItems: ReturnLineInput[],
  ): ReturnLine[] {
    const returnedByVariant = new Map<string, number>();
    for (const existingReturn of order.returns) {
      for (const item of existingReturn.items) {
        returnedByVariant.set(
          item.variantId,
          (returnedByVariant.get(item.variantId) || 0) + item.quantity,
        );
      }
    }

    const requestedByVariant = new Map<string, number>();
    const sourceItems: ReturnLineInput[] = requestedItems;

    return sourceItems
      .map((requested): ReturnLine | null => {
        const orderItem = requested.orderItemId
          ? order.items.find((item) => item.id === requested.orderItemId)
          : order.items.find((item) => item.variantId === requested.variantId);

        if (!orderItem) {
          throw new BadRequestException(
            `Order item not found for variant ${requested.variantId}`,
          );
        }

        if (orderItem.variantId !== requested.variantId) {
          throw new BadRequestException('Return item variant mismatch');
        }

        if (requested.orderItemId && requested.quantity > orderItem.quantity) {
          throw new BadRequestException(
            `Return quantity exceeds ordered quantity for item ${orderItem.id}`,
          );
        }

        const alreadyReturned = returnedByVariant.get(orderItem.variantId) || 0;
        const alreadyRequested =
          requestedByVariant.get(orderItem.variantId) || 0;
        const orderedQuantityForVariant = order.items
          .filter((item) => item.variantId === orderItem.variantId)
          .reduce((sum, item) => sum + item.quantity, 0);
        const available =
          orderedQuantityForVariant - alreadyReturned - alreadyRequested;

        if (requested.quantity <= 0) {
          return null;
        }

        if (requested.quantity > available) {
          throw new BadRequestException(
            `Return quantity exceeds available quantity for ${orderItem.variantId}`,
          );
        }

        requestedByVariant.set(
          orderItem.variantId,
          alreadyRequested + requested.quantity,
        );

        const lineRefundCents = this.calculateLineRefundCents(
          order,
          orderItem.variantId,
          requested.quantity,
          requested.orderItemId,
        );

        return {
          variantId: orderItem.variantId,
          quantity: requested.quantity,
          reason: requested.reason,
          refundAmount: fromCents(lineRefundCents),
        };
      })
      .filter((line): line is ReturnLine => line !== null);
  }

  private buildApprovedReturnLines(
    ret: ReturnWithRelations,
    approvedItems: ApprovedReturnItemDto[],
  ): ReturnLine[] {
    const requestedByVariant = new Map<string, number>();
    for (const item of ret.items) {
      requestedByVariant.set(
        item.variantId,
        (requestedByVariant.get(item.variantId) || 0) + item.quantity,
      );
    }

    const approvedByVariant = new Map<string, number>();

    return approvedItems.map((approved) => {
      const orderItem = approved.orderItemId
        ? ret.order.items.find((item) => item.id === approved.orderItemId)
        : ret.order.items.find((item) => item.variantId === approved.variantId);

      if (!orderItem) {
        throw new BadRequestException(
          `Order item not found for variant ${approved.variantId}`,
        );
      }

      if (orderItem.variantId !== approved.variantId) {
        throw new BadRequestException('Approved return item variant mismatch');
      }

      if (approved.orderItemId && approved.quantity > orderItem.quantity) {
        throw new BadRequestException(
          `Approved quantity exceeds ordered quantity for item ${orderItem.id}`,
        );
      }

      const requestedQuantity = requestedByVariant.get(approved.variantId) || 0;
      const alreadyApproved = approvedByVariant.get(approved.variantId) || 0;

      if (approved.quantity > requestedQuantity - alreadyApproved) {
        throw new BadRequestException(
          `Approved quantity exceeds requested quantity for ${approved.variantId}`,
        );
      }

      approvedByVariant.set(
        approved.variantId,
        alreadyApproved + approved.quantity,
      );

      const lineRefundCents = this.calculateLineRefundCents(
        ret.order,
        approved.variantId,
        approved.quantity,
        approved.orderItemId,
      );

      return {
        variantId: approved.variantId,
        quantity: approved.quantity,
        reason: approved.reason,
        refundAmount: fromCents(lineRefundCents),
      };
    });
  }

  private buildOrderReturnSummary(order: OrderForReturn): OrderReturnSummary {
    const requestedByVariant = new Map<string, number>();
    const completedByVariant = new Map<string, number>();

    for (const ret of order.returns) {
      for (const item of ret.items) {
        requestedByVariant.set(
          item.variantId,
          (requestedByVariant.get(item.variantId) || 0) + item.quantity,
        );

        if (ret.status === ReturnStatus.COMPLETED) {
          completedByVariant.set(
            item.variantId,
            (completedByVariant.get(item.variantId) || 0) + item.quantity,
          );
        }
      }
    }

    const returnableItems = order.items.map((item) => {
      const requestedQuantity = requestedByVariant.get(item.variantId) || 0;
      const completedQuantity = completedByVariant.get(item.variantId) || 0;
      const returnableQuantity = Math.max(0, item.quantity - requestedQuantity);
      const unitRefundAmount = this.getUnitRefundForVariant(
        order,
        item.variantId,
        item.id,
      );

      return {
        orderItemId: item.id,
        variantId: item.variantId,
        orderedQuantity: item.quantity,
        requestedQuantity,
        completedQuantity,
        returnableQuantity,
        unitRefundAmount,
      };
    });

    const latestReturn = [...order.returns].sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
    )[0];

    const effectivePaidCents = this.getEffectivePaidAmountCents(order);
    const committedRefundsCents = order.returns
      .filter(
        (ret) =>
          ret.status === ReturnStatus.APPROVED ||
          ret.status === ReturnStatus.COMPLETED,
      )
      .reduce((sum, ret) => sum + toCents(Number(ret.refundAmount ?? 0)), 0);
    const rawReturnableCents = returnableItems.reduce(
      (sum, item) =>
        sum +
        this.calculateLineRefundCents(
          order,
          item.variantId,
          item.returnableQuantity,
          item.orderItemId,
        ),
      0,
    );
    const remainingCapCents = Math.max(
      0,
      effectivePaidCents - committedRefundsCents,
    );
    const returnableAmount = fromCents(
      Math.min(rawReturnableCents, remainingCapCents),
    );

    return {
      hasReturn: order.returns.length > 0,
      latestStatus: latestReturn?.status || null,
      returnCount: order.returns.length,
      totalReturnableQuantity: returnableItems.reduce(
        (sum, item) => sum + item.returnableQuantity,
        0,
      ),
      totalRequestedQuantity: returnableItems.reduce(
        (sum, item) => sum + item.requestedQuantity,
        0,
      ),
      totalCompletedQuantity: returnableItems.reduce(
        (sum, item) => sum + item.completedQuantity,
        0,
      ),
      returnableAmount,
      returnableItems,
      returns: order.returns
        .slice()
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map((ret) => ({
          id: ret.id,
          status: ret.status,
          reason: ret.reason,
          refundAmount: Number(ret.refundAmount),
          createdAt: ret.createdAt,
          updatedAt: ret.updatedAt,
          items: ret.items.map((item) => ({
            variantId: item.variantId,
            quantity: item.quantity,
            reason: item.reason,
          })),
        })),
    };
  }

  private createEmptyReturnSummary(): OrderReturnSummary {
    return {
      hasReturn: false,
      latestStatus: null,
      returnCount: 0,
      totalReturnableQuantity: 0,
      totalRequestedQuantity: 0,
      totalCompletedQuantity: 0,
      returnableAmount: 0,
      returnableItems: [],
      returns: [],
    };
  }

  private getProrationRatio(order: {
    subtotal?: Prisma.Decimal | number | string | null;
    totalAmount?: Prisma.Decimal | number | string | null;
    shippingCost?: Prisma.Decimal | number | string | null;
  }): number {
    const subtotal = Number(order.subtotal ?? 0);
    if (!Number.isFinite(subtotal) || subtotal <= 0) {
      return 0;
    }

    const totalAmount = Number(order.totalAmount ?? 0);
    const shippingCost = Number(order.shippingCost ?? 0);
    const netOrderMerchandise = Math.max(0, totalAmount - shippingCost);
    return netOrderMerchandise / subtotal;
  }

  private getEffectivePaidAmountCents(order: {
    status?: OrderStatus;
    totalAmount?: Prisma.Decimal | number | string | null;
    paidAmount?: Prisma.Decimal | number | string | null;
    payments?: Array<{
      status: PaymentStatus;
      amount: Prisma.Decimal | number | string;
    }>;
  }): number {
    const orderPaidCents = toCents(Number(order.paidAmount ?? 0));
    if (orderPaidCents > 0) {
      return orderPaidCents;
    }

    const payments = order.payments ?? [];
    const completedPaymentsCents = payments
      .filter((payment) => payment.status === PaymentStatus.COMPLETED)
      .reduce((sum, payment) => sum + toCents(Number(payment.amount ?? 0)), 0);
    if (completedPaymentsCents > 0) {
      return completedPaymentsCents;
    }

    if (
      payments.length === 0 &&
      (order.status === OrderStatus.DELIVERED ||
        order.status === OrderStatus.COMPLETED)
    ) {
      return Math.max(0, toCents(Number(order.totalAmount ?? 0)));
    }

    return 0;
  }

  private coversAllRemainingReturnableUnits(
    order: {
      items: Array<{ variantId: string; quantity: number }>;
      returns: Array<{
        items: Array<{ variantId: string; quantity: number }>;
      }>;
    },
    requestedLines: Array<{ variantId: string; quantity: number }>,
  ): boolean {
    if (order.items.length === 0) {
      return false;
    }

    const orderedByVariant = new Map<string, number>();
    for (const item of order.items) {
      orderedByVariant.set(
        item.variantId,
        (orderedByVariant.get(item.variantId) || 0) + item.quantity,
      );
    }

    const returnedByVariant = new Map<string, number>();
    for (const existingReturn of order.returns) {
      for (const item of existingReturn.items) {
        returnedByVariant.set(
          item.variantId,
          (returnedByVariant.get(item.variantId) || 0) + item.quantity,
        );
      }
    }

    const requestedByVariant = new Map<string, number>();
    for (const line of requestedLines) {
      requestedByVariant.set(
        line.variantId,
        (requestedByVariant.get(line.variantId) || 0) + line.quantity,
      );
    }

    return Array.from(orderedByVariant.entries()).every(
      ([variantId, orderedQty]) => {
        const alreadyReturned = returnedByVariant.get(variantId) || 0;
        const requestedQty = requestedByVariant.get(variantId) || 0;
        return alreadyReturned + requestedQty >= orderedQty;
      },
    );
  }

  private async resolveAndAssertRefundWithinPaidCap(
    order: {
      id: string;
      status?: OrderStatus;
      totalAmount?: Prisma.Decimal | number | string | null;
      paidAmount?: Prisma.Decimal | number | string | null;
      payments?: Array<{
        status: PaymentStatus;
        amount: Prisma.Decimal | number | string;
      }>;
    },
    candidateCents: number,
    options: {
      excludeReturnId?: string;
      client?: DbClient;
      preloadedReturns?: Array<{
        id: string;
        status: ReturnStatus;
        refundAmount: Prisma.Decimal | number | string;
      }>;
      coversAllRemaining?: boolean;
      returnedUnits?: number;
      totalOrderedUnits?: number;
      allowRoundingClamp?: boolean;
    } = {},
  ): Promise<number> {
    const client = options.client ?? this.prisma;
    const effectivePaidCents = this.getEffectivePaidAmountCents(order);

    if (effectivePaidCents <= 0) {
      throw new BadRequestException(
        'Bu sipariş için kayıtlı ödeme yok; önce ödemeyi kaydedin',
      );
    }

    const committedReturns = options.preloadedReturns
      ? options.preloadedReturns.filter(
          (ret) =>
            (ret.status === ReturnStatus.APPROVED ||
              ret.status === ReturnStatus.COMPLETED) &&
            ret.id !== options.excludeReturnId,
        )
      : await client.return.findMany({
          where: {
            orderId: order.id,
            status: { in: [ReturnStatus.APPROVED, ReturnStatus.COMPLETED] },
            ...(options.excludeReturnId
              ? { id: { not: options.excludeReturnId } }
              : {}),
          },
          select: {
            id: true,
            status: true,
            refundAmount: true,
          },
        });

    const existingRefundsCents = committedReturns.reduce(
      (sum, ret) => sum + toCents(Number(ret.refundAmount ?? 0)),
      0,
    );
    const remainingCapCents = effectivePaidCents - existingRefundsCents;

    let resolvedCents = candidateCents;
    if (
      options.allowRoundingClamp !== false &&
      resolvedCents > remainingCapCents &&
      remainingCapCents > 0
    ) {
      const overageCents = resolvedCents - remainingCapCents;
      const returnedUnits = Math.max(0, options.returnedUnits ?? 0);
      const totalOrderedUnits = Math.max(
        returnedUnits,
        options.totalOrderedUnits ?? returnedUnits,
      );
      const withinUnitRounding = overageCents <= returnedUnits;
      const withinFullOrderRounding =
        Boolean(options.coversAllRemaining) &&
        overageCents <= totalOrderedUnits;

      if (withinUnitRounding || withinFullOrderRounding) {
        resolvedCents = Math.min(resolvedCents, remainingCapCents);
      }
    }

    if (existingRefundsCents + resolvedCents > effectivePaidCents) {
      throw new BadRequestException(
        `İade tutarı siparişin ödenen tutarını aşamaz (Ödenen: ${fromCents(effectivePaidCents).toFixed(2)} TL, Mevcut iadeler: ${fromCents(existingRefundsCents).toFixed(2)} TL, Talep edilen: ${fromCents(resolvedCents).toFixed(2)} TL)`,
      );
    }

    return resolvedCents;
  }

  private calculateLineRefundCents(
    order: {
      subtotal?: Prisma.Decimal | number | string | null;
      totalAmount?: Prisma.Decimal | number | string | null;
      shippingCost?: Prisma.Decimal | number | string | null;
      items: Array<{
        id: string;
        variantId: string;
        quantity: number;
        total: Prisma.Decimal | number | string;
      }>;
    },
    variantId: string,
    returnQty: number,
    orderItemId?: string,
  ): number {
    const ratio = this.getProrationRatio(order);
    if (ratio <= 0 || returnQty <= 0) {
      return 0;
    }

    let lineTotalCents = 0;
    let lineQty = 0;
    if (orderItemId) {
      const orderItem = order.items.find((item) => item.id === orderItemId);
      if (orderItem && orderItem.quantity > 0) {
        lineTotalCents = toCents(Number(orderItem.total));
        lineQty = orderItem.quantity;
      }
    } else {
      const matchingItems = order.items.filter(
        (item) => item.variantId === variantId,
      );
      lineQty = matchingItems.reduce((sum, item) => sum + item.quantity, 0);
      lineTotalCents = matchingItems.reduce(
        (sum, item) => sum + toCents(Number(item.total)),
        0,
      );
    }

    if (lineQty <= 0 || lineTotalCents <= 0) {
      return 0;
    }

    return Math.round(
      Number(((lineTotalCents * ratio * returnQty) / lineQty).toFixed(6)),
    );
  }

  private getUnitRefundForVariant(
    order: {
      subtotal?: Prisma.Decimal | number | string | null;
      totalAmount?: Prisma.Decimal | number | string | null;
      shippingCost?: Prisma.Decimal | number | string | null;
      items: Array<{
        id: string;
        variantId: string;
        quantity: number;
        total: Prisma.Decimal | number | string;
      }>;
    },
    variantId: string,
    orderItemId?: string,
  ): number {
    return fromCents(
      this.calculateLineRefundCents(order, variantId, 1, orderItemId),
    );
  }

  private mapCustomerReturnItems(
    items: CustomerReturnItemDto[],
  ): ReturnLineInput[] {
    return items.map((item) => ({
      variantId: item.variantId,
      quantity: item.quantity,
      reason: item.reason,
    }));
  }

  private async updateOrderAfterCompletedReturn(
    orderId: string,
    client: DbClient = this.prisma,
    options: ReturnCompletionOptions = { updatePaymentStatus: false },
  ): Promise<void> {
    const order = await client.order.findUnique({
      where: { id: orderId },
      include: completedReturnOrderInclude,
    });

    if (!order) {
      return;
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

    const statusModel = this.calculateCompletedReturnStatus(order.items, {
      returnedByVariant,
    });

    await client.order.update({
      where: { id: orderId },
      data: {
        ...(statusModel.orderStatus && { status: statusModel.orderStatus }),
        ...(options.updatePaymentStatus && {
          paymentStatus: statusModel.paymentStatus,
        }),
      },
    });

    if (options.updatePaymentStatus) {
      await client.payment.updateMany({
        where: {
          orderId,
          status: { not: PaymentStatus.FAILED },
        },
        data: { status: statusModel.paymentStatus },
      });
    }
  }

  private calculateCompletedReturnStatus(
    orderItems: Array<{ variantId: string; quantity: number }>,
    completedReturns: { returnedByVariant: Map<string, number> },
  ): { orderStatus?: OrderStatus; paymentStatus: PaymentStatus } {
    const orderedByVariant = new Map<string, number>();
    for (const item of orderItems) {
      orderedByVariant.set(
        item.variantId,
        (orderedByVariant.get(item.variantId) || 0) + item.quantity,
      );
    }

    const fullyReturned = Array.from(orderedByVariant.entries()).every(
      ([variantId, quantity]) =>
        (completedReturns.returnedByVariant.get(variantId) || 0) >= quantity,
    );

    return {
      orderStatus: fullyReturned ? OrderStatus.RETURNED : undefined,
      paymentStatus: fullyReturned
        ? PaymentStatus.REFUNDED
        : PaymentStatus.PARTIAL,
    };
  }

  private async hydrateReturns(
    returns: ReturnWithRelations[],
  ): Promise<HydratedReturn[]> {
    return Promise.all(returns.map((ret) => this.hydrateReturn(ret)));
  }

  private async hydrateReturn(
    ret: ReturnWithRelations,
  ): Promise<HydratedReturn> {
    const variantIds = ret.items.map((item) => item.variantId);
    const variants = await this.prisma.variant.findMany({
      where: { id: { in: variantIds } },
      include: {
        product: {
          select: productSelect,
        },
      },
    });

    const variantMap = new Map(
      variants.map((variant) => [variant.id, variant]),
    );

    return {
      ...ret,
      items: ret.items.map((item) => ({
        ...item,
        variant: variantMap.get(item.variantId) || null,
      })),
    };
  }

  private appendSystemNote(
    current: string | null | undefined,
    note: string,
  ): string {
    const stamp = new Date().toISOString();
    return [current, `[${stamp}] ${note}`].filter(Boolean).join('\n');
  }
}
