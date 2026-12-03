import {
  BadRequestException,
  ForbiddenException,
  ValidationPipe,
} from '@nestjs/common';
import { PaymentMethod, TransactionType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { PosSaleDto } from './dto';
import { PosService } from './pos.service';

interface MockPrismaService {
  posSession: {
    findFirst: jest.Mock;
    findUnique: jest.Mock;
    update: jest.Mock;
  };
  payment: {
    groupBy: jest.Mock;
  };
  transaction: {
    aggregate: jest.Mock;
  };
}

describe('PosService - session cash summary', () => {
  let service: PosService;
  let prisma: MockPrismaService;

  const userId = 'user-1';
  const sessionId = 'session-1';
  const openedAt = new Date('2026-05-01T08:00:00.000Z');
  const closedAt = new Date('2026-05-01T18:00:00.000Z');

  beforeEach(() => {
    prisma = {
      posSession: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      payment: {
        groupBy: jest.fn(),
      },
      transaction: {
        aggregate: jest.fn(),
      },
    };

    service = new PosService(prisma as unknown as PrismaService);
  });

  it('kart/havale satışlarını beklenen nakde dahil etmez ve nakit iadeleri düşer', async () => {
    prisma.posSession.findUnique.mockResolvedValue({
      id: sessionId,
      userId,
      openingBalance: 500,
      openedAt,
      closedAt: null,
    });

    prisma.payment.groupBy.mockResolvedValue([
      {
        method: PaymentMethod.CASH,
        _sum: { amount: 300 },
        _count: 2,
      },
      {
        method: PaymentMethod.CREDIT_CARD,
        _sum: { amount: 700 },
        _count: 3,
      },
      {
        method: PaymentMethod.BANK_TRANSFER,
        _sum: { amount: 200 },
        _count: 1,
      },
    ]);

    prisma.transaction.aggregate.mockResolvedValue({
      _sum: { amount: 120 },
    });

    prisma.posSession.update.mockImplementation(
      ({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({
          id: sessionId,
          userId,
          openingBalance: 500,
          openedAt,
          ...data,
        }),
    );

    const result = await service.closeSession(
      sessionId,
      { closingBalance: 675, notes: 'Akşam kapanışı' },
      userId,
    );

    // totalSales = 300 + 700 + 200 = 1200, totalTransactions = 6
    // expectedBalance = 500 (açılış) + 300 (nakit) - 120 (nakit iade) = 680
    // difference = 675 - 680 = -5
    expect(result.totalSales).toBe(1200);
    expect(result.totalTransactions).toBe(6);
    expect(result.cashSales).toBe(300);
    expect(result.cashRefunds).toBe(120);
    expect(result.expectedBalance).toBe(680);
    expect(result.difference).toBe(-5);

    const updateArgs = prisma.posSession.update.mock.calls[0][0] as {
      data: {
        closedAt: Date;
        expectedBalance: number;
        difference: number;
        totalSales: number;
        totalTransactions: number;
      };
    };

    expect(updateArgs.data.expectedBalance).toBe(680);
    expect(updateArgs.data.difference).toBe(-5);
    expect(updateArgs.data.totalSales).toBe(1200);
    expect(updateArgs.data.totalTransactions).toBe(6);

    expect(prisma.payment.groupBy).toHaveBeenCalledWith({
      by: ['method'],
      where: {
        createdAt: {
          gte: openedAt,
          lte: updateArgs.data.closedAt,
        },
        order: { userId },
      },
      _sum: { amount: true },
      _count: true,
    });

    expect(prisma.transaction.aggregate).toHaveBeenCalledWith({
      where: {
        userId,
        type: TransactionType.EXPENSE,
        category: 'RETURN_REFUND',
        paymentMethod: PaymentMethod.CASH,
        transactionDate: {
          gte: openedAt,
          lte: updateArgs.data.closedAt,
        },
      },
      _sum: { amount: true },
    });
  });

  it('yalnızca kart satışı ve nakit iade varsa açılış bakiyesinden nakit iadeyi düşer', async () => {
    prisma.posSession.findUnique.mockResolvedValue({
      id: sessionId,
      userId,
      openingBalance: 1000,
      openedAt,
      closedAt: null,
    });

    prisma.payment.groupBy.mockResolvedValue([
      {
        method: PaymentMethod.CREDIT_CARD,
        _sum: { amount: 450.5 },
        _count: 2,
      },
    ]);

    prisma.transaction.aggregate.mockResolvedValue({
      _sum: { amount: 150.25 },
    });

    prisma.posSession.update.mockImplementation(
      ({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({
          id: sessionId,
          userId,
          openingBalance: 1000,
          openedAt,
          ...data,
        }),
    );

    const result = await service.closeSession(
      sessionId,
      { closingBalance: 849.75 },
      userId,
    );

    expect(result.totalSales).toBe(450.5);
    expect(result.cashSales).toBe(0);
    expect(result.cashRefunds).toBe(150.25);
    expect(result.expectedBalance).toBe(849.75);
    expect(result.difference).toBe(0);
  });

  it('getSessionReport kapanmış oturumda pencereyi closedAt ile sınırlar ve nakit özetini döndürür', async () => {
    const session = {
      id: sessionId,
      userId,
      openingBalance: 250,
      openedAt,
      closedAt,
      user: { firstName: 'Ayşe', lastName: 'Yılmaz' },
    };

    prisma.posSession.findUnique.mockResolvedValue(session);
    prisma.payment.groupBy.mockResolvedValue([
      {
        method: PaymentMethod.CASH,
        _sum: { amount: 400 },
        _count: 4,
      },
      {
        method: PaymentMethod.CREDIT_CARD,
        _sum: { amount: 600 },
        _count: 2,
      },
    ]);
    prisma.transaction.aggregate.mockResolvedValue({
      _sum: { amount: 50 },
    });

    const report = await service.getSessionReport(sessionId);

    expect(report).toEqual({
      session,
      paymentsByMethod: [
        { method: PaymentMethod.CASH, total: 400, count: 4 },
        { method: PaymentMethod.CREDIT_CARD, total: 600, count: 2 },
      ],
      totalSales: 1000,
      totalTransactions: 6,
      cashSales: 400,
      cashRefunds: 50,
      expectedBalance: 600,
    });

    expect(prisma.payment.groupBy).toHaveBeenCalledTimes(1);
    expect(prisma.payment.groupBy).toHaveBeenCalledWith({
      by: ['method'],
      where: {
        createdAt: { gte: openedAt, lte: closedAt },
        order: { userId },
      },
      _sum: { amount: true },
      _count: true,
    });
    expect(prisma.transaction.aggregate).toHaveBeenCalledWith({
      where: {
        userId,
        type: TransactionType.EXPENSE,
        category: 'RETURN_REFUND',
        paymentMethod: PaymentMethod.CASH,
        transactionDate: { gte: openedAt, lte: closedAt },
      },
      _sum: { amount: true },
    });
  });

  it('getCurrentSession aktif oturum için lte olmadan canlı nakit özetini döndürür', async () => {
    prisma.posSession.findFirst.mockResolvedValue({
      id: sessionId,
      userId,
      openingBalance: 200,
      openedAt,
      closedAt: null,
    });
    prisma.payment.groupBy.mockResolvedValue([
      {
        method: PaymentMethod.CASH,
        _sum: { amount: 150 },
        _count: 1,
      },
      {
        method: PaymentMethod.CREDIT_CARD,
        _sum: { amount: 350 },
        _count: 2,
      },
    ]);
    prisma.transaction.aggregate.mockResolvedValue({
      _sum: { amount: null },
    });

    const current = await service.getCurrentSession(userId);

    expect(current).toMatchObject({
      id: sessionId,
      openingBalance: 200,
      totalSales: 500,
      totalTransactions: 3,
      cashSales: 150,
      cashRefunds: 0,
      expectedBalance: 350,
    });

    expect(prisma.payment.groupBy).toHaveBeenCalledWith({
      by: ['method'],
      where: {
        createdAt: { gte: openedAt },
        order: { userId },
      },
      _sum: { amount: true },
      _count: true,
    });
    expect(prisma.transaction.aggregate).toHaveBeenCalledWith({
      where: {
        userId,
        type: TransactionType.EXPENSE,
        category: 'RETURN_REFUND',
        paymentMethod: PaymentMethod.CASH,
        transactionDate: { gte: openedAt },
      },
      _sum: { amount: true },
    });
  });

  it('getCurrentSession açık oturum yoksa null döndürür', async () => {
    prisma.posSession.findFirst.mockResolvedValue(null);

    const current = await service.getCurrentSession(userId);

    expect(current).toBeNull();
    expect(prisma.payment.groupBy).not.toHaveBeenCalled();
    expect(prisma.transaction.aggregate).not.toHaveBeenCalled();
  });
});

describe('PosService - server pricing & discount controls (C2)', () => {
  it('computes unit prices from server catalog, rejects staff discounts (403), and validates bounds', async () => {
    const tx = {
      variant: {
        findFirst: jest.fn().mockResolvedValue({
          id: '11111111-1111-4111-8111-111111111111',
          stock: 10,
          price: null,
          size: 'M',
          color: 'Siyah',
          product: { name: 'Elbise', salePrice: 150, basePrice: 200 },
        }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      order: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn(({ data }) =>
          Promise.resolve({
            id: 'ord-pos-1',
            createdAt: new Date(),
            items: data.items.create,
            payments: data.payments.create,
            ...data,
          }),
        ),
      },
    };

    const prismaMock = {
      $transaction: jest.fn((cb: (client: typeof tx) => Promise<unknown>) =>
        cb(tx),
      ),
      variant: {
        findFirst: tx.variant.findFirst,
      },
      heldSale: {
        create: jest.fn(({ data }) => Promise.resolve({ id: 'hold-1', ...data })),
      },
    };

    const posService = new PosService(prismaMock as unknown as PrismaService);

    // 1. Staff cannot apply discount -> 403
    await expect(
      posService.processSale(
        {
          items: [
            {
              variantId: '11111111-1111-4111-8111-111111111111',
              quantity: 1,
              discount: 10,
            },
          ],
          payments: [{ method: PaymentMethod.CASH, amount: 140 }],
        },
        'staff-1',
        'staff',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    // 2. Staff sale without discount uses server salePrice (150)
    const saleResult = await posService.processSale(
      {
        items: [
          { variantId: '11111111-1111-4111-8111-111111111111', quantity: 2 },
        ],
        payments: [{ method: PaymentMethod.CASH, amount: 300 }],
      },
      'staff-1',
      'staff',
    );
    expect(saleResult.receipt.subtotal).toBe(300);
    expect(saleResult.receipt.total).toBe(300);

    // 3. Manager discount exceeding line total -> 400
    await expect(
      posService.processSale(
        {
          items: [
            {
              variantId: '11111111-1111-4111-8111-111111111111',
              quantity: 1,
              discount: 200,
            },
          ],
          payments: [{ method: PaymentMethod.CASH, amount: 100 }],
        },
        'mgr-1',
        'manager',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    // 4. Manager order discount driving total to 0 -> 400
    await expect(
      posService.processSale(
        {
          items: [
            { variantId: '11111111-1111-4111-8111-111111111111', quantity: 1 },
          ],
          discountAmount: 150,
          payments: [{ method: PaymentMethod.CASH, amount: 0 }],
        },
        'mgr-1',
        'manager',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    // 5. Held sale computes prices server-side and rejects staff discount
    await expect(
      posService.holdSale(
        {
          items: [
            {
              variantId: '11111111-1111-4111-8111-111111111111',
              quantity: 1,
              discount: 5,
            },
          ],
        },
        'staff-1',
        'staff',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    const held = await posService.holdSale(
      {
        items: [
          { variantId: '11111111-1111-4111-8111-111111111111', quantity: 2 },
        ],
      },
      'staff-1',
      'staff',
    );
    expect(held.items).toEqual([
      {
        variantId: '11111111-1111-4111-8111-111111111111',
        quantity: 2,
        unitPrice: 150,
        discount: 0,
        total: 300,
      },
    ]);

    // 6. DTO ValidationPipe rejects client-sent `price` and empty items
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
              price: 1,
            },
          ],
          payments: [{ method: PaymentMethod.CASH, amount: 1 }],
        },
        { type: 'body', metatype: PosSaleDto },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      pipe.transform(
        {
          items: [],
          payments: [{ method: PaymentMethod.CASH, amount: 1 }],
        },
        { type: 'body', metatype: PosSaleDto },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('Round 4 #1 - POS search, barcode lookup, and processSale apply salePrice when variant.price == basePrice and keep override when variant.price !== basePrice', async () => {
    const standardVariant = {
      id: 'var-pos-std',
      sku: 'SKU-STD',
      barcode: '869000000001',
      stock: 10,
      price: 100, // copied from basePrice on creation
      size: 'M',
      color: 'Siyah',
      product: {
        name: 'Elbise',
        salePrice: 80,
        basePrice: 100,
        images: [],
        category: { name: 'Elbise' },
      },
    };
    const overrideVariant = {
      id: 'var-pos-ovr',
      sku: 'SKU-OVR',
      barcode: '869000000002',
      stock: 5,
      price: 120, // explicit variant override !== basePrice
      size: 'XL',
      color: 'Siyah',
      product: {
        name: 'Elbise',
        salePrice: 80,
        basePrice: 100,
        images: [],
        category: { name: 'Elbise' },
      },
    };

    const tx = {
      variant: {
        findFirst: jest.fn(({ where }: any) => {
          if (where.id === 'var-pos-std') return Promise.resolve(standardVariant);
          if (where.id === 'var-pos-ovr') return Promise.resolve(overrideVariant);
          return Promise.resolve(null);
        }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      order: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn(({ data }) =>
          Promise.resolve({
            ...data,
            id: 'ord-pos-r4',
            createdAt: new Date(),
            items: data.items.create,
            payments: data.payments.create,
          }),
        ),
      },
    };

    const prismaMock = {
      $transaction: jest.fn((cb: (client: typeof tx) => Promise<unknown>) =>
        cb(tx),
      ),
      variant: {
        findMany: jest.fn().mockResolvedValue([standardVariant, overrideVariant]),
        findFirst: jest.fn(({ where }: any) => {
          if (where.OR?.[0]?.barcode === '869000000001') {
            return Promise.resolve(standardVariant);
          }
          if (where.OR?.[0]?.barcode === '869000000002') {
            return Promise.resolve(overrideVariant);
          }
          return Promise.resolve(null);
        }),
      },
    };

    const posService = new PosService(prismaMock as unknown as PrismaService);

    const searchProducts = await posService.getProducts('Elbise');
    expect(searchProducts[0].price).toBe(80);
    expect(searchProducts[1].price).toBe(120);

    const stdByBarcode = await posService.getProductByBarcode('869000000001');
    const ovrByBarcode = await posService.getProductByBarcode('869000000002');
    expect(stdByBarcode.price).toBe(80);
    expect(ovrByBarcode.price).toBe(120);

    const sale = await posService.processSale(
      {
        items: [
          { variantId: 'var-pos-std', quantity: 1 },
          { variantId: 'var-pos-ovr', quantity: 1 },
        ],
        payments: [{ method: PaymentMethod.CASH, amount: 200 }],
      },
      'staff-1',
      'staff',
    );
    expect(sale.receipt.total).toBe(200); // 80 + 120
    expect(sale.receipt.items[0].unitPrice).toBe(80);
    expect(sale.receipt.items[1].unitPrice).toBe(120);
  });
});
