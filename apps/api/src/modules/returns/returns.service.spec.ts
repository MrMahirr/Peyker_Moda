import { BadRequestException } from '@nestjs/common';
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ReturnStatus,
  TransactionType,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ReturnsService } from './returns.service';

describe('ReturnsService - prorated refunds, rounding, legacy fallback & concurrency (C3, D1, D3, D4)', () => {
  let service: ReturnsService;
  let prisma: {
    order: {
      findFirst: jest.Mock;
      findMany: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
    };
    return: {
      create: jest.Mock;
      findUnique: jest.Mock;
      findMany: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    returnItem: {
      deleteMany: jest.Mock;
      createMany: jest.Mock;
    };
    variant: { findMany: jest.Mock; update: jest.Mock };
    transaction: { create: jest.Mock };
    payment: { updateMany: jest.Mock };
    $queryRaw: jest.Mock;
    $transaction: jest.Mock;
  };

  beforeEach(() => {
    prisma = {
      order: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      return: {
        create: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      returnItem: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      variant: {
        findMany: jest.fn().mockResolvedValue([]),
        update: jest.fn(),
      },
      transaction: {
        create: jest.fn(),
      },
      payment: {
        updateMany: jest.fn(),
      },
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'ord-1' }]),
      $transaction: jest.fn((cb: (tx: typeof prisma) => Promise<unknown>) =>
        cb(prisma),
      ),
    };

    service = new ReturnsService(prisma as unknown as PrismaService);
  });

  const expectOrderLockQuery = (orderId: string) => {
    expect(prisma.$queryRaw).toHaveBeenCalled();
    const [strings, ...values] = prisma.$queryRaw.mock.calls[0];
    const sql = Array.isArray(strings) ? strings.join('$1') : String(strings);
    expect(sql).toMatch(/SELECT id FROM orders WHERE id = .* FOR UPDATE/i);
    expect(values).toContain(orderId);
  };

  it('prorates unit refund using (totalAmount - shippingCost) / subtotal when order has discount and shipping', async () => {
    // subtotal = 300, order discount = 60, shippingCost = 30 -> totalAmount = 270, paidAmount = 270
    // ratio = (270 - 30) / 300 = 0.8 => unit refund for 100 TL item = 80.00 TL
    prisma.order.findFirst.mockResolvedValue({
      id: 'ord-1',
      orderNumber: 'PM-1001',
      status: OrderStatus.DELIVERED,
      subtotal: 300,
      discountAmount: 60,
      shippingCost: 30,
      totalAmount: 270,
      paidAmount: 270,
      items: [
        { id: 'oi-1', variantId: 'var-1', quantity: 2, total: 200 },
        { id: 'oi-2', variantId: 'var-2', quantity: 1, total: 100 },
      ],
      payments: [{ status: PaymentStatus.COMPLETED, amount: 270 }],
      returns: [],
    });

    prisma.return.create.mockImplementation(({ data }) =>
      Promise.resolve({
        id: 'ret-1',
        ...data,
        items: [{ id: 'ri-1', variantId: 'var-1', quantity: 1, reason: null }],
        order: { items: [], payments: [] },
      }),
    );

    const created = await service.create(
      {
        orderId: 'ord-1',
        reason: 'Beden uymadı',
        items: [{ orderItemId: 'oi-1', variantId: 'var-1', quantity: 1 }],
      },
      'admin-1',
    );

    expect(created.refundAmount).toBe(80);
    expectOrderLockQuery('ord-1');
  });

  it('prorates unitRefundAmount and caps returnableAmount in getOrderReturnSummary', async () => {
    prisma.order.findMany.mockResolvedValue([
      {
        id: 'ord-1',
        status: OrderStatus.DELIVERED,
        subtotal: 200,
        shippingCost: 20,
        totalAmount: 170, // 50 TL kupon indirimi + 20 TL kargo -> ürün neti 150 TL (ratio = 0.75)
        paidAmount: 170,
        items: [{ id: 'oi-1', variantId: 'var-1', quantity: 2, total: 200 }],
        payments: [{ status: PaymentStatus.COMPLETED, amount: 170 }],
        returns: [],
      },
    ]);

    const summary = await service.getOrderReturnSummary('ord-1');

    expect(summary.returnableItems[0].unitRefundAmount).toBe(75);
    expect(summary.returnableAmount).toBe(150);
  });

  describe('D1 - line-level proration in cents and rounding clamp', () => {
    const baseDiscountedOrder = {
      id: 'ord-round',
      orderNumber: 'PM-ROUND-1',
      status: OrderStatus.DELIVERED,
      subtotal: 285, // 3 x 95
      discountAmount: 10,
      shippingCost: 0,
      totalAmount: 275,
      paidAmount: 275,
      items: [{ id: 'oi-1', variantId: 'var-1', quantity: 3, total: 285 }],
      payments: [{ status: PaymentStatus.COMPLETED, amount: 275 }],
    };

    it('3x95 with 10 TL order discount (paid 275) full return equals exactly 275.00', async () => {
      prisma.order.findFirst.mockResolvedValue({
        ...baseDiscountedOrder,
        returns: [],
      });

      prisma.return.create.mockImplementation(({ data }) =>
        Promise.resolve({
          id: 'ret-full',
          ...data,
          items: [{ id: 'ri-1', variantId: 'var-1', quantity: 3, reason: null }],
          order: { items: [], payments: [] },
        }),
      );

      const created = await service.create(
        {
          orderId: 'ord-round',
          reason: 'Tam iade',
          items: [{ orderItemId: 'oi-1', variantId: 'var-1', quantity: 3 }],
        },
        'admin-1',
      );

      expect(created.refundAmount).toBe(275);
    });

    it('3x95 with 10 TL discount: returning 2 units then 1 unit sums to exactly 275.00', async () => {
      prisma.order.findFirst.mockResolvedValue({
        ...baseDiscountedOrder,
        returns: [],
      });
      prisma.return.create.mockImplementation(({ data }) =>
        Promise.resolve({
          id: 'ret-part-1',
          ...data,
          items: [{ id: 'ri-1', variantId: 'var-1', quantity: 2, reason: null }],
          order: { items: [], payments: [] },
        }),
      );

      const first = await service.create(
        {
          orderId: 'ord-round',
          reason: '2 adet iade',
          items: [{ orderItemId: 'oi-1', variantId: 'var-1', quantity: 2 }],
        },
        'admin-1',
      );
      expect(first.refundAmount).toBe(183.33);

      // İkinci iade: kalan 1 adet
      prisma.order.findFirst.mockResolvedValue({
        ...baseDiscountedOrder,
        returns: [
          {
            id: 'ret-part-1',
            status: ReturnStatus.COMPLETED,
            refundAmount: first.refundAmount,
            createdAt: new Date(),
            updatedAt: new Date(),
            items: [{ variantId: 'var-1', quantity: 2, reason: null }],
          },
        ],
      });
      prisma.return.create.mockImplementation(({ data }) =>
        Promise.resolve({
          id: 'ret-part-2',
          ...data,
          items: [{ id: 'ri-2', variantId: 'var-1', quantity: 1, reason: null }],
          order: { items: [], payments: [] },
        }),
      );

      const second = await service.create(
        {
          orderId: 'ord-round',
          reason: 'Kalan 1 adet iade',
          items: [{ orderItemId: 'oi-1', variantId: 'var-1', quantity: 1 }],
        },
        'admin-1',
      );
      expect(second.refundAmount).toBe(91.67);
      expect(
        Number(
          (Number(first.refundAmount) + Number(second.refundAmount)).toFixed(2),
        ),
      ).toBe(275);
    });

    it('3x95 with 10 TL discount: 1+1+1 returns clamp final unit to paid - committed so total is 275.00', async () => {
      prisma.order.findFirst.mockResolvedValue({
        ...baseDiscountedOrder,
        returns: [
          {
            id: 'ret-1',
            status: ReturnStatus.COMPLETED,
            refundAmount: 91.67,
            createdAt: new Date(),
            updatedAt: new Date(),
            items: [{ variantId: 'var-1', quantity: 1, reason: null }],
          },
          {
            id: 'ret-2',
            status: ReturnStatus.COMPLETED,
            refundAmount: 91.67,
            createdAt: new Date(),
            updatedAt: new Date(),
            items: [{ variantId: 'var-1', quantity: 1, reason: null }],
          },
        ],
      });
      prisma.return.create.mockImplementation(({ data }) =>
        Promise.resolve({
          id: 'ret-3',
          ...data,
          items: [{ id: 'ri-3', variantId: 'var-1', quantity: 1, reason: null }],
          order: { items: [], payments: [] },
        }),
      );

      const third = await service.create(
        {
          orderId: 'ord-round',
          reason: 'Son 1 adet',
          items: [{ orderItemId: 'oi-1', variantId: 'var-1', quantity: 1 }],
        },
        'admin-1',
      );

      expect(third.refundAmount).toBe(91.66);
      expect(
        Number((91.67 + 91.67 + Number(third.refundAmount)).toFixed(2)),
      ).toBe(275);
    });
  });

  it('rejects return when cumulative APPROVED/COMPLETED refunds + new refund exceed paidAmount', async () => {
    prisma.order.findFirst.mockResolvedValue({
      id: 'ord-1',
      orderNumber: 'PM-1002',
      status: OrderStatus.COMPLETED,
      subtotal: 200,
      shippingCost: 0,
      totalAmount: 200,
      paidAmount: 150, // kısmi ödenmiş
      items: [{ id: 'oi-1', variantId: 'var-1', quantity: 2, total: 200 }],
      payments: [{ status: PaymentStatus.COMPLETED, amount: 150 }],
      returns: [
        {
          id: 'ret-prev',
          status: ReturnStatus.COMPLETED,
          refundAmount: 100,
          createdAt: new Date(),
          updatedAt: new Date(),
          items: [{ variantId: 'var-1', quantity: 1, reason: null }],
        },
      ],
    });

    await expect(
      service.create(
        {
          orderId: 'ord-1',
          reason: 'İade',
          items: [{ orderItemId: 'oi-1', variantId: 'var-1', quantity: 1 }],
        },
        'admin-1',
      ),
    ).rejects.toThrow(/ödenen tutarını aşamaz/i);
    expect(prisma.return.create).not.toHaveBeenCalled();
  });

  describe('D3 - unpaid error & legacy fallback', () => {
    it('rejects return on unpaid order with PENDING payment using Turkish guidance message', async () => {
      prisma.order.findFirst.mockResolvedValue({
        id: 'ord-unpaid',
        orderNumber: 'PM-1003',
        status: OrderStatus.DELIVERED,
        subtotal: 100,
        shippingCost: 0,
        totalAmount: 100,
        paidAmount: 0,
        items: [{ id: 'oi-1', variantId: 'var-1', quantity: 1, total: 100 }],
        payments: [{ status: PaymentStatus.PENDING, amount: 100 }],
        returns: [],
      });

      await expect(
        service.create(
          {
            orderId: 'ord-unpaid',
            reason: 'İade',
            items: [{ orderItemId: 'oi-1', variantId: 'var-1', quantity: 1 }],
          },
          'admin-1',
        ),
      ).rejects.toThrow('Bu sipariş için kayıtlı ödeme yok; önce ödemeyi kaydedin');
    });

    it('uses totalAmount as legacy fallback cap when paidAmount is 0, no payment rows exist, and status is DELIVERED/COMPLETED', async () => {
      prisma.order.findFirst.mockResolvedValue({
        id: 'ord-legacy-no-pay',
        orderNumber: 'PM-LEG-1',
        status: OrderStatus.DELIVERED,
        subtotal: 180,
        shippingCost: 0,
        totalAmount: 180,
        paidAmount: 0,
        items: [{ id: 'oi-1', variantId: 'var-1', quantity: 1, total: 180 }],
        payments: [],
        returns: [],
      });
      prisma.return.create.mockImplementation(({ data }) =>
        Promise.resolve({
          id: 'ret-legacy-1',
          ...data,
          items: [{ id: 'ri-1', variantId: 'var-1', quantity: 1, reason: null }],
          order: { items: [], payments: [] },
        }),
      );

      const created = await service.create(
        {
          orderId: 'ord-legacy-no-pay',
          reason: 'Eski teslim edilmiş sipariş iadesi',
          items: [{ orderItemId: 'oi-1', variantId: 'var-1', quantity: 1 }],
        },
        'admin-1',
      );

      expect(created.refundAmount).toBe(180);
    });
  });

  it('uses sum of COMPLETED payments when paidAmount is 0 for legacy POS orders', async () => {
    prisma.order.findFirst.mockResolvedValue({
      id: 'ord-legacy-pos',
      orderNumber: 'PM-POS-1',
      status: OrderStatus.COMPLETED,
      subtotal: 200,
      shippingCost: 0,
      totalAmount: 200,
      paidAmount: 0,
      items: [{ id: 'oi-1', variantId: 'var-1', quantity: 1, total: 200 }],
      payments: [
        { status: PaymentStatus.COMPLETED, amount: 120 },
        { status: PaymentStatus.COMPLETED, amount: 80 },
      ],
      returns: [],
    });

    prisma.return.create.mockImplementation(({ data }) =>
      Promise.resolve({
        id: 'ret-legacy',
        ...data,
        items: [{ id: 'ri-1', variantId: 'var-1', quantity: 1, reason: null }],
        order: { items: [], payments: [] },
      }),
    );

    const created = await service.create(
      {
        orderId: 'ord-legacy-pos',
        reason: 'Eski POS iadesi',
        items: [{ orderItemId: 'oi-1', variantId: 'var-1', quantity: 1 }],
      },
      'admin-1',
    );

    expect(created.refundAmount).toBe(200);
  });

  describe('D4 - concurrency safety: order row lock & conditional status updates', () => {
    const approvedReturn = {
      id: 'ret-2',
      orderId: 'ord-1',
      status: ReturnStatus.APPROVED,
      refundAmount: 100,
      notes: null,
      items: [{ id: 'ri-2', variantId: 'var-1', quantity: 1, reason: null }],
      order: {
        id: 'ord-1',
        orderNumber: 'PM-1004',
        status: OrderStatus.DELIVERED,
        subtotal: 200,
        shippingCost: 0,
        totalAmount: 200,
        paidAmount: 200,
        items: [{ id: 'oi-1', variantId: 'var-1', quantity: 2, total: 200 }],
        payments: [{ status: PaymentStatus.COMPLETED, amount: 200 }],
      },
    };

    it('re-verifies paidAmount cap inside refund transaction with order row lock before creating expense', async () => {
      prisma.return.findUnique.mockResolvedValue({
        ...approvedReturn,
        order: {
          ...approvedReturn.order,
          paidAmount: 150,
          payments: [{ status: PaymentStatus.COMPLETED, amount: 150 }],
        },
      });
      prisma.return.findMany.mockResolvedValue([
        { id: 'ret-1', status: ReturnStatus.COMPLETED, refundAmount: 100 },
      ]);

      await expect(
        service.refund(
          'ret-2',
          { method: PaymentMethod.CASH, notes: 'Nakit iade' },
          'admin-1',
        ),
      ).rejects.toThrow(/ödenen tutarını aşamaz/i);

      expectOrderLockQuery('ord-1');
      expect(prisma.return.updateMany).not.toHaveBeenCalled();
      expect(prisma.transaction.create).not.toHaveBeenCalled();
    });

    it('locks order row and performs conditional PENDING->APPROVED update in approve()', async () => {
      const pendingReturn = {
        ...approvedReturn,
        id: 'ret-pending',
        status: ReturnStatus.PENDING,
      };
      prisma.return.findUnique
        .mockResolvedValueOnce(pendingReturn)
        .mockResolvedValueOnce(pendingReturn)
        .mockResolvedValueOnce({
          ...pendingReturn,
          status: ReturnStatus.APPROVED,
        });
      prisma.return.findMany.mockResolvedValue([]);
      prisma.return.updateMany.mockResolvedValue({ count: 1 });

      const result = await service.approve('ret-pending', {}, 'admin-1');

      expectOrderLockQuery('ord-1');
      expect(prisma.return.updateMany).toHaveBeenCalledWith({
        where: { id: 'ret-pending', status: ReturnStatus.PENDING },
        data: expect.objectContaining({
          status: ReturnStatus.APPROVED,
          refundAmount: 100,
        }),
      });
      expect(result.status).toBe(ReturnStatus.APPROVED);
    });

    it('blocks double-click refund when conditional APPROVED->COMPLETED update returns count=0 (no EXPENSE, no restock)', async () => {
      prisma.return.findUnique.mockResolvedValue(approvedReturn);
      prisma.return.findMany.mockResolvedValue([]);
      prisma.return.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.refund(
          'ret-2',
          { method: PaymentMethod.CASH, notes: 'Çift tık' },
          'admin-1',
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      expectOrderLockQuery('ord-1');
      expect(prisma.return.updateMany).toHaveBeenCalledWith({
        where: { id: 'ret-2', status: ReturnStatus.APPROVED },
        data: expect.objectContaining({ status: ReturnStatus.COMPLETED }),
      });
      expect(prisma.variant.update).not.toHaveBeenCalled();
      expect(prisma.transaction.create).not.toHaveBeenCalled();
    });

    it('creates EXPENSE transaction and restocks when refund conditional update returns count=1', async () => {
      prisma.return.findUnique
        .mockResolvedValueOnce(approvedReturn)
        .mockResolvedValueOnce(approvedReturn)
        .mockResolvedValueOnce({
          ...approvedReturn,
          status: ReturnStatus.COMPLETED,
        });
      prisma.return.findMany.mockResolvedValue([]);
      prisma.return.updateMany.mockResolvedValue({ count: 1 });
      prisma.order.findUnique.mockResolvedValue({
        id: 'ord-1',
        items: [{ variantId: 'var-1', quantity: 2 }],
        returns: [
          {
            status: ReturnStatus.COMPLETED,
            items: [{ variantId: 'var-1', quantity: 1 }],
          },
        ],
      });

      await service.refund(
        'ret-2',
        { method: PaymentMethod.CASH, notes: 'Nakit iade' },
        'admin-1',
      );

      expectOrderLockQuery('ord-1');
      expect(prisma.return.updateMany).toHaveBeenCalledWith({
        where: { id: 'ret-2', status: ReturnStatus.APPROVED },
        data: expect.objectContaining({ status: ReturnStatus.COMPLETED }),
      });
      expect(prisma.variant.update).toHaveBeenCalledWith({
        where: { id: 'var-1' },
        data: { stock: { increment: 1 } },
      });
      expect(prisma.transaction.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          type: TransactionType.EXPENSE,
          category: 'RETURN_REFUND',
          amount: 100,
          paymentMethod: PaymentMethod.CASH,
          orderId: 'ord-1',
          userId: 'admin-1',
        }),
      });
    });

    it('locks order row and prevents double restock on concurrent complete() when count=0', async () => {
      prisma.return.findUnique.mockResolvedValue(approvedReturn);
      prisma.return.findMany.mockResolvedValue([]);
      prisma.return.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.complete('ret-2', { restock: true }, 'admin-1'),
      ).rejects.toBeInstanceOf(BadRequestException);

      expectOrderLockQuery('ord-1');
      expect(prisma.return.updateMany).toHaveBeenCalledWith({
        where: { id: 'ret-2', status: ReturnStatus.APPROVED },
        data: expect.objectContaining({ status: ReturnStatus.COMPLETED }),
      });
      expect(prisma.variant.update).not.toHaveBeenCalled();
    });

    it('#7 - reject() locks order row and performs conditional PENDING/APPROVED->REJECTED update in a transaction', async () => {
      const pendingReturn = {
        ...approvedReturn,
        id: 'ret-rej-1',
        status: ReturnStatus.PENDING,
      };
      prisma.return.findUnique
        .mockResolvedValueOnce(pendingReturn)
        .mockResolvedValueOnce(pendingReturn)
        .mockResolvedValueOnce({
          ...pendingReturn,
          status: ReturnStatus.REJECTED,
        });
      prisma.return.updateMany.mockResolvedValue({ count: 1 });

      const result = await service.reject(
        'ret-rej-1',
        { reason: 'Ürün kullanılmış' },
        'admin-1',
      );

      expectOrderLockQuery('ord-1');
      expect(prisma.return.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'ret-rej-1',
          status: { in: [ReturnStatus.PENDING, ReturnStatus.APPROVED] },
        },
        data: expect.objectContaining({
          status: ReturnStatus.REJECTED,
        }),
      });
      expect(result.status).toBe(ReturnStatus.REJECTED);
    });

    it('#7 - reject() throws when concurrent transition leaves updateMany count !== 1', async () => {
      prisma.return.findUnique.mockResolvedValue(approvedReturn);
      prisma.return.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.reject(
          'ret-2',
          { reason: 'Eşzamanlı red' },
          'admin-1',
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      expectOrderLockQuery('ord-1');
      expect(prisma.return.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'ret-2',
          status: { in: [ReturnStatus.PENDING, ReturnStatus.APPROVED] },
        },
        data: expect.objectContaining({
          status: ReturnStatus.REJECTED,
        }),
      });
    });

    it('#7 - reject() blocks rejecting COMPLETED returns without calling updateMany', async () => {
      prisma.return.findUnique.mockResolvedValue({
        ...approvedReturn,
        id: 'ret-done',
        status: ReturnStatus.COMPLETED,
      });

      await expect(
        service.reject('ret-done', { reason: 'Geç iptal' }, 'admin-1'),
      ).rejects.toThrow(/tamamlanmış iadeler reddedilemez/i);

      expectOrderLockQuery('ord-1');
      expect(prisma.return.updateMany).not.toHaveBeenCalled();
    });
  });
});
