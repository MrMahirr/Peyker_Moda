import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  ValidationPipe,
} from '@nestjs/common';
import {
  OrderSource,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  TransactionType,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CargoService } from '../cargo/cargo.service';
import { EmailService } from '../email/email.service';
import { CreateOrderDto } from './dto';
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
    transaction: {
      create: jest.Mock;
    };
    $queryRaw: jest.Mock;
  };
  let prisma: {
    order: {
      findUnique: jest.Mock;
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
      transaction: {
        create: jest.fn().mockResolvedValue({ id: 'tx-refund-1' }),
      },
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'ord-1' }]),
    };

    prisma = {
      order: {
        findUnique: jest.fn(),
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
      payments: [{ method: PaymentMethod.CREDIT_CARD, status: PaymentStatus.PENDING }],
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
      });
      await expect(
        service.updateStatus('ord-1', { status: OrderStatus.DELIVERED }, 'u-1'),
      ).resolves.toMatchObject({ status: OrderStatus.DELIVERED });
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
    ])('rejects cancelling %s order with Turkish return-flow guidance', async (status) => {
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
    });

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

    it('allows admin/manager to cancel paid card order, marks payments REFUNDED, creates RETURN_REFUND EXPENSE, and warns about card provider refund', async () => {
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
      expect(tx.payment.updateMany).toHaveBeenCalledWith({
        where: {
          orderId: 'ord-paid-1',
          status: PaymentStatus.COMPLETED,
        },
        data: {
          status: PaymentStatus.REFUNDED,
        },
      });
      expect(tx.transaction.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          type: TransactionType.EXPENSE,
          category: 'RETURN_REFUND',
          amount: 299.9,
          description: 'Refund for order PM-PAID-1: Sipariş iptali: Müşteri iptal istedi',
          reference: 'PM-PAID-1',
          paymentMethod: PaymentMethod.CREDIT_CARD,
          orderId: 'ord-paid-1',
          userId: 'admin-1',
        }),
      });
      expect(result.paymentStatus).toBe(PaymentStatus.REFUNDED);
      expect((result as { cardRefundRequired?: boolean }).cardRefundRequired).toBe(true);
      expect((result as { message?: string }).message).toMatch(
        /ödeme sağlayıcı panelinden/i,
      );
    });

    it('cancels paid CASH order for manager without card provider warning', async () => {
      tx.order.findUnique.mockResolvedValue({
        ...paidCardOrder,
        id: 'ord-paid-cash',
        orderNumber: 'PM-PAID-CASH',
        payments: [
          {
            id: 'pay-cash-1',
            method: PaymentMethod.CASH,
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

      expect(tx.transaction.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          type: TransactionType.EXPENSE,
          category: 'RETURN_REFUND',
          amount: 150,
          paymentMethod: PaymentMethod.CASH,
          orderId: 'ord-paid-cash',
          userId: 'mgr-1',
        }),
      });
      expect((result as { cardRefundRequired?: boolean }).cardRefundRequired).toBe(false);
    });
  });
});
