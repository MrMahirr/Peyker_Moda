import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  ValidationPipe,
} from '@nestjs/common';
import {
  OrderSource,
  OrderStatus,
  PaymentAttemptStatus,
  PaymentKind,
  PaymentMethod,
  PaymentStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { CargoService } from '../cargo/cargo.service';
import { EmailService } from '../email/email.service';
import { TaxSettingsService } from '../settings/tax-settings.service';
import { PaymentService } from '../payment/payment.service';
import {
  AddPaymentDto,
  CancelOrderDto,
  CreateOrderDto,
  OrderQueryDto,
} from './dto';
import { OrdersController } from './orders.controller';
import { OrderNotesService } from './order-notes.service';
import { OrdersService } from './orders.service';

describe('OrdersService (C2, H1, H2)', () => {
  let service: OrdersService;
  let tx: {
    order: {
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    variant: {
      findFirst: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    coupon: {
      updateMany: jest.Mock;
    };
    payment: {
      updateMany: jest.Mock;
      findFirst: jest.Mock;
      findMany: jest.Mock;
      update: jest.Mock;
      create: jest.Mock;
    };
    paymentAttempt: {
      findFirst: jest.Mock;
      updateMany: jest.Mock;
    };
    transaction: {
      create: jest.Mock;
    };
    posSession: {
      findFirst: jest.Mock;
    };
    $queryRaw: jest.Mock;
  };
  let prisma: {
    order: {
      findUnique: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
      update: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let emailService: { sendShippingNotification: jest.Mock };

  beforeEach(() => {
    tx = {
      order: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(({ data }) =>
          Promise.resolve({ id: 'ord-1', orderNumber: 'PM-1', ...data }),
        ),
        updateMany: jest.fn(),
      },
      variant: {
        findFirst: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      coupon: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      payment: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        update: jest.fn(({ where, data }) =>
          Promise.resolve({ id: where.id, ...data }),
        ),
        create: jest.fn(({ data }) =>
          Promise.resolve({ id: 'pay-created-1', ...data }),
        ),
      },
      paymentAttempt: {
        findFirst: jest.fn().mockResolvedValue(null),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      transaction: {
        create: jest.fn().mockResolvedValue({ id: 'tx-refund-1' }),
      },
      posSession: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'ord-1' }]),
    };

    prisma = {
      order: {
        findUnique: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        update: jest.fn(({ data }) =>
          Promise.resolve({ id: 'ord-1', orderNumber: 'PM-1', ...data }),
        ),
      },
      $transaction: jest.fn((cb: (client: typeof tx) => Promise<unknown>) =>
        cb(tx),
      ),
    };

    emailService = {
      sendShippingNotification: jest.fn().mockResolvedValue(undefined),
    };

    service = new OrdersService(
      prisma as unknown as PrismaService,
      {} as CargoService,
      emailService as unknown as EmailService,
    );
  });

  describe('C2 - server-side pricing and discounts on create', () => {
    it('computes unitPrice from server catalog (variant.price ?? product.salePrice ?? product.basePrice)', async () => {
      tx.order.findUnique.mockResolvedValue(null);
      tx.variant.findFirst
        .mockResolvedValueOnce({
          id: 'var-1',
          stock: 10,
          price: null,
          size: 'M',
          color: 'Siyah',
          product: { name: 'Elbise', salePrice: 180, basePrice: 250 },
        })
        .mockResolvedValueOnce({
          id: 'var-2',
          stock: 5,
          price: 120,
          size: 'S',
          color: 'Beyaz',
          product: { name: 'Gömlek', salePrice: 150, basePrice: 200 },
        });
      tx.order.create.mockImplementation(({ data }) =>
        Promise.resolve({ id: 'ord-new', ...data }),
      );

      const created = await service.create(
        {
          items: [
            { variantId: 'var-1', quantity: 2 },
            { variantId: 'var-2', quantity: 1 },
          ],
        },
        'user-1',
        'staff',
      );

      expect(created.subtotal).toBe(480);
      expect(created.totalAmount).toBe(480);
    });

    it('returns 403 Forbidden when staff tries to apply a line or order discount', async () => {
      await expect(
        service.create(
          {
            items: [{ variantId: 'var-1', quantity: 1, discount: 10 }],
          },
          'user-staff',
          'staff',
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);

      await expect(
        service.create(
          {
            items: [{ variantId: 'var-1', quantity: 1 }],
            discountAmount: 25,
          },
          'user-staff',
          'staff',
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('rejects line discount exceeding line gross and rejects total <= 0', async () => {
      tx.order.findUnique.mockResolvedValue(null);
      tx.variant.findFirst.mockResolvedValue({
        id: 'var-1',
        stock: 5,
        price: 100,
        size: 'M',
        color: 'Mavi',
        product: { name: 'Etek', salePrice: null, basePrice: 100 },
      });

      await expect(
        service.create(
          {
            items: [{ variantId: 'var-1', quantity: 1, discount: 150 }],
          },
          'user-mgr',
          'manager',
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        service.create(
          {
            items: [{ variantId: 'var-1', quantity: 1 }],
            discountAmount: 100,
          },
          'user-mgr',
          'manager',
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('DTO ValidationPipe rejects unitPrice and empty items array', async () => {
      const pipe = new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      });

      await expect(
        pipe.transform(
          {
            items: [
              {
                variantId: '11111111-1111-4111-8111-111111111111',
                quantity: 1,
                unitPrice: 0.01,
              },
            ],
          },
          { type: 'body', metatype: CreateOrderDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        pipe.transform(
          { items: [] },
          { type: 'body', metatype: CreateOrderDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('H1 - order status transition table & online payment gate', () => {
    const baseOrder = {
      id: 'ord-1',
      orderNumber: 'PM-100',
      source: OrderSource.ONLINE,
      status: OrderStatus.PENDING,
      paymentStatus: PaymentStatus.PENDING,
      subtotal: 200,
      totalAmount: 200,
      paidAmount: 0,
      shippingAddress: { city: 'Istanbul' },
      payments: [
        { method: PaymentMethod.CREDIT_CARD, status: PaymentStatus.PENDING },
      ],
      items: [],
      notes: '',
    };

    it('allows sequential transitions PENDING->CONFIRMED->PROCESSING->SHIPPED->DELIVERED under row lock with conditional updateMany', async () => {
      tx.order.updateMany.mockResolvedValue({ count: 1 });

      tx.order.findUnique.mockResolvedValueOnce({
        ...baseOrder,
        status: OrderStatus.PENDING,
      });
      await expect(
        service.updateStatus('ord-1', { status: OrderStatus.CONFIRMED }, 'u-1'),
      ).resolves.toMatchObject({ status: OrderStatus.CONFIRMED });
      expect(tx.$queryRaw).toHaveBeenCalled();
      expect(tx.order.updateMany).toHaveBeenCalledWith({
        where: { id: 'ord-1', status: OrderStatus.PENDING },
        data: expect.objectContaining({ status: OrderStatus.CONFIRMED }),
      });

      tx.order.findUnique.mockResolvedValueOnce({
        ...baseOrder,
        status: OrderStatus.CONFIRMED,
      });
      await expect(
        service.updateStatus(
          'ord-1',
          { status: OrderStatus.PROCESSING },
          'u-1',
        ),
      ).resolves.toMatchObject({ status: OrderStatus.PROCESSING });

      tx.order.findUnique.mockResolvedValueOnce({
        ...baseOrder,
        status: OrderStatus.PROCESSING,
        paymentStatus: PaymentStatus.COMPLETED,
        paidAmount: 200,
      });
      await expect(
        service.updateStatus('ord-1', { status: OrderStatus.SHIPPED }, 'u-1'),
      ).resolves.toMatchObject({ status: OrderStatus.SHIPPED });

      tx.order.findUnique.mockResolvedValueOnce({
        ...baseOrder,
        status: OrderStatus.SHIPPED,
        paymentStatus: PaymentStatus.COMPLETED,
        paidAmount: 200,
        deliveredAt: null,
      });
      await expect(
        service.updateStatus('ord-1', { status: OrderStatus.DELIVERED }, 'u-1'),
      ).resolves.toMatchObject({
        status: OrderStatus.DELIVERED,
        deliveredAt: expect.any(Date),
      });
      expect(tx.order.updateMany).toHaveBeenLastCalledWith({
        where: { id: 'ord-1', status: OrderStatus.SHIPPED },
        data: expect.objectContaining({
          status: OrderStatus.DELIVERED,
          deliveredAt: expect.any(Date),
        }),
      });
    });

    it('QA O1 - does NOT overwrite existing order.deliveredAt when transitioning to DELIVERED', async () => {
      const existingDeliveredAt = new Date('2026-12-01T09:00:00.000Z');
      tx.order.updateMany.mockResolvedValueOnce({ count: 1 });
      tx.order.findUnique.mockResolvedValueOnce({
        ...baseOrder,
        status: OrderStatus.SHIPPED,
        paymentStatus: PaymentStatus.COMPLETED,
        paidAmount: 200,
        deliveredAt: existingDeliveredAt,
      });

      const result = await service.updateStatus(
        'ord-1',
        { status: OrderStatus.DELIVERED },
        'u-1',
      );

      const updateCallData = tx.order.updateMany.mock.calls[0][0].data;
      expect(updateCallData).not.toHaveProperty('deliveredAt');
      expect((result as any).deliveredAt).toEqual(existingDeliveredAt);
    });

    it('Round 4 #7 - throws 409 ConflictException when concurrent update causes conditional updateMany count === 0', async () => {
      tx.order.findUnique.mockResolvedValueOnce({
        ...baseOrder,
        status: OrderStatus.SHIPPED,
        payments: [
          {
            id: 'pay-cod-race',
            method: PaymentMethod.CASH,
            status: PaymentStatus.PENDING,
            amount: 200,
            createdAt: new Date('2026-01-01T10:00:00.000Z'),
          },
        ],
      });
      tx.order.updateMany.mockResolvedValueOnce({ count: 0 });

      await expect(
        service.updateStatus('ord-1', { status: OrderStatus.DELIVERED }, 'u-1'),
      ).rejects.toThrow(
        new ConflictException('Sipariş durumu değişti, sayfayı yenileyin'),
      );

      expect(tx.$queryRaw).toHaveBeenCalled();
      expect(tx.order.updateMany).toHaveBeenCalledWith({
        where: { id: 'ord-1', status: OrderStatus.SHIPPED },
        data: expect.objectContaining({ status: OrderStatus.DELIVERED }),
      });
      expect(tx.payment.update).not.toHaveBeenCalled();
      expect(tx.payment.create).not.toHaveBeenCalled();
    });

    it('rejects skipping states and setting CANCELLED, RETURNED, or COMPLETED via updateStatus', async () => {
      tx.order.findUnique.mockResolvedValue({
        ...baseOrder,
        status: OrderStatus.PENDING,
      });

      await expect(
        service.updateStatus('ord-1', { status: OrderStatus.SHIPPED }, 'u-1'),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        service.updateStatus('ord-1', { status: OrderStatus.CANCELLED }, 'u-1'),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        service.updateStatus('ord-1', { status: OrderStatus.RETURNED }, 'u-1'),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        service.updateStatus('ord-1', { status: OrderStatus.COMPLETED }, 'u-1'),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('blocks SHIPPED/DELIVERED for unpaid online non-COD orders, but allows cash-on-delivery (CASH)', async () => {
      tx.order.updateMany.mockResolvedValue({ count: 1 });
      tx.order.findUnique.mockResolvedValueOnce({
        ...baseOrder,
        status: OrderStatus.PROCESSING,
        paymentStatus: PaymentStatus.PENDING,
        paidAmount: 0,
        payments: [{ method: PaymentMethod.CREDIT_CARD }],
      });

      await expect(
        service.updateStatus('ord-1', { status: OrderStatus.SHIPPED }, 'u-1'),
      ).rejects.toThrow(/ödeme tamamlanmadan/i);

      tx.order.findUnique.mockResolvedValueOnce({
        ...baseOrder,
        status: OrderStatus.PROCESSING,
        paymentStatus: PaymentStatus.PENDING,
        paidAmount: 0,
        payments: [{ method: PaymentMethod.CASH }],
      });

      await expect(
        service.updateStatus('ord-1', { status: OrderStatus.SHIPPED }, 'u-1'),
      ).resolves.toMatchObject({ status: OrderStatus.SHIPPED });
    });
  });

  describe('H2 - atomic cancel, net restock, coupon release & shipOrder guard', () => {
    it('cancels atomically in a transaction, restocks (ordered - returned), and releases coupon usage', async () => {
      tx.order.findUnique.mockResolvedValue({
        id: 'ord-1',
        orderNumber: 'PM-200',
        status: OrderStatus.CONFIRMED,
        couponCode: 'SUMMER20',
        notes: '',
        items: [
          { variantId: 'var-1', quantity: 3 },
          { variantId: 'var-2', quantity: 2 },
        ],
        returns: [
          {
            items: [{ variantId: 'var-1', quantity: 1 }],
          },
        ],
      });
      tx.order.updateMany.mockResolvedValue({ count: 1 });

      const result = await service.cancel('ord-1', 'Müşteri vazgeçti', 'mgr-1');

      expect(result.status).toBe(OrderStatus.CANCELLED);
      expect(tx.order.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'ord-1',
          status: {
            in: [
              OrderStatus.PENDING,
              OrderStatus.CONFIRMED,
              OrderStatus.PROCESSING,
            ],
          },
        },
        data: expect.objectContaining({ status: OrderStatus.CANCELLED }),
      });
      expect(tx.variant.update).toHaveBeenCalledWith({
        where: { id: 'var-1' },
        data: { stock: { increment: 2 } },
      });
      expect(tx.variant.update).toHaveBeenCalledWith({
        where: { id: 'var-2' },
        data: { stock: { increment: 2 } },
      });
      expect(tx.coupon.updateMany).toHaveBeenCalledWith({
        where: { code: 'SUMMER20', usageCount: { gt: 0 } },
        data: { usageCount: { decrement: 1 } },
      });
    });

    it('prevents double restock on concurrent cancel when updateMany count !== 1', async () => {
      tx.order.findUnique.mockResolvedValue({
        id: 'ord-1',
        orderNumber: 'PM-201',
        status: OrderStatus.PENDING,
        couponCode: 'SUMMER20',
        notes: '',
        items: [{ variantId: 'var-1', quantity: 2 }],
        returns: [],
      });
      tx.order.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.cancel('ord-1', 'Çift iptal', 'mgr-1'),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(tx.variant.update).not.toHaveBeenCalled();
      expect(tx.coupon.updateMany).not.toHaveBeenCalled();
    });

    it.each([
      OrderStatus.COMPLETED,
      OrderStatus.RETURNED,
      OrderStatus.SHIPPED,
      OrderStatus.DELIVERED,
    ])(
      'rejects cancelling %s order with Turkish return-flow guidance',
      async (status) => {
        tx.order.findUnique.mockResolvedValue({
          id: 'ord-1',
          orderNumber: 'PM-202',
          status,
          couponCode: null,
          notes: '',
          items: [{ variantId: 'var-1', quantity: 1 }],
          returns: [],
        });

        await expect(
          service.cancel('ord-1', 'İptal talebi', 'mgr-1'),
        ).rejects.toThrow(/tamamlanmış satışlar iade akışıyla geri alınır/i);
        expect(tx.order.updateMany).not.toHaveBeenCalled();
        expect(tx.variant.update).not.toHaveBeenCalled();
      },
    );

    it.each([
      OrderStatus.CANCELLED,
      OrderStatus.RETURNED,
      OrderStatus.COMPLETED,
      OrderStatus.PENDING,
    ])('shipOrder refuses %s orders', async (status) => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'ord-1',
        orderNumber: 'PM-203',
        source: OrderSource.ONLINE,
        status,
        paymentStatus: PaymentStatus.COMPLETED,
        totalAmount: 100,
        paidAmount: 100,
        payments: [{ method: PaymentMethod.CREDIT_CARD }],
        customer: null,
        items: [],
      });

      await expect(
        service.shipOrder('ord-1', 'Yurtiçi Kargo', 'TRK-123'),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.order.update).not.toHaveBeenCalled();
    });
  });

  describe('D3 & #6 - COD original payment detection & settlement on SHIPPED->DELIVERED', () => {
    it('settles ONLY the original COD payment row with remaining amount in a locked transaction (does not flip other PENDING rows)', async () => {
      const codCreatedAt = new Date('2026-01-01T10:00:00.000Z');
      const partialCardAt = new Date('2026-01-01T11:00:00.000Z');
      const extraPendingAt = new Date('2026-01-01T12:00:00.000Z');
      const orderPaymentsDesc = [
        {
          id: 'pay-extra-pending',
          method: PaymentMethod.BANK_TRANSFER,
          status: PaymentStatus.PENDING,
          amount: 250,
          createdAt: extraPendingAt,
        },
        {
          id: 'pay-card-partial',
          method: PaymentMethod.CREDIT_CARD,
          status: PaymentStatus.COMPLETED,
          amount: 100,
          createdAt: partialCardAt,
        },
        {
          id: 'pay-cod-1',
          method: PaymentMethod.CASH,
          status: PaymentStatus.PENDING,
          amount: 350,
          createdAt: codCreatedAt,
        },
      ];
      const orderPaymentsAsc = [...orderPaymentsDesc].reverse();

      tx.order.findUnique.mockResolvedValue({
        id: 'ord-cod-1',
        orderNumber: 'PM-COD-1',
        source: OrderSource.ONLINE,
        status: OrderStatus.SHIPPED,
        paymentStatus: PaymentStatus.PARTIAL,
        totalAmount: 350,
        paidAmount: 100,
        shippingAddress: { city: 'Istanbul' },
        payments: orderPaymentsAsc,
        items: [],
        notes: '',
      });
      tx.order.updateMany.mockResolvedValue({ count: 1 });

      const result = await service.updateStatus(
        'ord-cod-1',
        { status: OrderStatus.DELIVERED },
        'staff-1',
      );

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(tx.$queryRaw).toHaveBeenCalled();
      expect(tx.payment.updateMany).not.toHaveBeenCalled();
      expect(tx.payment.update).toHaveBeenCalledWith({
        where: { id: 'pay-cod-1' },
        data: {
          status: PaymentStatus.COMPLETED,
          amount: 250,
        },
      });
      expect(tx.payment.create).not.toHaveBeenCalled();
      expect(tx.order.updateMany).toHaveBeenCalledWith({
        where: { id: 'ord-cod-1', status: OrderStatus.SHIPPED },
        data: expect.objectContaining({
          status: OrderStatus.DELIVERED,
          paymentStatus: PaymentStatus.COMPLETED,
          paidAmount: 350,
        }),
      });
      expect(result.status).toBe(OrderStatus.DELIVERED);
      expect(result.paymentStatus).toBe(PaymentStatus.COMPLETED);
      expect(result.paidAmount).toBe(350);
    });

    it('creates a COMPLETED CASH payment row for remaining amount if original COD row is not PENDING', async () => {
      const codFailedRow = {
        id: 'pay-failed',
        method: PaymentMethod.CASH,
        status: PaymentStatus.FAILED,
        amount: 420,
        createdAt: new Date('2026-01-01T10:00:00.000Z'),
      };
      tx.order.findUnique.mockResolvedValue({
        id: 'ord-cod-2',
        orderNumber: 'PM-COD-2',
        source: OrderSource.ONLINE,
        status: OrderStatus.SHIPPED,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 420,
        paidAmount: 0,
        shippingAddress: { city: 'Ankara' },
        payments: [codFailedRow],
        items: [],
        notes: '',
      });
      tx.order.updateMany.mockResolvedValue({ count: 1 });

      await service.updateStatus(
        'ord-cod-2',
        { status: OrderStatus.DELIVERED },
        'staff-1',
      );

      expect(tx.payment.update).not.toHaveBeenCalled();
      expect(tx.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          orderId: 'ord-cod-2',
          amount: 420,
          method: PaymentMethod.CASH,
          status: PaymentStatus.COMPLETED,
        }),
      });
      expect(tx.order.updateMany).toHaveBeenCalledWith({
        where: { id: 'ord-cod-2', status: OrderStatus.SHIPPED },
        data: expect.objectContaining({
          status: OrderStatus.DELIVERED,
          paymentStatus: PaymentStatus.COMPLETED,
          paidAmount: 420,
        }),
      });
    });

    it('does NOT treat a non-COD online order as COD when a partial CASH payment is added later', async () => {
      tx.order.findUnique.mockResolvedValue({
        id: 'ord-card-partial-cash',
        orderNumber: 'PM-CARD-1',
        source: OrderSource.ONLINE,
        status: OrderStatus.PROCESSING,
        paymentStatus: PaymentStatus.PARTIAL,
        totalAmount: 300,
        paidAmount: 100,
        shippingAddress: { city: 'Izmir' },
        payments: [
          {
            id: 'pay-card-orig',
            method: PaymentMethod.CREDIT_CARD,
            status: PaymentStatus.PENDING,
            amount: 300,
            createdAt: new Date('2026-01-01T10:00:00.000Z'),
          },
          {
            id: 'pay-cash-later',
            method: PaymentMethod.CASH,
            status: PaymentStatus.COMPLETED,
            amount: 100,
            createdAt: new Date('2026-01-02T12:00:00.000Z'),
          },
        ],
        items: [],
        notes: '',
      });

      await expect(
        service.updateStatus(
          'ord-card-partial-cash',
          { status: OrderStatus.SHIPPED },
          'staff-1',
        ),
      ).rejects.toThrow(/ödeme tamamlanmadan/i);
    });
  });

  describe('#1 - addPayment transactional row lock, COMPLETED-only remaining, PENDING settlement', () => {
    it('ignores checkout PENDING payment row, locks order row, settles matching PENDING row and marks order COMPLETED', async () => {
      tx.order.findUnique.mockResolvedValue({
        id: 'ord-online-1',
        orderNumber: 'PM-ONL-1',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 299.9,
        paidAmount: 0,
        payments: [
          {
            id: 'pay-pending-bank',
            orderId: 'ord-online-1',
            method: PaymentMethod.BANK_TRANSFER,
            status: PaymentStatus.PENDING,
            amount: 299.9,
            createdAt: new Date('2026-01-01T10:00:00.000Z'),
          },
        ],
      });

      const payment = await service.addPayment(
        'ord-online-1',
        {
          method: PaymentMethod.BANK_TRANSFER,
          amount: 299.9,
          note: 'Havale dekontu onaylandı',
        },
        'admin-1',
      );

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(tx.$queryRaw).toHaveBeenCalled();
      const [strings, ...values] = tx.$queryRaw.mock.calls[0];
      const sql = Array.isArray(strings) ? strings.join('$1') : String(strings);
      expect(sql).toMatch(/SELECT id FROM orders WHERE id = .* FOR UPDATE/i);
      expect(values).toContain('ord-online-1');

      expect(tx.payment.update).toHaveBeenCalledWith({
        where: { id: 'pay-pending-bank' },
        data: {
          method: PaymentMethod.BANK_TRANSFER,
          amount: 299.9,
          status: PaymentStatus.COMPLETED,
          notes: 'Havale dekontu onaylandı',
        },
      });
      expect(tx.payment.create).not.toHaveBeenCalled();
      expect(tx.payment.updateMany).not.toHaveBeenCalled();
      expect(tx.order.update).toHaveBeenCalledWith({
        where: { id: 'ord-online-1' },
        data: {
          paymentStatus: PaymentStatus.COMPLETED,
          paidAmount: 299.9,
          reservationExpiresAt: null,
        },
      });
      expect(payment).toMatchObject({
        id: 'pay-pending-bank',
        status: PaymentStatus.COMPLETED,
        amount: 299.9,
      });
    });

    it('Round 4 #3 - settles original PENDING row regardless of method when amount fully matches, and supersedes any extra PENDING rows', async () => {
      tx.order.findUnique.mockResolvedValue({
        id: 'ord-switch-method',
        orderNumber: 'PM-SW-1',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 299.9,
        paidAmount: 0,
        payments: [
          {
            id: 'pay-orig-card',
            orderId: 'ord-switch-method',
            method: PaymentMethod.CREDIT_CARD,
            status: PaymentStatus.PENDING,
            amount: 299.9,
            createdAt: new Date('2026-01-01T10:00:00.000Z'),
          },
          {
            id: 'pay-extra-pending',
            orderId: 'ord-switch-method',
            method: PaymentMethod.CASH,
            status: PaymentStatus.PENDING,
            amount: 299.9,
            createdAt: new Date('2026-01-01T10:05:00.000Z'),
          },
        ],
      });

      await service.addPayment(
        'ord-switch-method',
        {
          method: PaymentMethod.BANK_TRANSFER,
          amount: 299.9,
          note: 'Havale ile ödendi',
        },
        'admin-1',
      );

      expect(tx.payment.update).toHaveBeenCalledWith({
        where: { id: 'pay-orig-card' },
        data: {
          method: PaymentMethod.BANK_TRANSFER,
          amount: 299.9,
          status: PaymentStatus.COMPLETED,
          notes: 'Havale ile ödendi',
        },
      });
      expect(tx.payment.create).not.toHaveBeenCalled();
      expect(tx.payment.updateMany).toHaveBeenCalledWith({
        where: {
          orderId: 'ord-switch-method',
          id: { in: ['pay-extra-pending'] },
          status: PaymentStatus.PENDING,
        },
        data: {
          status: PaymentStatus.FAILED,
          notes: expect.stringMatching(/geçersiz kılındı/i),
        },
      });
    });

    it('handles partial payment (PARTIAL) then remaining payment (COMPLETED), adding new row + superseding remaining PENDING rows', async () => {
      tx.order.findUnique.mockResolvedValueOnce({
        id: 'ord-partial-1',
        orderNumber: 'PM-PART-1',
        status: OrderStatus.CONFIRMED,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 100.1,
        paidAmount: 0,
        payments: [
          {
            id: 'pay-pending-card',
            method: PaymentMethod.CREDIT_CARD,
            status: PaymentStatus.PENDING,
            amount: 100.1,
            createdAt: new Date('2026-01-01T10:00:00.000Z'),
          },
        ],
      });

      await service.addPayment(
        'ord-partial-1',
        { method: PaymentMethod.CASH, amount: 40.05 },
        'staff-1',
      );

      // Partial amount does not match original PENDING row -> creates new CASH row, does not supersede yet
      expect(tx.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          orderId: 'ord-partial-1',
          method: PaymentMethod.CASH,
          amount: 40.05,
          status: PaymentStatus.COMPLETED,
        }),
      });
      expect(tx.payment.updateMany).not.toHaveBeenCalled();
      expect(tx.order.update).toHaveBeenCalledWith({
        where: { id: 'ord-partial-1' },
        data: {
          paymentStatus: PaymentStatus.PARTIAL,
          paidAmount: 40.05,
        },
      });

      // Second payment settles remaining 60.05 (amount !== 100.1) -> creates new row AND supersedes PENDING row
      tx.order.findUnique.mockResolvedValueOnce({
        id: 'ord-partial-1',
        orderNumber: 'PM-PART-1',
        status: OrderStatus.CONFIRMED,
        paymentStatus: PaymentStatus.PARTIAL,
        totalAmount: 100.1,
        paidAmount: 40.05,
        payments: [
          {
            id: 'pay-pending-card',
            method: PaymentMethod.CREDIT_CARD,
            status: PaymentStatus.PENDING,
            amount: 100.1,
            createdAt: new Date('2026-01-01T10:00:00.000Z'),
          },
          {
            id: 'pay-cash-1',
            method: PaymentMethod.CASH,
            status: PaymentStatus.COMPLETED,
            amount: 40.05,
            createdAt: new Date('2026-01-01T11:00:00.000Z'),
          },
        ],
      });

      await service.addPayment(
        'ord-partial-1',
        { method: PaymentMethod.CREDIT_CARD, amount: 60.05 },
        'staff-1',
      );

      expect(tx.payment.update).not.toHaveBeenCalled();
      expect(tx.payment.create).toHaveBeenLastCalledWith({
        data: expect.objectContaining({
          orderId: 'ord-partial-1',
          method: PaymentMethod.CREDIT_CARD,
          amount: 60.05,
          status: PaymentStatus.COMPLETED,
        }),
      });
      expect(tx.payment.updateMany).toHaveBeenCalledWith({
        where: {
          orderId: 'ord-partial-1',
          id: { in: ['pay-pending-card'] },
          status: PaymentStatus.PENDING,
        },
        data: {
          status: PaymentStatus.FAILED,
          notes: expect.stringMatching(/geçersiz kılındı/i),
        },
      });
      expect(tx.order.update).toHaveBeenLastCalledWith({
        where: { id: 'ord-partial-1' },
        data: {
          paymentStatus: PaymentStatus.COMPLETED,
          paidAmount: 100.1,
          reservationExpiresAt: null,
        },
      });
    });

    it('rejects amount <= 0, overpayment, and CANCELLED/RETURNED orders', async () => {
      await expect(
        service.addPayment(
          'ord-1',
          { method: PaymentMethod.CASH, amount: 0 },
          'staff-1',
        ),
      ).rejects.toThrow(/0 TL’den büyük olmalıdır/i);

      await expect(
        service.addPayment(
          'ord-1',
          { method: PaymentMethod.CASH, amount: -5 },
          'staff-1',
        ),
      ).rejects.toThrow(/0 TL’den büyük olmalıdır/i);

      tx.order.findUnique.mockResolvedValueOnce({
        id: 'ord-cancelled',
        orderNumber: 'PM-CAN-1',
        status: OrderStatus.CANCELLED,
        totalAmount: 100,
        payments: [],
      });
      await expect(
        service.addPayment(
          'ord-cancelled',
          { method: PaymentMethod.CASH, amount: 50 },
          'staff-1',
        ),
      ).rejects.toThrow(
        'İptal edilmiş veya iade edilmiş siparişlere ödeme eklenemez',
      );

      tx.order.findUnique.mockResolvedValueOnce({
        id: 'ord-returned',
        orderNumber: 'PM-RET-1',
        status: OrderStatus.RETURNED,
        totalAmount: 100,
        payments: [],
      });
      await expect(
        service.addPayment(
          'ord-returned',
          { method: PaymentMethod.CASH, amount: 50 },
          'staff-1',
        ),
      ).rejects.toThrow(
        'İptal edilmiş veya iade edilmiş siparişlere ödeme eklenemez',
      );

      tx.order.findUnique.mockResolvedValueOnce({
        id: 'ord-overpay',
        orderNumber: 'PM-OVR-1',
        status: OrderStatus.CONFIRMED,
        totalAmount: 100,
        payments: [
          {
            id: 'pay-1',
            method: PaymentMethod.CASH,
            status: PaymentStatus.COMPLETED,
            amount: 80,
          },
        ],
      });
      await expect(
        service.addPayment(
          'ord-overpay',
          { method: PaymentMethod.CASH, amount: 20.01 },
          'staff-1',
        ),
      ).rejects.toThrow(/Kalan: 20\.00 TL/);
    });
  });

  describe('D7 - cancelling a paid order refunds payment & logs EXPENSE transaction', () => {
    const paidCardOrder = {
      id: 'ord-paid-1',
      orderNumber: 'PM-PAID-1',
      status: OrderStatus.CONFIRMED,
      paymentStatus: PaymentStatus.COMPLETED,
      paidAmount: 299.9,
      totalAmount: 299.9,
      couponCode: null,
      notes: '',
      items: [{ variantId: 'var-1', quantity: 1 }],
      payments: [
        {
          id: 'pay-1',
          method: PaymentMethod.CREDIT_CARD,
          status: PaymentStatus.COMPLETED,
          amount: 299.9,
        },
      ],
      returns: [],
    };

    it('forbids staff (403) from cancelling a paid order without touching DB', async () => {
      tx.order.findUnique.mockResolvedValue(paidCardOrder);

      await expect(
        service.cancel('ord-paid-1', 'İptal', 'staff-1', 'staff'),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(tx.order.updateMany).not.toHaveBeenCalled();
      expect(tx.payment.updateMany).not.toHaveBeenCalled();
      expect(tx.transaction.create).not.toHaveBeenCalled();
    });

    it('allows admin/manager to cancel paid card order, records REFUND payment without flipping CHARGE payment, and warns about card provider refund', async () => {
      tx.order.findUnique.mockResolvedValue(paidCardOrder);
      tx.order.updateMany.mockResolvedValue({ count: 1 });

      const result = await service.cancel(
        'ord-paid-1',
        'Müşteri iptal istedi',
        'admin-1',
        'admin',
      );

      expect(tx.order.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'ord-paid-1',
          status: {
            in: [
              OrderStatus.PENDING,
              OrderStatus.CONFIRMED,
              OrderStatus.PROCESSING,
            ],
          },
        },
        data: expect.objectContaining({
          status: OrderStatus.CANCELLED,
          paymentStatus: PaymentStatus.REFUNDED,
        }),
      });
      // Orijinal CHARGE ödeme kaydının durumu DEĞİŞTİRİLMEZ; REFUND Payment satırı oluşturulur
      expect(tx.payment.updateMany).not.toHaveBeenCalled();
      expect(tx.transaction.create).not.toHaveBeenCalled();
      expect(tx.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          orderId: 'ord-paid-1',
          amount: 299.9,
          method: PaymentMethod.CREDIT_CARD,
          kind: PaymentKind.REFUND,
          status: PaymentStatus.COMPLETED,
          reference: 'cancel:ord-paid-1:CREDIT_CARD',
        }),
      });
      expect(result.paymentStatus).toBe(PaymentStatus.REFUNDED);
      expect(
        (result as { cardRefundRequired?: boolean }).cardRefundRequired,
      ).toBe(true);
      expect((result as { message?: string }).message).toMatch(
        /ödeme sağlayıcı panelinden/i,
      );
    });

    it('cancels paid CASH order for manager with REFUND payment and without card provider warning', async () => {
      tx.order.findUnique.mockResolvedValue({
        ...paidCardOrder,
        id: 'ord-paid-cash',
        orderNumber: 'PM-PAID-CASH',
        payments: [
          {
            id: 'pay-cash-1',
            method: PaymentMethod.CASH,
            kind: PaymentKind.CHARGE,
            status: PaymentStatus.COMPLETED,
            amount: 150,
          },
        ],
        paidAmount: 150,
        totalAmount: 150,
      });
      tx.order.updateMany.mockResolvedValue({ count: 1 });

      const result = await service.cancel(
        'ord-paid-cash',
        'Vazgeçildi',
        'mgr-1',
        'manager',
      );

      expect(tx.payment.updateMany).not.toHaveBeenCalled();
      expect(tx.transaction.create).not.toHaveBeenCalled();
      expect(tx.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          orderId: 'ord-paid-cash',
          amount: 150,
          method: PaymentMethod.CASH,
          kind: PaymentKind.REFUND,
          status: PaymentStatus.COMPLETED,
          reference: 'cancel:ord-paid-cash:CASH',
        }),
      });
      expect(
        (result as { cardRefundRequired?: boolean }).cardRefundRequired,
      ).toBe(false);
    });

    it('creates one REFUND payment per original charge method (mixed CASH+CREDIT_CARD), caps each by prior refunds, and links open POS session only on CASH refund', async () => {
      tx.posSession.findFirst.mockResolvedValue({ id: 'sess-canceller-open' });
      tx.order.findUnique.mockResolvedValue({
        ...paidCardOrder,
        id: 'ord-mixed-1',
        orderNumber: 'PM-MIXED-1',
        totalAmount: 100,
        paidAmount: 100,
        payments: [
          {
            id: 'pay-cash',
            method: PaymentMethod.CASH,
            kind: PaymentKind.CHARGE,
            status: PaymentStatus.COMPLETED,
            amount: 60,
          },
          {
            id: 'pay-card',
            method: PaymentMethod.CREDIT_CARD,
            kind: PaymentKind.CHARGE,
            status: PaymentStatus.COMPLETED,
            amount: 40,
          },
          {
            id: 'pay-cash-prior-ref',
            method: PaymentMethod.CASH,
            kind: PaymentKind.REFUND,
            status: PaymentStatus.COMPLETED,
            amount: 20,
          },
        ],
      });
      tx.order.updateMany.mockResolvedValue({ count: 1 });

      const result = await service.cancel(
        'ord-mixed-1',
        'Kısmi iadeli karma sipariş iptali',
        'mgr-1',
        'manager',
      );

      expect(tx.payment.create).toHaveBeenCalledTimes(2);
      expect(tx.payment.create).toHaveBeenNthCalledWith(1, {
        data: expect.objectContaining({
          orderId: 'ord-mixed-1',
          method: PaymentMethod.CASH,
          kind: PaymentKind.REFUND,
          amount: 40, // 60 - 20 prior cash refund
          status: PaymentStatus.COMPLETED,
          reference: 'cancel:ord-mixed-1:CASH',
          posSessionId: 'sess-canceller-open',
        }),
      });
      expect(tx.payment.create).toHaveBeenNthCalledWith(2, {
        data: expect.objectContaining({
          orderId: 'ord-mixed-1',
          method: PaymentMethod.CREDIT_CARD,
          kind: PaymentKind.REFUND,
          amount: 40,
          status: PaymentStatus.COMPLETED,
          reference: 'cancel:ord-mixed-1:CREDIT_CARD',
        }),
      });
      // Card refund must NOT have posSessionId
      expect(
        tx.payment.create.mock.calls[1][0].data.posSessionId,
      ).toBeUndefined();
      expect((result as { refundedAmount?: number }).refundedAmount).toBe(80);
      expect(
        (result as { cardRefundRequired?: boolean }).cardRefundRequired,
      ).toBe(true);
    });

    it('records STORE_CREDIT REFUND + CASH REFUND on cancel of exchange order, and omits posSessionId when canceller has no open session', async () => {
      tx.posSession.findFirst.mockResolvedValue(null);
      tx.order.findUnique.mockResolvedValue({
        ...paidCardOrder,
        id: 'ord-exch-cancel',
        orderNumber: 'PM-EXCH-1',
        totalAmount: 95,
        paidAmount: 95,
        payments: [
          {
            id: 'pay-sc',
            method: PaymentMethod.STORE_CREDIT,
            kind: PaymentKind.CHARGE,
            status: PaymentStatus.COMPLETED,
            amount: 60,
          },
          {
            id: 'pay-cash',
            method: PaymentMethod.CASH,
            kind: PaymentKind.CHARGE,
            status: PaymentStatus.COMPLETED,
            amount: 35,
          },
        ],
      });
      tx.order.updateMany.mockResolvedValue({ count: 1 });

      await service.cancel(
        'ord-exch-cancel',
        'Değişim siparişi iptali',
        'admin-1',
        'admin',
      );

      expect(tx.payment.create).toHaveBeenCalledTimes(2);
      expect(tx.payment.create).toHaveBeenNthCalledWith(1, {
        data: expect.objectContaining({
          method: PaymentMethod.STORE_CREDIT,
          kind: PaymentKind.REFUND,
          amount: 60,
          reference: 'cancel:ord-exch-cancel:STORE_CREDIT',
        }),
      });
      expect(tx.payment.create).toHaveBeenNthCalledWith(2, {
        data: expect.objectContaining({
          method: PaymentMethod.CASH,
          kind: PaymentKind.REFUND,
          amount: 35,
          reference: 'cancel:ord-exch-cancel:CASH',
        }),
      });
      expect(
        tx.payment.create.mock.calls[0][0].data.posSessionId,
      ).toBeUndefined();
      expect(
        tx.payment.create.mock.calls[1][0].data.posSessionId,
      ).toBeUndefined();
    });
  });

  describe('Fix round - addPayment STORE_CREDIT rejection & CASH posSessionId linkage', () => {
    it('rejects STORE_CREDIT in both AddPaymentDto validation and OrdersService.addPayment', async () => {
      const pipe = new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      });

      await expect(
        pipe.transform(
          { method: PaymentMethod.STORE_CREDIT, amount: 50 },
          { type: 'body', metatype: AddPaymentDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        service.addPayment(
          'ord-1',
          {
            method:
              PaymentMethod.STORE_CREDIT as unknown as AddPaymentDto['method'],
            amount: 50,
          },
          'admin-1',
        ),
      ).rejects.toThrow(
        new BadRequestException(
          'Mağaza kredisi yalnızca değişim akışıyla kullanılabilir',
        ),
      );
      expect(tx.payment.create).not.toHaveBeenCalled();
    });

    it('links active posSessionId on CASH addPayment (both create and pending update), skips for CREDIT_CARD', async () => {
      tx.posSession.findFirst.mockResolvedValue({ id: 'sess-cashier-1' });
      tx.order.findUnique.mockResolvedValueOnce({
        id: 'ord-cash-1',
        orderNumber: 'PM-CASH-1',
        status: OrderStatus.PENDING,
        totalAmount: 200,
        paidAmount: 0,
        payments: [],
      });

      await service.addPayment(
        'ord-cash-1',
        { method: PaymentMethod.CASH, amount: 100 },
        'cashier-1',
      );

      expect(tx.posSession.findFirst).toHaveBeenCalledWith({
        where: { userId: 'cashier-1', closedAt: null },
        orderBy: { openedAt: 'desc' },
        select: { id: true },
      });
      expect(tx.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          orderId: 'ord-cash-1',
          method: PaymentMethod.CASH,
          amount: 100,
          posSessionId: 'sess-cashier-1',
        }),
      });

      // Settling a matching PENDING payment with CASH also links posSessionId
      tx.order.findUnique.mockResolvedValueOnce({
        id: 'ord-cash-pending',
        orderNumber: 'PM-CASH-2',
        status: OrderStatus.PENDING,
        totalAmount: 150,
        paidAmount: 0,
        payments: [
          {
            id: 'pay-pending-1',
            method: PaymentMethod.CASH,
            kind: PaymentKind.CHARGE,
            status: PaymentStatus.PENDING,
            amount: 150,
          },
        ],
      });

      await service.addPayment(
        'ord-cash-pending',
        { method: PaymentMethod.CASH, amount: 150 },
        'cashier-1',
      );

      expect(tx.payment.update).toHaveBeenCalledWith({
        where: { id: 'pay-pending-1' },
        data: expect.objectContaining({
          status: PaymentStatus.COMPLETED,
          posSessionId: 'sess-cashier-1',
        }),
      });

      // CREDIT_CARD addPayment does NOT link posSessionId
      tx.payment.create.mockClear();
      tx.posSession.findFirst.mockClear();
      tx.order.findUnique.mockResolvedValueOnce({
        id: 'ord-card-1',
        orderNumber: 'PM-CARD-1',
        status: OrderStatus.PENDING,
        totalAmount: 200,
        paidAmount: 0,
        payments: [],
      });

      await service.addPayment(
        'ord-card-1',
        { method: PaymentMethod.CREDIT_CARD, amount: 200 },
        'cashier-1',
      );

      expect(tx.posSession.findFirst).not.toHaveBeenCalled();
      expect(
        tx.payment.create.mock.calls[0][0].data.posSessionId,
      ).toBeUndefined();
    });
  });

  describe('Batch 2 - VAT snapshot, M5 atomic create, M6 CHARGE-only addPayment, L5 sortBy whitelist', () => {
    it('snapshots VAT on Order and OrderItems with proportional order discount allocation and aggregates duplicate variant quantities (M5)', async () => {
      const taxSettingsMock = {
        getTaxRate: jest.fn().mockResolvedValue(20),
      };
      const vatService = new OrdersService(
        prisma as unknown as PrismaService,
        {} as CargoService,
        emailService as unknown as EmailService,
        taxSettingsMock as unknown as TaxSettingsService,
      );

      tx.order.findUnique.mockResolvedValue(null);
      tx.variant.findFirst.mockResolvedValue({
        id: 'var-dup',
        stock: 5,
        price: 100,
        size: 'M',
        color: 'Siyah',
        product: { name: 'Elbise', basePrice: 100, salePrice: null },
      });
      tx.order.create.mockImplementation(({ data }) =>
        Promise.resolve({ id: 'ord-m5', ...data, items: data.items.create }),
      );

      const created = await vatService.create(
        {
          items: [
            { variantId: 'var-dup', quantity: 2 },
            { variantId: 'var-dup', quantity: 1 },
          ],
          discountAmount: 60, // 300 - 60 = 240 -> VAT @20% = 40.00
        },
        'admin-1',
        'admin',
      );

      expect(taxSettingsMock.getTaxRate).toHaveBeenCalledTimes(1);
      // Aggregated conditional decrement: 2 + 1 = 3 in a single updateMany
      expect(tx.variant.updateMany).toHaveBeenCalledTimes(1);
      expect(tx.variant.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'var-dup',
          stock: { gte: 3 },
          product: { deletedAt: null },
        },
        data: { stock: { decrement: 3 } },
      });
      const orderData = tx.order.create.mock.calls[0][0].data;
      expect(orderData.taxRate).toBe(20);
      expect(orderData.taxAmount).toBe(40);
      const sumLineVat = Number(
        orderData.items.create
          .reduce((s: number, i: { taxAmount: number }) => s + i.taxAmount, 0)
          .toFixed(2),
      );
      expect(sumLineVat).toBe(40);
      expect(created.taxAmount).toBe(40);
    });

    it('M6 - addPayment counts only CHARGE COMPLETED payments and ignores REFUND payments', async () => {
      tx.order.findUnique.mockResolvedValue({
        id: 'ord-m6',
        orderNumber: 'PM-M6',
        status: OrderStatus.CONFIRMED,
        totalAmount: 200,
        paidAmount: 100,
        payments: [
          {
            id: 'pay-chg',
            kind: PaymentKind.CHARGE,
            status: PaymentStatus.COMPLETED,
            method: PaymentMethod.CASH,
            amount: 100,
            createdAt: new Date('2026-05-01T10:00:00Z'),
          },
          {
            id: 'pay-ref',
            kind: PaymentKind.REFUND,
            status: PaymentStatus.COMPLETED,
            method: PaymentMethod.CASH,
            amount: 100,
            createdAt: new Date('2026-05-01T11:00:00Z'),
          },
        ],
      });

      await service.addPayment(
        'ord-m6',
        { method: PaymentMethod.CASH, amount: 100 },
        'admin-1',
      );

      // Remaining was 200 - 100 (CHARGE only, ignoring 100 REFUND) = 100 -> adding 100 succeeds
      expect(tx.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          orderId: 'ord-m6',
          kind: PaymentKind.CHARGE,
          amount: 100,
          status: PaymentStatus.COMPLETED,
        }),
      });
    });

    it('L5 - whitelists sortBy (createdAt, totalAmount, orderNumber, status) in OrderQueryDto and findAll', async () => {
      const pipe = new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      });

      await expect(
        pipe.transform(
          { sortBy: 'customerId' },
          { type: 'query', metatype: OrderQueryDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        pipe.transform(
          { sortBy: 'totalAmount', sortOrder: 'asc' },
          { type: 'query', metatype: OrderQueryDto },
        ),
      ).resolves.toMatchObject({ sortBy: 'totalAmount', sortOrder: 'asc' });

      await expect(
        service.findAll({ sortBy: 'password' as any }),
      ).rejects.toBeInstanceOf(BadRequestException);

      await service.findAll({ sortBy: 'orderNumber', sortOrder: 'asc' });
      expect(prisma.order.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { orderNumber: 'asc' },
        }),
      );
    });
  });

  describe('Batch 2 Step B2 (E) - cancelUnpaidExpired transactional & multi-instance safety', () => {
    it('cancels expired PENDING/PENDING order atomically, restocks items, and releases coupon when count === 1', async () => {
      tx.order.findUnique.mockResolvedValue({
        id: 'ord-exp-1',
        orderNumber: 'PM-EXP-1',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        reservationExpiresAt: new Date(Date.now() - 60_000),
        couponCode: 'WELCOME10',
        notes: null,
        items: [
          { variantId: 'var-1', quantity: 2 },
          { variantId: 'var-2', quantity: 1 },
        ],
        payments: [],
        paymentAttempts: [],
        returns: [],
      });
      tx.order.updateMany.mockResolvedValue({ count: 1 });

      const cancelled = await service.cancelUnpaidExpired('ord-exp-1');

      expect(cancelled).toBe(true);
      expect(tx.$queryRaw).toHaveBeenCalled();
      expect(tx.order.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'ord-exp-1',
          status: OrderStatus.PENDING,
          paymentStatus: PaymentStatus.PENDING,
          reservationExpiresAt: { lt: expect.any(Date) },
        },
        data: expect.objectContaining({
          status: OrderStatus.CANCELLED,
          reservationExpiresAt: null,
        }),
      });
      expect(tx.variant.update).toHaveBeenCalledWith({
        where: { id: 'var-1' },
        data: { stock: { increment: 2 } },
      });
      expect(tx.variant.update).toHaveBeenCalledWith({
        where: { id: 'var-2' },
        data: { stock: { increment: 1 } },
      });
      expect(tx.coupon.updateMany).toHaveBeenCalledWith({
        where: { code: 'WELCOME10', usageCount: { gt: 0 } },
        data: { usageCount: { decrement: 1 } },
      });
      expect(tx.payment.updateMany).toHaveBeenCalledWith({
        where: {
          orderId: 'ord-exp-1',
          status: PaymentStatus.PENDING,
          kind: PaymentKind.CHARGE,
        },
        data: {
          status: PaymentStatus.FAILED,
          notes: expect.stringMatching(/rezervasyon süresi dolduğu/i),
        },
      });
    });

    it('skips restock & coupon release when another API instance already updated/paid the order (count === 0)', async () => {
      tx.order.findUnique.mockResolvedValue({
        id: 'ord-exp-race',
        orderNumber: 'PM-EXP-RACE',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        reservationExpiresAt: new Date(Date.now() - 60_000),
        couponCode: 'WELCOME10',
        notes: null,
        items: [{ variantId: 'var-1', quantity: 3 }],
        payments: [],
        paymentAttempts: [],
        returns: [],
      });
      tx.order.updateMany.mockResolvedValue({ count: 0 });

      const cancelled = await service.cancelUnpaidExpired('ord-exp-race');

      expect(cancelled).toBe(false);
      expect(tx.variant.update).not.toHaveBeenCalled();
      expect(tx.coupon.updateMany).not.toHaveBeenCalled();
    });

    it('O2 - skips cancellation when an INITIALIZED paymentAttempt exists directly on tx.paymentAttempt', async () => {
      tx.order.findUnique.mockResolvedValue({
        id: 'ord-exp-open-att',
        orderNumber: 'PM-EXP-ATT',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        reservationExpiresAt: new Date(Date.now() - 60_000),
        couponCode: null,
        notes: null,
        items: [{ variantId: 'var-1', quantity: 1 }],
        payments: [],
        paymentAttempts: [
          { id: 'att-open-1', status: PaymentAttemptStatus.INITIALIZED },
        ],
        returns: [],
      });

      const cancelled = await service.cancelUnpaidExpired('ord-exp-open-att');

      expect(cancelled).toBe(false);
      expect(tx.order.updateMany).not.toHaveBeenCalled();
      expect(tx.variant.update).not.toHaveBeenCalled();
    });
  });

  describe('F3e - cancelUnpaidPendingOrder (müşteri iptali, ortak akış)', () => {
    const cardPendingOrder = (overrides: Record<string, unknown> = {}) => ({
      id: 'ord-cus-1',
      orderNumber: 'PM-CUS-1',
      customerId: 'cust-1',
      status: OrderStatus.PENDING,
      paymentStatus: PaymentStatus.PENDING,
      reservationExpiresAt: new Date(Date.now() + 30 * 60_000),
      couponCode: 'WELCOME10',
      notes: null,
      items: [{ variantId: 'var-1', quantity: 2 }],
      payments: [
        {
          id: 'pay-1',
          method: PaymentMethod.CREDIT_CARD,
          kind: PaymentKind.CHARGE,
          status: PaymentStatus.PENDING,
        },
      ],
      paymentAttempts: [],
      returns: [],
      ...overrides,
    });

    it('cancels under row lock, restocks, releases coupon, closes pending payment/attempt and writes audit', async () => {
      const auditLogs = { log: jest.fn().mockResolvedValue(undefined) };
      const svc = new OrdersService(
        prisma as unknown as PrismaService,
        {} as CargoService,
        emailService as unknown as EmailService,
        undefined,
        undefined,
        auditLogs as unknown as AuditLogsService,
      );
      tx.order.findUnique.mockResolvedValue(
        cardPendingOrder({
          paymentAttempts: [
            { id: 'att-1', status: PaymentAttemptStatus.INITIALIZED },
          ],
        }),
      );
      tx.order.updateMany.mockResolvedValue({ count: 1 });

      const result = await svc.cancelUnpaidPendingOrder('ord-cus-1', {
        trigger: 'CUSTOMER_REQUEST',
        customerId: 'cust-1',
      });

      expect(result).toEqual({
        outcome: 'CANCELLED',
        orderNumber: 'PM-CUS-1',
      });
      expect(tx.$queryRaw).toHaveBeenCalled();
      const [strings] = tx.$queryRaw.mock.calls[0];
      expect(strings.join('')).toMatch(/FOR UPDATE/);
      expect(tx.order.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'ord-cus-1',
          status: OrderStatus.PENDING,
          paymentStatus: PaymentStatus.PENDING,
        },
        data: expect.objectContaining({
          status: OrderStatus.CANCELLED,
          reservationExpiresAt: null,
          notes: expect.stringMatching(/MÜŞTERİ İPTALİ/),
        }),
      });
      expect(tx.variant.update).toHaveBeenCalledWith({
        where: { id: 'var-1' },
        data: { stock: { increment: 2 } },
      });
      expect(tx.coupon.updateMany).toHaveBeenCalledWith({
        where: { code: 'WELCOME10', usageCount: { gt: 0 } },
        data: { usageCount: { decrement: 1 } },
      });
      expect(tx.payment.updateMany).toHaveBeenCalledWith({
        where: {
          orderId: 'ord-cus-1',
          status: PaymentStatus.PENDING,
          kind: PaymentKind.CHARGE,
        },
        data: expect.objectContaining({ status: PaymentStatus.FAILED }),
      });
      expect(tx.paymentAttempt.updateMany).toHaveBeenCalledWith({
        where: {
          orderId: 'ord-cus-1',
          status: PaymentAttemptStatus.INITIALIZED,
        },
        data: { status: PaymentAttemptStatus.EXPIRED },
      });
      expect(auditLogs.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'ORDER_CUSTOMER_CANCELLED_PENDING',
          resource: 'Order',
          resourceId: 'ord-cus-1',
        }),
      );
    });

    it("returns NOT_FOUND for another customer's order without touching anything", async () => {
      tx.order.findUnique.mockResolvedValue(cardPendingOrder());

      const result = await service.cancelUnpaidPendingOrder('ord-cus-1', {
        trigger: 'CUSTOMER_REQUEST',
        customerId: 'cust-other',
      });

      expect(result.outcome).toBe('NOT_FOUND');
      expect(tx.order.updateMany).not.toHaveBeenCalled();
      expect(tx.variant.update).not.toHaveBeenCalled();
    });

    it('is idempotent for an already CANCELLED order', async () => {
      tx.order.findUnique.mockResolvedValue(
        cardPendingOrder({ status: OrderStatus.CANCELLED }),
      );

      const result = await service.cancelUnpaidPendingOrder('ord-cus-1', {
        trigger: 'CUSTOMER_REQUEST',
        customerId: 'cust-1',
      });

      expect(result.outcome).toBe('ALREADY_CANCELLED');
      expect(tx.order.updateMany).not.toHaveBeenCalled();
      expect(tx.variant.update).not.toHaveBeenCalled();
    });

    it('re-reads status under lock: paid (webhook won) order => PAYMENT_IN_PROGRESS, no restock', async () => {
      tx.order.findUnique.mockResolvedValue(
        cardPendingOrder({
          status: OrderStatus.CONFIRMED,
          paymentStatus: PaymentStatus.COMPLETED,
        }),
      );

      const result = await service.cancelUnpaidPendingOrder('ord-cus-1', {
        trigger: 'CUSTOMER_REQUEST',
        customerId: 'cust-1',
      });

      expect(result.outcome).toBe('PAYMENT_IN_PROGRESS');
      expect(tx.order.updateMany).not.toHaveBeenCalled();
      expect(tx.variant.update).not.toHaveBeenCalled();
      expect(tx.coupon.updateMany).not.toHaveBeenCalled();
    });

    it('treats a SUCCEEDED attempt as payment in progress even if order row is still PENDING', async () => {
      tx.order.findUnique.mockResolvedValue(
        cardPendingOrder({
          paymentAttempts: [
            { id: 'att-x', status: PaymentAttemptStatus.SUCCEEDED },
          ],
        }),
      );

      const result = await service.cancelUnpaidPendingOrder('ord-cus-1', {
        trigger: 'CUSTOMER_REQUEST',
        customerId: 'cust-1',
      });

      expect(result.outcome).toBe('PAYMENT_IN_PROGRESS');
      expect(tx.order.updateMany).not.toHaveBeenCalled();
    });

    it.each([
      PaymentAttemptStatus.REFUND_REQUIRED,
      PaymentAttemptStatus.REFUND_IN_PROGRESS,
      PaymentAttemptStatus.REFUNDED,
    ])(
      'F3f - allows reservation expiry job to cancel expired PENDING order with %s attempt and restocks items',
      async (attemptStatus) => {
        tx.order.findUnique.mockResolvedValue(
          cardPendingOrder({
            id: 'ord-exp-refund',
            orderNumber: 'PM-EXP-REFUND',
            reservationExpiresAt: new Date(Date.now() - 60_000),
            paymentAttempts: [{ id: 'att-ref-1', status: attemptStatus }],
          }),
        );
        tx.order.updateMany.mockResolvedValue({ count: 1 });

        const cancelled = await service.cancelUnpaidExpired('ord-exp-refund');

        expect(cancelled).toBe(true);
        expect(tx.order.updateMany).toHaveBeenCalledWith({
          where: {
            id: 'ord-exp-refund',
            status: OrderStatus.PENDING,
            paymentStatus: PaymentStatus.PENDING,
            reservationExpiresAt: { lt: expect.any(Date) },
          },
          data: expect.objectContaining({
            status: OrderStatus.CANCELLED,
            reservationExpiresAt: null,
          }),
        });
        expect(tx.variant.update).toHaveBeenCalledWith({
          where: { id: 'var-1' },
          data: { stock: { increment: 2 } },
        });
        expect(tx.coupon.updateMany).toHaveBeenCalledWith({
          where: { code: 'WELCOME10', usageCount: { gt: 0 } },
          data: { usageCount: { decrement: 1 } },
        });
      },
    );

    it.each([
      PaymentAttemptStatus.REFUND_REQUIRED,
      PaymentAttemptStatus.REFUND_IN_PROGRESS,
      PaymentAttemptStatus.REFUNDED,
    ])(
      'F3f - allows customer cancellation on PENDING card order with %s attempt and restocks items',
      async (attemptStatus) => {
        tx.order.findUnique.mockResolvedValue(
          cardPendingOrder({
            paymentAttempts: [{ id: 'att-ref-2', status: attemptStatus }],
          }),
        );
        tx.order.updateMany.mockResolvedValue({ count: 1 });

        const result = await service.cancelUnpaidPendingOrder('ord-cus-1', {
          trigger: 'CUSTOMER_REQUEST',
          customerId: 'cust-1',
        });

        expect(result).toEqual({
          outcome: 'CANCELLED',
          orderNumber: 'PM-CUS-1',
        });
        expect(tx.order.updateMany).toHaveBeenCalledTimes(1);
        expect(tx.variant.update).toHaveBeenCalledWith({
          where: { id: 'var-1' },
          data: { stock: { increment: 2 } },
        });
      },
    );

    it('treats a COMPLETED charge payment as payment completed', async () => {
      tx.order.findUnique.mockResolvedValue(
        cardPendingOrder({
          payments: [
            {
              id: 'pay-1',
              method: PaymentMethod.CREDIT_CARD,
              kind: PaymentKind.CHARGE,
              status: PaymentStatus.COMPLETED,
            },
          ],
        }),
      );

      const result = await service.cancelUnpaidPendingOrder('ord-cus-1', {
        trigger: 'CUSTOMER_REQUEST',
        customerId: 'cust-1',
      });

      expect(result.outcome).toBe('PAYMENT_IN_PROGRESS');
    });

    it('rejects non-card (cash on delivery) pending orders as NOT_CANCELLABLE', async () => {
      tx.order.findUnique.mockResolvedValue(
        cardPendingOrder({
          payments: [
            {
              id: 'pay-1',
              method: PaymentMethod.CASH,
              kind: PaymentKind.CHARGE,
              status: PaymentStatus.PENDING,
            },
          ],
        }),
      );

      const result = await service.cancelUnpaidPendingOrder('ord-cus-1', {
        trigger: 'CUSTOMER_REQUEST',
        customerId: 'cust-1',
      });

      expect(result.outcome).toBe('NOT_CANCELLABLE');
      expect(tx.order.updateMany).not.toHaveBeenCalled();
    });

    it('maps a lost race on the conditional updateMany (count 0) to PAYMENT_IN_PROGRESS without restock', async () => {
      tx.order.findUnique.mockResolvedValue(cardPendingOrder());
      tx.order.updateMany.mockResolvedValue({ count: 0 });

      const result = await service.cancelUnpaidPendingOrder('ord-cus-1', {
        trigger: 'CUSTOMER_REQUEST',
        customerId: 'cust-1',
      });

      expect(result.outcome).toBe('PAYMENT_IN_PROGRESS');
      expect(tx.variant.update).not.toHaveBeenCalled();
      expect(tx.coupon.updateMany).not.toHaveBeenCalled();
    });

    it('expiry trigger still skips orders with an open payment attempt', async () => {
      tx.order.findUnique.mockResolvedValue(
        cardPendingOrder({
          paymentAttempts: [
            { id: 'att-1', status: PaymentAttemptStatus.INITIALIZED },
          ],
        }),
      );

      const result = await service.cancelUnpaidPendingOrder('ord-cus-1', {
        trigger: 'RESERVATION_EXPIRED',
      });

      expect(result.outcome).toBe('SKIPPED');
      expect(tx.order.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('F1a - Admin cancel provider card refund behavior', () => {
    const providerPaidCardOrder = {
      id: 'ord-card-prov-1',
      orderNumber: 'PM-PROV-1',
      status: OrderStatus.CONFIRMED,
      paymentStatus: PaymentStatus.COMPLETED,
      paidAmount: 450,
      totalAmount: 450,
      couponCode: null,
      notes: '',
      items: [{ variantId: 'var-1', quantity: 1 }],
      payments: [
        {
          id: 'pay-card-prov-1',
          method: PaymentMethod.CREDIT_CARD,
          kind: PaymentKind.CHARGE,
          status: PaymentStatus.COMPLETED,
          amount: 450,
          provider: 'iyzico',
          providerPaymentId: 'iyz-pay-450',
          attemptId: 'att-450',
        },
      ],
      returns: [],
    };

    it('does NOT cancel order or set paymentStatus REFUNDED when provider card refund fails', async () => {
      const paymentServiceMock = {
        refundOrderCardPayment: jest.fn().mockResolvedValue({
          status: 'FAILURE',
          errorMessage: 'Banka iade reddetti',
        }),
      };
      const serviceWithPayment = new OrdersService(
        prisma as unknown as PrismaService,
        {} as CargoService,
        emailService as unknown as EmailService,
        undefined,
        paymentServiceMock as unknown as PaymentService,
      );

      prisma.order.findUnique.mockResolvedValueOnce(providerPaidCardOrder);

      await expect(
        serviceWithPayment.cancel(
          'ord-card-prov-1',
          'Müşteri iptali',
          'admin-1',
          'admin',
        ),
      ).rejects.toThrow(/Banka iade reddetti/);

      expect(paymentServiceMock.refundOrderCardPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          orderId: 'ord-card-prov-1',
          providerPaymentId: 'iyz-pay-450',
          attemptId: 'att-450',
          amount: 450,
          isPartial: false,
        }),
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(tx.order.updateMany).not.toHaveBeenCalled();
      expect(tx.payment.create).not.toHaveBeenCalled();
    });

    it('cancels order, marks REFUNDED, and creates REFUND payment when provider card refund succeeds', async () => {
      const paymentServiceMock = {
        refundOrderCardPayment: jest.fn().mockResolvedValue({
          status: 'SUCCESS',
          action: 'CANCELLED',
          provider: 'iyzico',
          providerRefId: 'iyz-cancel-450',
        }),
      };
      const serviceWithPayment = new OrdersService(
        prisma as unknown as PrismaService,
        {} as CargoService,
        emailService as unknown as EmailService,
        undefined,
        paymentServiceMock as unknown as PaymentService,
      );

      prisma.order.findUnique.mockResolvedValueOnce(providerPaidCardOrder);
      tx.order.findUnique.mockResolvedValueOnce(providerPaidCardOrder);
      tx.order.updateMany.mockResolvedValueOnce({ count: 1 });

      const result = await serviceWithPayment.cancel(
        'ord-card-prov-1',
        'Müşteri iptali',
        'admin-1',
        'admin',
      );

      expect(result.status).toBe(OrderStatus.CANCELLED);
      expect(result.paymentStatus).toBe(PaymentStatus.REFUNDED);
      expect(
        (result as { cardRefundRequired?: boolean }).cardRefundRequired,
      ).toBe(false);
      expect((result as { message?: string }).message).toMatch(
        /ödeme sağlayıcı üzerinden iade edildi/i,
      );
      expect(tx.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          orderId: 'ord-card-prov-1',
          amount: 450,
          method: PaymentMethod.CREDIT_CARD,
          kind: PaymentKind.REFUND,
          status: PaymentStatus.COMPLETED,
          notes: expect.stringContaining('iyz-cancel-450'),
        }),
      });
    });

    it('O3 - throws BadRequest with Turkish uncertain-refund guidance when provider refund returns UNKNOWN', async () => {
      const paymentServiceMock = {
        refundOrderCardPayment: jest.fn().mockResolvedValue({
          status: 'UNKNOWN',
          errorMessage:
            "İade sonucu belirsiz, ödeme sağlayıcı panelinden kontrol edip 'iade doğrulandı' ile iptal edebilirsiniz",
        }),
      };
      const serviceWithPayment = new OrdersService(
        prisma as unknown as PrismaService,
        {} as CargoService,
        emailService as unknown as EmailService,
        undefined,
        paymentServiceMock as unknown as PaymentService,
      );

      prisma.order.findUnique.mockResolvedValueOnce(providerPaidCardOrder);

      await expect(
        serviceWithPayment.cancel(
          'ord-card-prov-1',
          'Müşteri iptali',
          'admin-1',
          'admin',
        ),
      ).rejects.toThrow(
        new BadRequestException(
          "İade sonucu belirsiz, ödeme sağlayıcı panelinden kontrol edip 'iade doğrulandı' ile iptal edebilirsiniz",
        ),
      );

      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(tx.order.updateMany).not.toHaveBeenCalled();
      expect(tx.payment.create).not.toHaveBeenCalled();
    });

    it('Y2 / D-C - logs single-string error with orderId, attemptId, refs and error message when provider refund succeeds but DB transaction fails', async () => {
      const paymentServiceMock = {
        refundOrderCardPayment: jest.fn().mockResolvedValue({
          status: 'SUCCESS',
          action: 'CANCELLED',
          provider: 'iyzico',
          providerRefId: 'iyz-cancel-450',
        }),
      };
      const serviceWithPayment = new OrdersService(
        prisma as unknown as PrismaService,
        {} as CargoService,
        emailService as unknown as EmailService,
        undefined,
        paymentServiceMock as unknown as PaymentService,
      );
      const errorSpy = jest
        .spyOn((serviceWithPayment as any).logger, 'error')
        .mockImplementation();

      prisma.order.findUnique.mockResolvedValueOnce(providerPaidCardOrder);
      prisma.$transaction.mockRejectedValueOnce(
        new Error('DB connection lost'),
      );

      await expect(
        serviceWithPayment.cancel(
          'ord-card-prov-1',
          'Müşteri iptali',
          'admin-1',
          'admin',
        ),
      ).rejects.toThrow('DB connection lost');

      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy.mock.calls[0]).toHaveLength(1);
      const loggedMessage = errorSpy.mock.calls[0][0] as string;
      expect(loggedMessage).toContain(
        'SAĞLAYICIDA İADE EDİLDİ, SİPARİŞ İPTAL EDİLEMEDİ',
      );
      expect(loggedMessage).toContain('orderId=ord-card-prov-1');
      expect(loggedMessage).toContain('attemptId=att-450');
      expect(loggedMessage).toContain('refs=iyz-cancel-450');
      expect(loggedMessage).toContain('DB connection lost');
      errorSpy.mockRestore();
    });

    it('O-B - admin cancel with providerRefundConfirmed=true skips provider call, confirms attempt, writes audit log, and cancels order with REFUND record', async () => {
      const paymentServiceMock = {
        refundOrderCardPayment: jest.fn(),
        confirmManualProviderRefund: jest.fn().mockResolvedValue({
          status: 'SUCCESS',
          action: 'REFUNDED',
          provider: 'iyzico',
          providerRefId: 'iyz-pay-450',
          attemptId: 'att-450',
          note: 'İade iyzico panelinde yönetici tarafından doğrulandı (admin-1)',
        }),
      };
      const auditLogsMock = {
        log: jest.fn().mockResolvedValue(undefined),
      };
      const serviceWithPayment = new OrdersService(
        prisma as unknown as PrismaService,
        {} as CargoService,
        emailService as unknown as EmailService,
        undefined,
        paymentServiceMock as unknown as PaymentService,
        auditLogsMock as unknown as AuditLogsService,
      );

      prisma.order.findUnique.mockResolvedValueOnce(providerPaidCardOrder);
      tx.order.findUnique.mockResolvedValueOnce(providerPaidCardOrder);
      tx.order.updateMany.mockResolvedValueOnce({ count: 1 });

      const result = await serviceWithPayment.cancel(
        'ord-card-prov-1',
        'iyzico panelinde iade doğrulandı',
        'admin-1',
        'admin',
        { providerRefundConfirmed: true },
      );

      expect(paymentServiceMock.refundOrderCardPayment).not.toHaveBeenCalled();
      expect(
        paymentServiceMock.confirmManualProviderRefund,
      ).toHaveBeenCalledWith({
        orderId: 'ord-card-prov-1',
        providerPaymentId: 'iyz-pay-450',
        attemptId: 'att-450',
        userId: 'admin-1',
      });
      expect(auditLogsMock.log).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'admin-1',
          action: 'MANUAL_PROVIDER_REFUND_CONFIRMED',
          resource: 'Order',
          resourceId: 'ord-card-prov-1',
          newData: expect.objectContaining({
            providerRefundConfirmed: true,
            note: 'İade iyzico panelinde yönetici tarafından doğrulandı (admin-1)',
          }),
        }),
      );
      expect(result.status).toBe(OrderStatus.CANCELLED);
      expect(result.paymentStatus).toBe(PaymentStatus.REFUNDED);
      expect(tx.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          orderId: 'ord-card-prov-1',
          amount: 450,
          method: PaymentMethod.CREDIT_CARD,
          kind: PaymentKind.REFUND,
          status: PaymentStatus.COMPLETED,
        }),
      });
    });

    it('O-B - rejects providerRefundConfirmed=true with 403 Forbidden for manager role', async () => {
      const paymentServiceMock = {
        refundOrderCardPayment: jest.fn(),
        confirmManualProviderRefund: jest.fn(),
      };
      const serviceWithPayment = new OrdersService(
        prisma as unknown as PrismaService,
        {} as CargoService,
        emailService as unknown as EmailService,
        undefined,
        paymentServiceMock as unknown as PaymentService,
      );

      await expect(
        serviceWithPayment.cancel(
          'ord-card-prov-1',
          'Müşteri iptali',
          'manager-1',
          'manager',
          { providerRefundConfirmed: true },
        ),
      ).rejects.toThrow(ForbiddenException);

      expect(paymentServiceMock.refundOrderCardPayment).not.toHaveBeenCalled();
      expect(
        paymentServiceMock.confirmManualProviderRefund,
      ).not.toHaveBeenCalled();
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('O-B - rejects providerRefundConfirmed=true with 400 BadRequest when attempt is not REFUND_REQUIRED', async () => {
      const paymentServiceMock = {
        refundOrderCardPayment: jest.fn(),
        confirmManualProviderRefund: jest
          .fn()
          .mockRejectedValue(
            new BadRequestException(
              'Sağlayıcı iade doğrulaması yalnızca REFUND_REQUIRED durumundaki ödeme denemeleri için yapılabilir',
            ),
          ),
      };
      const serviceWithPayment = new OrdersService(
        prisma as unknown as PrismaService,
        {} as CargoService,
        emailService as unknown as EmailService,
        undefined,
        paymentServiceMock as unknown as PaymentService,
      );

      prisma.order.findUnique.mockResolvedValueOnce(providerPaidCardOrder);

      await expect(
        serviceWithPayment.cancel(
          'ord-card-prov-1',
          'Müşteri iptali',
          'admin-1',
          'admin',
          { providerRefundConfirmed: true },
        ),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('O-B - OrdersController.cancel passes providerRefundConfirmed from CancelOrderDto to OrdersService.cancel', async () => {
      const pipe = new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      });
      const dto = (await pipe.transform(
        { reason: 'Panel doğrulaması', providerRefundConfirmed: true },
        { type: 'body', metatype: CancelOrderDto },
      )) as CancelOrderDto;

      expect(dto.reason).toBe('Panel doğrulaması');
      expect(dto.providerRefundConfirmed).toBe(true);

      const ordersServiceMock = {
        cancel: jest.fn().mockResolvedValue({ status: OrderStatus.CANCELLED }),
      };
      const controller = new OrdersController(
        ordersServiceMock as unknown as OrdersService,
        {} as OrderNotesService,
      );

      await controller.cancel('ord-card-prov-1', dto, {
        id: 'admin-1',
        role: { name: 'admin' },
      });

      expect(ordersServiceMock.cancel).toHaveBeenCalledWith(
        'ord-card-prov-1',
        'Panel doğrulaması',
        'admin-1',
        'admin',
        { providerRefundConfirmed: true },
      );
    });

    it('F1d - findOne returns shippingTaxAmount as number and sanitized paymentAttempts ordered newest-first', async () => {
      const older = new Date('2026-12-06T09:00:00.000Z');
      const newer = new Date('2026-12-06T09:15:00.000Z');

      prisma.order.findUnique.mockResolvedValueOnce({
        id: 'ord-detail-1',
        orderNumber: 'PM-20261206-99999',
        shippingCost: '29.99',
        shippingTaxAmount: '5.00',
        shippingTaxRate: '20.00',
        totalAmount: '509.99',
        items: [],
        payments: [],
        paymentAttempts: [
          {
            id: 'att-new',
            provider: 'iyzico',
            status: PaymentAttemptStatus.REFUND_REQUIRED,
            price: '509.99',
            paidPrice: '509.99',
            installment: 1,
            providerPaymentId: 'iyz-pay-new',
            errorMessage: 'Zaman aşımı',
            createdAt: newer,
            updatedAt: newer,
            rawResponse: { cardToken: 'secret' },
            token: 'tok-secret',
            itemTransactions: [{ id: 'itx-1' }],
          },
          {
            id: 'att-old',
            provider: 'iyzico',
            status: PaymentAttemptStatus.FAILED,
            price: '509.99',
            paidPrice: null,
            installment: null,
            providerPaymentId: null,
            errorMessage: 'Yetersiz bakiye',
            createdAt: older,
            updatedAt: older,
          },
        ],
      });

      const detail = await service.findOne('ord-detail-1');

      expect(prisma.order.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'ord-detail-1' },
          include: expect.objectContaining({
            paymentAttempts: {
              orderBy: { createdAt: 'desc' },
              select: {
                id: true,
                provider: true,
                status: true,
                price: true,
                paidPrice: true,
                installment: true,
                providerPaymentId: true,
                errorMessage: true,
                createdAt: true,
                updatedAt: true,
              },
            },
          }),
        }),
      );
      expect(detail.shippingTaxAmount).toBe(5);
      expect(detail.paymentAttempts).toEqual([
        {
          id: 'att-new',
          provider: 'iyzico',
          status: PaymentAttemptStatus.REFUND_REQUIRED,
          price: 509.99,
          paidPrice: 509.99,
          installment: 1,
          providerPaymentId: 'iyz-pay-new',
          errorMessage: 'Zaman aşımı',
          createdAt: newer.toISOString(),
          updatedAt: newer.toISOString(),
        },
        {
          id: 'att-old',
          provider: 'iyzico',
          status: PaymentAttemptStatus.FAILED,
          price: 509.99,
          paidPrice: null,
          installment: null,
          providerPaymentId: null,
          errorMessage: 'Yetersiz bakiye',
          createdAt: older.toISOString(),
          updatedAt: older.toISOString(),
        },
      ]);
      expect((detail.paymentAttempts[0] as any).rawResponse).toBeUndefined();
      expect((detail.paymentAttempts[0] as any).token).toBeUndefined();
      expect(
        (detail.paymentAttempts[0] as any).itemTransactions,
      ).toBeUndefined();
    });
  });
});
