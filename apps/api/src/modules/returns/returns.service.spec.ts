import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import {
  OrderStatus,
  PaymentKind,
  PaymentMethod,
  PaymentStatus,
  ReturnStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { RefundReturnDto } from './dto';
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
      count: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    returnItem: {
      deleteMany: jest.Mock;
      createMany: jest.Mock;
    };
    variant: { findMany: jest.Mock; update: jest.Mock };
    posSession: { findFirst: jest.Mock };
    transaction: { create: jest.Mock };
    payment: { updateMany: jest.Mock; create: jest.Mock };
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
        count: jest.fn().mockResolvedValue(0),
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
      posSession: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
      transaction: {
        create: jest.fn(),
      },
      payment: {
        updateMany: jest.fn(),
        create: jest
          .fn()
          .mockImplementation(({ data }) =>
            Promise.resolve({ id: 'pay-refund-1', ...data }),
          ),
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
          items: [
            { id: 'ri-1', variantId: 'var-1', quantity: 3, reason: null },
          ],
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
          items: [
            { id: 'ri-1', variantId: 'var-1', quantity: 2, reason: null },
          ],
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
          items: [
            { id: 'ri-2', variantId: 'var-1', quantity: 1, reason: null },
          ],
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
          items: [
            { id: 'ri-3', variantId: 'var-1', quantity: 1, reason: null },
          ],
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
      ).rejects.toThrow(
        'Bu sipariş için kayıtlı ödeme yok; önce ödemeyi kaydedin',
      );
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
          items: [
            { id: 'ri-1', variantId: 'var-1', quantity: 1, reason: null },
          ],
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
      expect(prisma.payment.create).not.toHaveBeenCalled();
      expect(prisma.transaction.create).not.toHaveBeenCalled();
    });

    it('creates REFUND payment (without flipping CHARGE payments or creating EXPENSE transaction) and restocks when refund succeeds', async () => {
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
        paidAmount: 200,
        items: [{ variantId: 'var-1', quantity: 2 }],
        payments: [
          {
            kind: PaymentKind.CHARGE,
            status: PaymentStatus.COMPLETED,
            amount: 200,
          },
          {
            kind: PaymentKind.REFUND,
            status: PaymentStatus.COMPLETED,
            amount: 100,
            reference: 'ret-2',
          },
        ],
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
        data: expect.objectContaining({
          status: ReturnStatus.COMPLETED,
          refundMethod: PaymentMethod.CASH,
        }),
      });
      expect(prisma.variant.update).toHaveBeenCalledWith({
        where: { id: 'var-1' },
        data: { stock: { increment: 1 } },
      });
      expect(prisma.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          orderId: 'ord-1',
          amount: 100,
          method: PaymentMethod.CASH,
          kind: PaymentKind.REFUND,
          status: PaymentStatus.COMPLETED,
          reference: 'ret-2',
        }),
      });
      expect(prisma.payment.updateMany).not.toHaveBeenCalled();
      expect(prisma.transaction.create).not.toHaveBeenCalled();
      expect(prisma.order.update).toHaveBeenCalledWith({
        where: { id: 'ord-1' },
        data: { paymentStatus: PaymentStatus.PARTIAL },
      });
    });

    it('snapshots taxRate, refundAmount, and refundTaxAmount on ReturnItem during create', async () => {
      prisma.order.findFirst.mockResolvedValue({
        id: 'ord-vat-1',
        orderNumber: 'PM-VAT-1',
        status: OrderStatus.DELIVERED,
        subtotal: 240,
        discountAmount: 0,
        shippingCost: 0,
        totalAmount: 240,
        paidAmount: 240,
        taxRate: 20,
        items: [
          {
            id: 'oi-1',
            variantId: 'var-1',
            quantity: 2,
            total: 240,
            taxRate: 20,
            taxAmount: 40,
          },
        ],
        payments: [
          {
            kind: PaymentKind.CHARGE,
            status: PaymentStatus.COMPLETED,
            amount: 240,
          },
        ],
        returns: [],
      });
      prisma.return.create.mockImplementation(({ data }) =>
        Promise.resolve({
          id: 'ret-vat-1',
          ...data,
          items: data.items.create,
          order: { items: [], payments: [] },
        }),
      );

      await service.create(
        {
          orderId: 'ord-vat-1',
          reason: 'Beden uymadı',
          items: [{ orderItemId: 'oi-1', variantId: 'var-1', quantity: 1 }],
        },
        'admin-1',
      );

      expect(prisma.return.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            refundAmount: 120,
            createdById: 'admin-1',
            items: {
              create: [
                expect.objectContaining({
                  variantId: 'var-1',
                  quantity: 1,
                  taxRate: 20,
                  refundAmount: 120,
                  refundTaxAmount: 20,
                }),
              ],
            },
          }),
        }),
      );
    });

    it('enforces refund cap using CHARGE minus existing REFUND payments without double-counting', async () => {
      prisma.order.findFirst.mockResolvedValue({
        id: 'ord-cap-1',
        orderNumber: 'PM-CAP-1',
        status: OrderStatus.DELIVERED,
        subtotal: 200,
        discountAmount: 0,
        shippingCost: 0,
        totalAmount: 200,
        paidAmount: 200,
        items: [
          {
            id: 'oi-1',
            variantId: 'var-1',
            quantity: 2,
            total: 200,
            taxRate: 20,
          },
        ],
        payments: [
          {
            kind: PaymentKind.CHARGE,
            status: PaymentStatus.COMPLETED,
            amount: 200,
          },
          {
            kind: PaymentKind.REFUND,
            status: PaymentStatus.COMPLETED,
            amount: 150,
            reference: 'manual-refund-1',
          },
        ],
        returns: [],
      });

      await expect(
        service.create(
          {
            orderId: 'ord-cap-1',
            reason: 'İade',
            items: [{ orderItemId: 'oi-1', variantId: 'var-1', quantity: 1 }], // 100 TL > 50 TL remaining
          },
          'admin-1',
        ),
      ).rejects.toThrow(/ödenen tutarını aşamaz/i);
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
        service.reject('ret-2', { reason: 'Eşzamanlı red' }, 'admin-1'),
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

  describe('Batch 2 Step B2 (A & B) - card->cash admin approval, default refundMethod, approvals queue & drawer posSessionId', () => {
    const cardOrderReturn = {
      id: 'ret-card-1',
      orderId: 'ord-card-1',
      status: ReturnStatus.APPROVED,
      reason: 'Beden uymadı',
      refundAmount: 200,
      refundMethod: PaymentMethod.CASH,
      notes: null,
      createdById: 'staff-1',
      approvedById: 'mgr-1',
      approvedAt: new Date('2026-05-01T10:00:00.000Z'),
      cashRefundApprovedById: null,
      cashRefundApprovedBy: null,
      items: [{ id: 'ri-1', variantId: 'var-1', quantity: 1, reason: null }],
      order: {
        id: 'ord-card-1',
        orderNumber: 'PM-CARD-1',
        status: OrderStatus.COMPLETED,
        subtotal: 200,
        discountAmount: 0,
        shippingCost: 0,
        totalAmount: 200,
        paidAmount: 200,
        posSessionId: 'old-closed-session',
        items: [{ id: 'oi-1', variantId: 'var-1', quantity: 1, total: 200 }],
        payments: [
          {
            id: 'pay-card-1',
            kind: PaymentKind.CHARGE,
            method: PaymentMethod.CREDIT_CARD,
            status: PaymentStatus.COMPLETED,
            amount: 200,
            createdAt: new Date('2026-05-01T09:00:00.000Z'),
          },
        ],
      },
    };

    it('defaults refundMethod on create() to the order original payment method and stores createdById', async () => {
      prisma.order.findFirst.mockResolvedValue({
        id: 'ord-card-1',
        orderNumber: 'PM-CARD-1',
        status: OrderStatus.COMPLETED,
        subtotal: 200,
        discountAmount: 0,
        shippingCost: 0,
        totalAmount: 200,
        paidAmount: 200,
        items: [{ id: 'oi-1', variantId: 'var-1', quantity: 1, total: 200 }],
        payments: [
          {
            kind: PaymentKind.CHARGE,
            method: PaymentMethod.CREDIT_CARD,
            status: PaymentStatus.COMPLETED,
            amount: 200,
          },
        ],
        returns: [],
      });
      prisma.return.create.mockImplementation(({ data }) =>
        Promise.resolve({
          id: 'ret-new-1',
          ...data,
          items: [
            { id: 'ri-1', variantId: 'var-1', quantity: 1, reason: null },
          ],
          order: { items: [], payments: [] },
        }),
      );

      await service.create(
        {
          orderId: 'ord-card-1',
          reason: 'Beden uymadı',
          items: [{ variantId: 'var-1', quantity: 1 }],
        },
        'staff-42',
      );

      expect(prisma.return.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            createdById: 'staff-42',
            refundMethod: PaymentMethod.CREDIT_CARD,
          }),
        }),
      );
    });

    it('rejects CASH refund on a card-paid order with 403 when non-admin lacks admin cash approval', async () => {
      prisma.return.findUnique.mockResolvedValue(cardOrderReturn);

      await expect(
        service.refund(
          'ret-card-1',
          { method: PaymentMethod.CASH },
          'mgr-1',
          'manager',
        ),
      ).rejects.toThrow(
        new ForbiddenException(
          'Kartla yapılan satışa nakit iade için admin onayı gerekir',
        ),
      );

      expect(prisma.payment.create).not.toHaveBeenCalled();
    });

    it('allows manager CASH refund on a card-paid order after admin approves cash refund, and uses CURRENT user open posSessionId', async () => {
      const preApproved = {
        ...cardOrderReturn,
        cashRefundApprovedById: 'admin-1',
        cashRefundApprovedBy: {
          id: 'admin-1',
          firstName: 'Admin',
          lastName: 'User',
          role: { name: 'admin' },
        },
      };
      prisma.return.findUnique.mockResolvedValue(preApproved);
      prisma.posSession.findFirst.mockResolvedValue({ id: 'mgr-open-sess' });
      prisma.order.findUnique.mockResolvedValue({
        ...cardOrderReturn.order,
        returns: [
          {
            id: 'ret-card-1',
            status: ReturnStatus.COMPLETED,
            items: [{ variantId: 'var-1', quantity: 1 }],
          },
        ],
      });

      await service.refund(
        'ret-card-1',
        { method: PaymentMethod.CASH },
        'mgr-1',
        'manager',
      );

      expect(prisma.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          orderId: 'ord-card-1',
          amount: 200,
          method: PaymentMethod.CASH,
          kind: PaymentKind.REFUND,
          status: PaymentStatus.COMPLETED,
          posSessionId: 'mgr-open-sess',
        }),
      });
    });

    it('allows admin to directly CASH-refund a card-paid order and records cashRefundApprovedById without falling back to order.posSessionId', async () => {
      prisma.return.findUnique.mockResolvedValue(cardOrderReturn);
      prisma.posSession.findFirst.mockResolvedValue(null);
      prisma.order.findUnique.mockResolvedValue({
        ...cardOrderReturn.order,
        returns: [
          {
            id: 'ret-card-1',
            status: ReturnStatus.COMPLETED,
            items: [{ variantId: 'var-1', quantity: 1 }],
          },
        ],
      });

      await service.refund(
        'ret-card-1',
        { method: PaymentMethod.CASH },
        'admin-1',
        'admin',
      );

      expect(prisma.return.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: ReturnStatus.COMPLETED,
            refundMethod: PaymentMethod.CASH,
            cashRefundApprovedById: 'admin-1',
          }),
        }),
      );
      const createdPayment = prisma.payment.create.mock.calls[0][0].data;
      expect(createdPayment.posSessionId).toBeUndefined();
    });

    it('defaults refund() method to order original payment method when omitted and does not attach posSessionId for card refunds', async () => {
      const retWithoutMethod = {
        ...cardOrderReturn,
        refundMethod: null,
      };
      prisma.return.findUnique.mockResolvedValue(retWithoutMethod);
      prisma.posSession.findFirst.mockResolvedValue({ id: 'mgr-open-sess' });
      prisma.order.findUnique.mockResolvedValue({
        ...cardOrderReturn.order,
        returns: [
          {
            id: 'ret-card-1',
            status: ReturnStatus.COMPLETED,
            items: [{ variantId: 'var-1', quantity: 1 }],
          },
        ],
      });

      await service.refund('ret-card-1', {}, 'mgr-1', 'manager');

      expect(prisma.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          method: PaymentMethod.CREDIT_CARD,
          kind: PaymentKind.REFUND,
        }),
      });
      const createdPayment = prisma.payment.create.mock.calls[0][0].data;
      expect(createdPayment.posSessionId).toBeUndefined();
    });

    it('approveCashRefund() rejects non-admin (403) and lets admin approve PENDING card->cash return with approvedAt & cashRefundApprovedById', async () => {
      await expect(
        service.approveCashRefund('ret-card-1', {}, 'mgr-1', 'manager'),
      ).rejects.toBeInstanceOf(ForbiddenException);

      const pendingCardReturn = {
        ...cardOrderReturn,
        status: ReturnStatus.PENDING,
        approvedById: null,
        approvedAt: null,
      };
      prisma.return.findUnique
        .mockResolvedValueOnce(pendingCardReturn)
        .mockResolvedValueOnce(pendingCardReturn)
        .mockResolvedValueOnce({
          ...pendingCardReturn,
          status: ReturnStatus.APPROVED,
          approvedById: 'admin-1',
          cashRefundApprovedById: 'admin-1',
        });

      const res = await service.approveCashRefund(
        'ret-card-1',
        { notes: 'Admin onayı' },
        'admin-1',
        'admin',
      );

      expect(prisma.return.updateMany).toHaveBeenCalledWith({
        where: { id: 'ret-card-1', status: ReturnStatus.PENDING },
        data: expect.objectContaining({
          status: ReturnStatus.APPROVED,
          approvedById: 'admin-1',
          approvedAt: expect.any(Date),
          refundMethod: PaymentMethod.CASH,
          cashRefundApprovedById: 'admin-1',
        }),
      });
      expect(res.cashRefundApprovedById).toBe('admin-1');
    });

    it('findApprovals() defaults to PENDING & APPROVED and supports paymentMethod/date/status filters & pagination', async () => {
      prisma.return.findMany.mockResolvedValue([cardOrderReturn]);
      prisma.return.count.mockResolvedValue(1);

      const result = await service.findApprovals({
        page: 2,
        limit: 10,
        paymentMethod: PaymentMethod.CREDIT_CARD,
        dateFrom: '2026-05-01',
        dateTo: '2026-05-31',
      });

      expect(prisma.return.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 10,
          take: 10,
          where: expect.objectContaining({
            status: { in: [ReturnStatus.PENDING, ReturnStatus.APPROVED] },
            createdAt: expect.objectContaining({
              gte: new Date('2026-04-30T21:00:00.000Z'),
              lte: new Date('2026-05-31T20:59:59.999Z'),
            }),
            AND: [
              {
                OR: [
                  { refundMethod: PaymentMethod.CREDIT_CARD },
                  {
                    order: {
                      is: {
                        payments: {
                          some: {
                            kind: PaymentKind.CHARGE,
                            method: PaymentMethod.CREDIT_CARD,
                          },
                        },
                      },
                    },
                  },
                ],
              },
            ],
          }),
        }),
      );
      expect(result.meta).toMatchObject({
        total: 1,
        page: 2,
        limit: 10,
        totalPages: 1,
      });
    });

    it('allows creator to approve their own return request', async () => {
      const ownPendingReturn = {
        ...cardOrderReturn,
        status: ReturnStatus.PENDING,
        createdById: 'mgr-1',
        approvedById: null,
        approvedAt: null,
      };
      prisma.return.findUnique
        .mockResolvedValueOnce(ownPendingReturn)
        .mockResolvedValueOnce(ownPendingReturn)
        .mockResolvedValueOnce({
          ...ownPendingReturn,
          status: ReturnStatus.APPROVED,
          approvedById: 'mgr-1',
        });

      const approved = await service.approve('ret-card-1', {}, 'mgr-1');

      expect(prisma.return.updateMany).toHaveBeenCalledWith({
        where: { id: 'ret-card-1', status: ReturnStatus.PENDING },
        data: expect.objectContaining({
          status: ReturnStatus.APPROVED,
          approvedById: 'mgr-1',
          approvedAt: expect.any(Date),
        }),
      });
      expect(approved.status).toBe(ReturnStatus.APPROVED);
    });

    it('sets Return.completedAt on both refund() and complete()', async () => {
      prisma.return.findUnique.mockResolvedValue(cardOrderReturn);
      prisma.order.findUnique.mockResolvedValue({
        ...cardOrderReturn.order,
        returns: [
          {
            id: 'ret-card-1',
            status: ReturnStatus.COMPLETED,
            items: [{ variantId: 'var-1', quantity: 1 }],
          },
        ],
      });

      await service.refund(
        'ret-card-1',
        { method: PaymentMethod.CREDIT_CARD },
        'mgr-1',
        'manager',
      );
      expect(prisma.return.updateMany).toHaveBeenCalledWith({
        where: { id: 'ret-card-1', status: ReturnStatus.APPROVED },
        data: expect.objectContaining({
          status: ReturnStatus.COMPLETED,
          completedAt: expect.any(Date),
        }),
      });

      prisma.return.updateMany.mockClear();
      await service.complete('ret-card-1', { restock: true }, 'staff-1');
      expect(prisma.return.updateMany).toHaveBeenCalledWith({
        where: { id: 'ret-card-1', status: ReturnStatus.APPROVED },
        data: expect.objectContaining({
          status: ReturnStatus.COMPLETED,
          completedAt: expect.any(Date),
        }),
      });
    });

    it('fails closed in hasValidAdminCashRefundApproval when user delegate is missing and cashRefundApprovedBy role is not preloaded', async () => {
      const returnWithoutPreloadedApprover = {
        ...cardOrderReturn,
        cashRefundApprovedById: 'admin-1',
        cashRefundApprovedBy: null,
      };
      prisma.return.findUnique.mockResolvedValue(
        returnWithoutPreloadedApprover,
      );
      // Remove user delegate to verify fail-closed behaviour
      const prismaWithoutUser = {
        ...prisma,
        user: undefined,
      };
      const serviceWithoutUser = new ReturnsService(
        prismaWithoutUser as unknown as PrismaService,
      );

      await expect(
        serviceWithoutUser.refund(
          'ret-card-1',
          { method: PaymentMethod.CASH },
          'mgr-1',
          'manager',
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.payment.create).not.toHaveBeenCalled();
    });

    it('rejects non-PENDING/APPROVED status filters in findApprovals()', async () => {
      await expect(
        service.findApprovals({ status: ReturnStatus.COMPLETED }),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        service.findApprovals({ status: ReturnStatus.REJECTED }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.return.findMany).not.toHaveBeenCalled();

      prisma.return.findMany.mockResolvedValue([]);
      prisma.return.count.mockResolvedValue(0);
      await expect(
        service.findApprovals({ status: ReturnStatus.PENDING }),
      ).resolves.toBeDefined();
      await expect(
        service.findApprovals({ status: ReturnStatus.APPROVED }),
      ).resolves.toBeDefined();
    });

    it('rejects removed amount field in RefundReturnDto validation', async () => {
      const pipe = new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      });

      await expect(
        pipe.transform(
          { method: PaymentMethod.CASH, amount: 100 },
          { type: 'body', metatype: RefundReturnDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('Faz 3 (Orta-10) - createCustomerReturn status & 14-day window', () => {
    const returnBody = {
      reason: 'Beden uymadı',
      items: [{ variantId: 'var-1', quantity: 1 }],
    };

    it('throws 404 when order does not exist or belongs to another customer', async () => {
      prisma.order.findFirst.mockResolvedValueOnce(null);
      await expect(
        service.createCustomerReturn('cust-1', 'ord-missing', returnBody),
      ).rejects.toThrow(new NotFoundException('Sipariş bulunamadı'));

      prisma.order.findFirst.mockResolvedValueOnce({
        id: 'ord-other',
        customerId: 'cust-2',
        status: OrderStatus.DELIVERED,
        createdAt: new Date(),
        updatedAt: new Date(),
        shipments: [],
      });
      await expect(
        service.createCustomerReturn('cust-1', 'ord-other', returnBody),
      ).rejects.toThrow(new NotFoundException('Sipariş bulunamadı'));
    });

    it('rejects non-DELIVERED / non-COMPLETED orders with 400 Turkish message', async () => {
      for (const status of [
        OrderStatus.PENDING,
        OrderStatus.CONFIRMED,
        OrderStatus.PROCESSING,
        OrderStatus.SHIPPED,
        OrderStatus.CANCELLED,
        OrderStatus.RETURNED,
      ]) {
        prisma.order.findFirst.mockResolvedValueOnce({
          id: `ord-${status}`,
          customerId: 'cust-1',
          status,
          createdAt: new Date(),
          updatedAt: new Date(),
          shipments: [],
        });

        await expect(
          service.createCustomerReturn('cust-1', `ord-${status}`, returnBody),
        ).rejects.toThrow(
          new BadRequestException(
            'Yalnızca teslim edilmiş veya tamamlanmış siparişler için iade talebi oluşturulabilir.',
          ),
        );
      }
    });

    it('rejects DELIVERED/COMPLETED orders older than 14 days with defective-product contact message', async () => {
      const fifteenDaysAgo = new Date(Date.now() - 15 * 24 * 60 * 60 * 1000);
      prisma.order.findFirst.mockResolvedValueOnce({
        id: 'ord-expired',
        customerId: 'cust-1',
        status: OrderStatus.DELIVERED,
        createdAt: fifteenDaysAgo,
        updatedAt: new Date(),
        shipments: [{ deliveredAt: fifteenDaysAgo }],
      });

      await expect(
        service.createCustomerReturn('cust-1', 'ord-expired', returnBody),
      ).rejects.toThrow(
        new BadRequestException(
          'İade süresi dolmuştur. Ayıplı ürün bildirimi için bizimle iletişime geçin.',
        ),
      );

      // Uses order.deliveredAt directly even without shipment.deliveredAt and even if updatedAt is recent
      prisma.order.findFirst.mockResolvedValueOnce({
        id: 'ord-expired-delivered-at',
        customerId: 'cust-1',
        status: OrderStatus.COMPLETED,
        deliveredAt: fifteenDaysAgo,
        createdAt: fifteenDaysAgo,
        updatedAt: new Date(),
        shipments: [],
      });

      await expect(
        service.createCustomerReturn(
          'cust-1',
          'ord-expired-delivered-at',
          returnBody,
        ),
      ).rejects.toThrow(
        new BadRequestException(
          'İade süresi dolmuştur. Ayıplı ürün bildirimi için bizimle iletişime geçin.',
        ),
      );
      expect(prisma.order.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          select: expect.objectContaining({ deliveredAt: true }),
        }),
      );
    });

    it('allows DELIVERED/COMPLETED order when both order.deliveredAt and shipment deliveredAt are null (no updatedAt penalty)', async () => {
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      prisma.order.findFirst.mockResolvedValueOnce({
        id: 'ord-no-delivery-ts',
        customerId: 'cust-1',
        status: OrderStatus.COMPLETED,
        deliveredAt: null,
        createdAt: thirtyDaysAgo,
        updatedAt: thirtyDaysAgo,
        shipments: [],
      });
      const createSpy = jest
        .spyOn(service, 'create')
        .mockResolvedValueOnce({ id: 'ret-cust-no-ts' } as any);

      const res = await service.createCustomerReturn(
        'cust-1',
        'ord-no-delivery-ts',
        returnBody,
      );

      expect(res.id).toBe('ret-cust-no-ts');
      expect(createSpy).toHaveBeenCalledWith({
        orderId: 'ord-no-delivery-ts',
        reason: 'Beden uymadı',
        notes: undefined,
        items: [{ variantId: 'var-1', quantity: 1, reason: undefined }],
      });
    });

    it('allows DELIVERED order within 14 days and delegates to create()', async () => {
      const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
      prisma.order.findFirst.mockResolvedValueOnce({
        id: 'ord-ok-1',
        customerId: 'cust-1',
        status: OrderStatus.DELIVERED,
        createdAt: threeDaysAgo,
        updatedAt: threeDaysAgo,
        shipments: [{ deliveredAt: threeDaysAgo }],
      });
      const createSpy = jest
        .spyOn(service, 'create')
        .mockResolvedValueOnce({ id: 'ret-cust-1' } as any);

      const res = await service.createCustomerReturn(
        'cust-1',
        'ord-ok-1',
        returnBody,
      );

      expect(res.id).toBe('ret-cust-1');
      expect(createSpy).toHaveBeenCalledWith({
        orderId: 'ord-ok-1',
        reason: 'Beden uymadı',
        notes: undefined,
        items: [{ variantId: 'var-1', quantity: 1, reason: undefined }],
      });
    });
  });
});
