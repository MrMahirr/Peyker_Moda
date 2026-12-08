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
import {
  CUSTOMER_RETURN_WINDOW_EXPIRED_MESSAGE,
  evaluateCustomerReturnEligibility,
} from '../../common/utils';
import { ReturnsService } from '../returns/returns.service';
import { TaxSettingsService } from '../settings/tax-settings.service';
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

    prisma.payment.groupBy.mockImplementation((args: { by: string[] }) => {
      if (args.by.includes('orderId')) {
        return Promise.resolve([
          { orderId: 'o1' },
          { orderId: 'o2' },
          { orderId: 'o3' },
          { orderId: 'o4' },
          { orderId: 'o5' },
          { orderId: 'o6' },
        ]);
      }
      return Promise.resolve([
        {
          method: PaymentMethod.CASH,
          kind: PaymentKind.CHARGE,
          _sum: { amount: 300 },
          _count: 2,
        },
        {
          method: PaymentMethod.CREDIT_CARD,
          kind: PaymentKind.CHARGE,
          _sum: { amount: 700 },
          _count: 3,
        },
        {
          method: PaymentMethod.BANK_TRANSFER,
          kind: PaymentKind.CHARGE,
          _sum: { amount: 200 },
          _count: 1,
        },
        {
          method: PaymentMethod.CASH,
          kind: PaymentKind.REFUND,
          _sum: { amount: 120 },
          _count: 1,
        },
      ]);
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

    // totalSales = (300 + 700 + 200) - 120 = 1080, totalTransactions = 6
    // expectedBalance = 500 (açılış) + 300 (nakit) - 120 (nakit iade) = 680
    // difference = 675 - 680 = -5
    expect(result.totalSales).toBe(1080);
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
    expect(updateArgs.data.totalSales).toBe(1080);
    expect(updateArgs.data.totalTransactions).toBe(6);

    expect(prisma.payment.groupBy).toHaveBeenCalledWith({
      by: ['method', 'kind'],
      where: {
        posSessionId: sessionId,
        status: PaymentStatus.COMPLETED,
        method: { not: PaymentMethod.STORE_CREDIT },
      },
      _sum: { amount: true },
      _count: true,
    });

    expect(prisma.transaction.aggregate).not.toHaveBeenCalled();
  });

  it('yalnızca kart satışı ve nakit iade varsa açılış bakiyesinden nakit iadeyi düşer', async () => {
    prisma.posSession.findUnique.mockResolvedValue({
      id: sessionId,
      userId,
      openingBalance: 1000,
      openedAt,
      closedAt: null,
    });

    prisma.payment.groupBy.mockImplementation((args: { by: string[] }) => {
      if (args.by.includes('orderId')) {
        return Promise.resolve([{ orderId: 'o1' }, { orderId: 'o2' }]);
      }
      return Promise.resolve([
        {
          method: PaymentMethod.CREDIT_CARD,
          kind: PaymentKind.CHARGE,
          _sum: { amount: 450.5 },
          _count: 2,
        },
        {
          method: PaymentMethod.CASH,
          kind: PaymentKind.REFUND,
          _sum: { amount: 150.25 },
          _count: 1,
        },
      ]);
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

    expect(result.totalSales).toBe(300.25);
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
    prisma.payment.groupBy.mockImplementation((args: { by: string[] }) => {
      if (args.by.includes('orderId')) {
        return Promise.resolve([
          { orderId: 'o1' },
          { orderId: 'o2' },
          { orderId: 'o3' },
          { orderId: 'o4' },
          { orderId: 'o5' },
        ]);
      }
      return Promise.resolve([
        {
          method: PaymentMethod.CASH,
          kind: PaymentKind.CHARGE,
          _sum: { amount: 400 },
          _count: 4,
        },
        {
          method: PaymentMethod.CREDIT_CARD,
          kind: PaymentKind.CHARGE,
          _sum: { amount: 600 },
          _count: 2,
        },
        {
          method: PaymentMethod.CASH,
          kind: PaymentKind.REFUND,
          _sum: { amount: 50 },
          _count: 1,
        },
      ]);
    });

    const report = await service.getSessionReport(sessionId, userId, 'staff');

    expect(report).toEqual({
      session,
      paymentsByMethod: [
        { method: PaymentMethod.CASH, total: 350, count: 4 },
        { method: PaymentMethod.CREDIT_CARD, total: 600, count: 2 },
      ],
      totalSales: 950,
      totalTransactions: 5,
      cashSales: 400,
      cashRefunds: 50,
      expectedBalance: 600,
    });

    expect(prisma.payment.groupBy).toHaveBeenCalledTimes(2);
    expect(prisma.payment.groupBy).toHaveBeenCalledWith({
      by: ['method', 'kind'],
      where: {
        posSessionId: sessionId,
        status: PaymentStatus.COMPLETED,
        method: { not: PaymentMethod.STORE_CREDIT },
      },
      _sum: { amount: true },
      _count: true,
    });
    expect(prisma.payment.groupBy).toHaveBeenCalledWith({
      by: ['orderId'],
      where: {
        posSessionId: sessionId,
        status: PaymentStatus.COMPLETED,
        method: { not: PaymentMethod.STORE_CREDIT },
        kind: PaymentKind.CHARGE,
      },
    });
    expect(prisma.transaction.aggregate).not.toHaveBeenCalled();
  });

  it('getCurrentSession aktif oturum için lte olmadan canlı nakit özetini döndürür', async () => {
    prisma.posSession.findFirst.mockResolvedValue({
      id: sessionId,
      userId,
      openingBalance: 200,
      openedAt,
      closedAt: null,
    });
    prisma.payment.groupBy.mockImplementation((args: { by: string[] }) => {
      if (args.by.includes('orderId')) {
        // 1 split-payment order (CASH + CREDIT_CARD) + 1 card order = 2 distinct orders (3 payment rows)
        return Promise.resolve([{ orderId: 'o1' }, { orderId: 'o2' }]);
      }
      return Promise.resolve([
        {
          method: PaymentMethod.CASH,
          kind: PaymentKind.CHARGE,
          _sum: { amount: 150 },
          _count: 1,
        },
        {
          method: PaymentMethod.CREDIT_CARD,
          kind: PaymentKind.CHARGE,
          _sum: { amount: 350 },
          _count: 2,
        },
      ]);
    });

    const current = await service.getCurrentSession(userId);

    expect(current).toMatchObject({
      id: sessionId,
      openingBalance: 200,
      totalSales: 500,
      totalTransactions: 2,
      cashSales: 150,
      cashRefunds: 0,
      expectedBalance: 350,
    });

    expect(prisma.payment.groupBy).toHaveBeenCalledWith({
      by: ['method', 'kind'],
      where: {
        posSessionId: sessionId,
        status: PaymentStatus.COMPLETED,
        method: { not: PaymentMethod.STORE_CREDIT },
      },
      _sum: { amount: true },
      _count: true,
    });
    expect(prisma.transaction.aggregate).not.toHaveBeenCalled();
  });

  it('getCurrentSession açık oturum yoksa null döndürür', async () => {
    prisma.posSession.findFirst.mockResolvedValue(null);

    const current = await service.getCurrentSession(userId);

    expect(current).toBeNull();
    expect(prisma.payment.groupBy).not.toHaveBeenCalled();
    expect(prisma.transaction.aggregate).not.toHaveBeenCalled();
  });

  it('excludes STORE_CREDIT from session report totals/paymentsByMethod and computes expectedBalance consistently with cash addPayment and cancel refunds', async () => {
    const session = {
      id: sessionId,
      userId,
      openingBalance: 100,
      openedAt,
      closedAt: null,
      user: { firstName: 'Ayşe', lastName: 'Yılmaz' },
    };
    prisma.posSession.findUnique.mockResolvedValue(session);
    // Sale 60 cash + exchange new sale (60 STORE_CREDIT + 35 CASH) + addPayment 50 CASH - cancel refund 25 CASH
    // => cashSales = 60 + 35 + 50 = 145, cashRefunds = 25, totalSales = 120, expectedBalance = 100 + 145 - 25 = 220
    prisma.payment.groupBy.mockImplementation((args: { by: string[] }) => {
      if (args.by.includes('orderId')) {
        return Promise.resolve([
          { orderId: 'o1' },
          { orderId: 'o2' },
          { orderId: 'o3' },
        ]);
      }
      return Promise.resolve([
        {
          method: PaymentMethod.CASH,
          kind: PaymentKind.CHARGE,
          _sum: { amount: 145 },
          _count: 3,
        },
        {
          method: PaymentMethod.STORE_CREDIT,
          kind: PaymentKind.CHARGE,
          _sum: { amount: 60 },
          _count: 1,
        },
        {
          method: PaymentMethod.CASH,
          kind: PaymentKind.REFUND,
          _sum: { amount: 25 },
          _count: 1,
        },
      ]);
    });

    const report = await service.getSessionReport(sessionId, userId, 'staff');

    expect(report.totalSales).toBe(120);
    expect(report.totalTransactions).toBe(3);
    expect(report.cashSales).toBe(145);
    expect(report.cashRefunds).toBe(25);
    expect(report.expectedBalance).toBe(220);
    expect(report.paymentsByMethod).toEqual([
      { method: PaymentMethod.CASH, total: 120, count: 3 },
    ]);
  });

  it('getSessionReport returns 404 for staff accessing another user session, allows own session and admin/manager any', async () => {
    const otherSession = {
      id: 'session-other',
      userId: 'staff-2',
      openingBalance: 100,
      openedAt,
      closedAt: null,
      user: { firstName: 'Mehmet', lastName: 'Kaya' },
    };
    prisma.posSession.findUnique.mockResolvedValue(otherSession);
    prisma.payment.groupBy.mockImplementation((args: { by: string[] }) =>
      Promise.resolve(
        args.by.includes('orderId')
          ? [{ orderId: 'ord-split' }]
          : [
              {
                method: PaymentMethod.CASH,
                kind: PaymentKind.CHARGE,
                _sum: { amount: 50 },
                _count: 1,
              },
              {
                method: PaymentMethod.CREDIT_CARD,
                kind: PaymentKind.CHARGE,
                _sum: { amount: 75 },
                _count: 1,
              },
            ],
      ),
    );

    await expect(
      service.getSessionReport('session-other', 'staff-1', 'staff'),
    ).rejects.toThrow(new NotFoundException('Oturum bulunamadı'));

    // Own session succeeds for staff and counts distinct orders (1, not 2 payment rows)
    const ownReport = await service.getSessionReport(
      'session-other',
      'staff-2',
      'staff',
    );
    expect(ownReport.totalTransactions).toBe(1);
    expect(ownReport.totalSales).toBe(125);

    // Manager and admin can read any session
    await expect(
      service.getSessionReport('session-other', 'mgr-1', 'manager'),
    ).resolves.toMatchObject({ totalTransactions: 1 });
    await expect(
      service.getSessionReport('session-other', 'admin-1', 'admin'),
    ).resolves.toMatchObject({ totalTransactions: 1 });
  });
});

describe('PosService - server pricing & discount controls (C2)', () => {
  it('computes unit prices from server catalog, rejects staff discounts (403), and validates bounds', async () => {
    const tx = {
      posSession: {
        findFirst: jest.fn().mockResolvedValue({ id: 'sess-c2-1' }),
      },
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
        create: jest.fn(({ data }) =>
          Promise.resolve({ id: 'hold-1', ...data }),
        ),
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
      posSession: {
        findFirst: jest.fn().mockResolvedValue({ id: 'sess-r4-1' }),
      },
      variant: {
        findFirst: jest.fn(({ where }: any) => {
          if (where.id === 'var-pos-std')
            return Promise.resolve(standardVariant);
          if (where.id === 'var-pos-ovr')
            return Promise.resolve(overrideVariant);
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
        findMany: jest
          .fn()
          .mockResolvedValue([standardVariant, overrideVariant]),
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

  it('snapshots VAT rate & amount on POS Order and OrderItems (with order discount allocated across lines)', async () => {
    const tx = {
      variant: {
        findFirst: jest.fn(({ where }: any) => {
          if (where.id === 'v1') {
            return Promise.resolve({
              id: 'v1',
              stock: 5,
              price: null,
              size: 'S',
              color: 'Siyah',
              product: { name: 'Etek', salePrice: null, basePrice: 120 },
            });
          }
          return Promise.resolve({
            id: 'v2',
            stock: 5,
            price: null,
            size: 'M',
            color: 'Beyaz',
            product: { name: 'Bluz', salePrice: null, basePrice: 60 },
          });
        }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      posSession: {
        findFirst: jest.fn().mockResolvedValue({ id: 'sess-open-1' }),
      },
      order: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn(({ data }) =>
          Promise.resolve({
            id: 'ord-vat-pos',
            createdAt: new Date(),
            ...data,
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
    };
    const taxSettingsMock = {
      getTaxRate: jest.fn().mockResolvedValue(20),
    };

    const posService = new PosService(
      prismaMock as unknown as PrismaService,
      taxSettingsMock as unknown as TaxSettingsService,
    );

    // Subtotal 180 (120 + 60), order discount 60 -> net 120, VAT @ 20% = 20.00
    const sale = await posService.processSale(
      {
        items: [
          { variantId: 'v1', quantity: 1 },
          { variantId: 'v2', quantity: 1 },
        ],
        discountAmount: 60,
        payments: [{ method: PaymentMethod.CASH, amount: 120 }],
      },
      'mgr-1',
      'manager',
    );

    expect(taxSettingsMock.getTaxRate).toHaveBeenCalledTimes(1);
    const createdData = tx.order.create.mock.calls[0][0].data;
    expect(createdData.taxRate).toBe(20);
    expect(createdData.taxAmount).toBe(20);
    expect(createdData.posSessionId).toBe('sess-open-1');
    expect(createdData.payments.create[0]).toMatchObject({
      kind: PaymentKind.CHARGE,
      posSessionId: 'sess-open-1',
    });
    const lineTaxSum = Number(
      createdData.items.create
        .reduce((s: number, i: { taxAmount: number }) => s + i.taxAmount, 0)
        .toFixed(2),
    );
    expect(lineTaxSum).toBe(20);
    expect(sale.order.taxAmount).toBe(20);
  });
});

describe('PosService - mandatory POS session, held sales ownership & exchange credit (Batch 2 Step B2: C & D)', () => {
  const makeTxAndService = (overrides?: {
    activeSessionId?: string | null;
    returns?: any[];
    variantPrice?: number;
  }) => {
    const activeSessionId =
      overrides?.activeSessionId === undefined
        ? 'sess-active-1'
        : overrides.activeSessionId;
    const variantPrice = overrides?.variantPrice ?? 300;
    const returnsList = overrides?.returns ?? [];

    const tx = {
      posSession: {
        findFirst: jest
          .fn()
          .mockResolvedValue(activeSessionId ? { id: activeSessionId } : null),
      },
      return: {
        findMany: jest.fn().mockResolvedValue(returnsList),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      variant: {
        findFirst: jest.fn().mockResolvedValue({
          id: '11111111-1111-4111-8111-111111111111',
          stock: 10,
          price: null,
          size: 'M',
          color: 'Siyah',
          product: { name: 'Ceket', salePrice: null, basePrice: variantPrice },
        }),
        update: jest.fn().mockResolvedValue({ id: 'old-var-1' }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      order: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn(({ data }) =>
          Promise.resolve({
            id: 'ord-new-exchange-1',
            createdAt: new Date(),
            ...data,
            items: data.items.create,
            payments: data.payments.create,
          }),
        ),
        update: jest.fn().mockResolvedValue({ id: 'ord-orig-1' }),
      },
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'ord-orig-1' }]),
    };

    const prismaMock = {
      $transaction: jest.fn((cb: (client: typeof tx) => Promise<unknown>) =>
        cb(tx),
      ),
      posSession: tx.posSession,
      heldSale: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn(),
        delete: jest.fn().mockResolvedValue({}),
      },
    };

    const posService = new PosService(prismaMock as unknown as PrismaService);
    return { tx, prismaMock, posService };
  };

  it('rejects processSale with 400 "Satış için önce kasa oturumu açın" when user has no open PosSession', async () => {
    const { posService, tx } = makeTxAndService({ activeSessionId: null });

    await expect(
      posService.processSale(
        {
          items: [
            { variantId: '11111111-1111-4111-8111-111111111111', quantity: 1 },
          ],
          payments: [{ method: PaymentMethod.CASH, amount: 300 }],
        },
        'staff-1',
        'staff',
      ),
    ).rejects.toThrow(
      new BadRequestException('Satış için önce kasa oturumu açın'),
    );

    expect(tx.order.create).not.toHaveBeenCalled();
  });

  it('applies COMPLETED exchange return as STORE_CREDIT tender, settles only remainder, locks original order, and sets creditedOrderId', async () => {
    const completedReturn = {
      id: '22222222-2222-4222-8222-222222222222',
      orderId: 'ord-orig-1',
      status: ReturnStatus.COMPLETED,
      refundAmount: 180,
      creditedOrderId: null,
      items: [{ variantId: 'old-var-1', quantity: 1 }],
      order: {
        id: 'ord-orig-1',
        orderNumber: 'PM-ORIG-1',
        status: OrderStatus.COMPLETED,
        items: [{ variantId: 'old-var-1', quantity: 1 }],
        payments: [
          {
            id: 'pay-1',
            kind: PaymentKind.CHARGE,
            method: PaymentMethod.CASH,
            status: PaymentStatus.COMPLETED,
            amount: 180,
            reference: null,
          },
        ],
        returns: [],
      },
    };

    const { tx, posService } = makeTxAndService({
      returns: [completedReturn],
      variantPrice: 300,
    });

    const result = await posService.processSale(
      {
        items: [
          { variantId: '11111111-1111-4111-8111-111111111111', quantity: 1 },
        ],
        exchangeReturnIds: [completedReturn.id],
        payments: [{ method: PaymentMethod.CASH, amount: 150 }],
      },
      'staff-1',
      'staff',
    );

    expect(tx.$queryRaw).toHaveBeenCalled();
    const createdData = tx.order.create.mock.calls[0][0].data;
    expect(createdData.posSessionId).toBe('sess-active-1');
    expect(createdData.totalAmount).toBe(300);
    expect(createdData.paidAmount).toBe(300);
    expect(createdData.payments.create).toEqual([
      expect.objectContaining({
        method: PaymentMethod.STORE_CREDIT,
        kind: PaymentKind.CHARGE,
        amount: 180,
        status: PaymentStatus.COMPLETED,
        posSessionId: 'sess-active-1',
      }),
      expect.objectContaining({
        method: PaymentMethod.CASH,
        kind: PaymentKind.CHARGE,
        amount: 120,
        status: PaymentStatus.COMPLETED,
        posSessionId: 'sess-active-1',
      }),
    ]);
    expect(result.change).toBe(30);
    expect(result.receipt.exchangeCredit).toBe(180);
    expect(result.receipt.amountDue).toBe(120);
    expect(tx.return.updateMany).toHaveBeenCalledWith({
      where: { id: completedReturn.id, creditedOrderId: null },
      data: { creditedOrderId: 'ord-new-exchange-1' },
    });
  });

  it('completes APPROVED exchange return inside the same sale transaction, restocks items, and supports exact-match 0 TL remainder', async () => {
    const approvedReturn = {
      id: '33333333-3333-4333-8333-333333333333',
      orderId: 'ord-orig-2',
      status: ReturnStatus.APPROVED,
      refundAmount: 300,
      creditedOrderId: null,
      items: [{ variantId: 'old-var-2', quantity: 1 }],
      order: {
        id: 'ord-orig-2',
        orderNumber: 'PM-ORIG-2',
        status: OrderStatus.COMPLETED,
        items: [{ variantId: 'old-var-2', quantity: 1 }],
        payments: [],
        returns: [],
      },
    };

    const { tx, posService } = makeTxAndService({
      returns: [approvedReturn],
      variantPrice: 300,
    });

    const result = await posService.processSale(
      {
        items: [
          { variantId: '11111111-1111-4111-8111-111111111111', quantity: 1 },
        ],
        exchangeReturnIds: [approvedReturn.id],
        payments: [],
      },
      'staff-1',
      'staff',
    );

    expect(tx.return.updateMany).toHaveBeenCalledWith({
      where: {
        id: approvedReturn.id,
        status: ReturnStatus.APPROVED,
        creditedOrderId: null,
      },
      data: {
        status: ReturnStatus.COMPLETED,
        completedAt: expect.any(Date),
        refundMethod: PaymentMethod.STORE_CREDIT,
      },
    });
    expect(tx.variant.update).toHaveBeenCalledWith({
      where: { id: 'old-var-2' },
      data: { stock: { increment: 1 } },
    });
    expect(tx.order.update).toHaveBeenCalledWith({
      where: { id: 'ord-orig-2' },
      data: { status: OrderStatus.RETURNED },
    });
    expect(result.receipt.exchangeCredit).toBe(300);
    expect(result.receipt.amountDue).toBe(0);
    expect(result.change).toBe(0);
  });

  it('rejects exchange when credit > new sale total with exact message', async () => {
    const bigReturn = {
      id: '44444444-4444-4444-8444-444444444444',
      orderId: 'ord-orig-3',
      status: ReturnStatus.COMPLETED,
      refundAmount: 450,
      creditedOrderId: null,
      items: [{ variantId: 'old-var-3', quantity: 1 }],
      order: {
        id: 'ord-orig-3',
        orderNumber: 'PM-ORIG-3',
        status: OrderStatus.COMPLETED,
        items: [{ variantId: 'old-var-3', quantity: 1 }],
        payments: [],
        returns: [],
      },
    };

    const { posService, tx } = makeTxAndService({
      returns: [bigReturn],
      variantPrice: 300,
    });

    await expect(
      posService.processSale(
        {
          items: [
            { variantId: '11111111-1111-4111-8111-111111111111', quantity: 1 },
          ],
          exchangeReturnIds: [bigReturn.id],
          payments: [],
        },
        'staff-1',
        'staff',
      ),
    ).rejects.toThrow(
      new BadRequestException(
        'Değişim tutarı yeni satıştan büyük; farkı iade akışından yapın',
      ),
    );
    expect(tx.order.create).not.toHaveBeenCalled();
  });

  it('rejects exchange return that was already credited or already refunded', async () => {
    const alreadyCredited = {
      id: '55555555-5555-4555-8555-555555555555',
      orderId: 'ord-orig-4',
      status: ReturnStatus.COMPLETED,
      refundAmount: 100,
      creditedOrderId: 'ord-prev-99',
      items: [],
      order: {
        id: 'ord-orig-4',
        orderNumber: 'PM-ORIG-4',
        status: OrderStatus.COMPLETED,
        items: [],
        payments: [],
        returns: [],
      },
    };

    const { posService: svc1 } = makeTxAndService({
      returns: [alreadyCredited],
    });
    await expect(
      svc1.processSale(
        {
          items: [
            { variantId: '11111111-1111-4111-8111-111111111111', quantity: 1 },
          ],
          exchangeReturnIds: [alreadyCredited.id],
          payments: [{ method: PaymentMethod.CASH, amount: 200 }],
        },
        'staff-1',
        'staff',
      ),
    ).rejects.toThrow(/zaten başka bir satışta/i);

    const alreadyRefunded = {
      ...alreadyCredited,
      id: '66666666-6666-4666-8666-666666666666',
      creditedOrderId: null,
      order: {
        ...alreadyCredited.order,
        payments: [
          {
            id: 'pay-ref-1',
            kind: PaymentKind.REFUND,
            method: PaymentMethod.CASH,
            status: PaymentStatus.COMPLETED,
            amount: 100,
            reference: '66666666-6666-4666-8666-666666666666',
          },
        ],
      },
    };

    const { posService: svc2 } = makeTxAndService({
      returns: [alreadyRefunded],
    });
    await expect(
      svc2.processSale(
        {
          items: [
            { variantId: '11111111-1111-4111-8111-111111111111', quantity: 1 },
          ],
          exchangeReturnIds: [alreadyRefunded.id],
          payments: [{ method: PaymentMethod.CASH, amount: 200 }],
        },
        'staff-1',
        'staff',
      ),
    ).rejects.toThrow(/Para iadesi yapılmış/i);
  });

  it('scopes held sales list/resume/delete to current user for staff, allows admin/manager all, and requires open session on resume', async () => {
    const { prismaMock, posService } = makeTxAndService({
      activeSessionId: null,
    });

    await posService.getHeldSales('staff-1', 'staff');
    expect(prismaMock.heldSale.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: { userId: 'staff-1' } }),
    );

    await posService.getHeldSales('mgr-1', 'manager');
    expect(prismaMock.heldSale.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: {} }),
    );

    await expect(
      posService.getHeldSale('hold-1', 'staff-1', 'staff'),
    ).rejects.toThrow(
      new BadRequestException('Satış için önce kasa oturumu açın'),
    );

    prismaMock.heldSale.findUnique.mockResolvedValue({
      id: 'hold-other',
      userId: 'staff-2',
    });
    await expect(
      posService.cancelHeldSale('hold-other', 'staff-1', 'staff'),
    ).rejects.toThrow(new NotFoundException('Bekleyen satış bulunamadı'));

    await posService.cancelHeldSale('hold-other', 'mgr-1', 'manager');
    expect(prismaMock.heldSale.delete).toHaveBeenCalledWith({
      where: { id: 'hold-other' },
    });
  });

  it('returns 404 (NotFoundException) for GET /pos/queue/:id when staff accesses another user held sale', async () => {
    const { prismaMock, posService } = makeTxAndService({
      activeSessionId: 'sess-staff-1',
    });
    prismaMock.heldSale.findUnique.mockResolvedValue({
      id: 'hold-other',
      userId: 'staff-2',
      customer: null,
    });

    await expect(
      posService.getHeldSale('hold-other', 'staff-1', 'staff'),
    ).rejects.toThrow(new NotFoundException('Bekleyen satış bulunamadı'));
  });

  it('rejects POS exchange when saleDto.customerId and original order customerId both exist and differ (400)', async () => {
    const otherCustomerReturn = {
      id: '77777777-7777-4777-8777-777777777777',
      orderId: 'ord-orig-cust-a',
      status: ReturnStatus.APPROVED,
      refundAmount: 100,
      creditedOrderId: null,
      items: [{ variantId: 'old-var-1', quantity: 1 }],
      order: {
        id: 'ord-orig-cust-a',
        orderNumber: 'PM-CUST-A',
        customerId: 'cust-A',
        status: OrderStatus.COMPLETED,
        items: [{ variantId: 'old-var-1', quantity: 1 }],
        payments: [],
        returns: [],
      },
    };

    const { posService, tx } = makeTxAndService({
      returns: [otherCustomerReturn],
      variantPrice: 200,
    });

    await expect(
      posService.processSale(
        {
          customerId: 'cust-B',
          items: [
            { variantId: '11111111-1111-4111-8111-111111111111', quantity: 1 },
          ],
          exchangeReturnIds: [otherCustomerReturn.id],
          payments: [{ method: PaymentMethod.CASH, amount: 100 }],
        },
        'staff-1',
        'staff',
      ),
    ).rejects.toThrow(
      new BadRequestException(
        'Değişim iadesi farklı bir müşteriye ait sipariş için kullanılamaz',
      ),
    );
    expect(tx.return.updateMany).not.toHaveBeenCalled();
    expect(tx.order.create).not.toHaveBeenCalled();

    // Original order has customerId, but new sale has no customerId -> reject 400
    await expect(
      posService.processSale(
        {
          items: [
            { variantId: '11111111-1111-4111-8111-111111111111', quantity: 1 },
          ],
          exchangeReturnIds: [otherCustomerReturn.id],
          payments: [{ method: PaymentMethod.CASH, amount: 100 }],
        },
        'staff-1',
        'staff',
      ),
    ).rejects.toThrow(
      new BadRequestException(
        'Müşteriye ait siparişin değişim iadesi için aynı müşteri seçilmelidir',
      ),
    );
    expect(tx.return.updateMany).not.toHaveBeenCalled();
    expect(tx.order.create).not.toHaveBeenCalled();

    // Matching customerId succeeds
    await expect(
      posService.processSale(
        {
          customerId: 'cust-A',
          items: [
            { variantId: '11111111-1111-4111-8111-111111111111', quantity: 1 },
          ],
          exchangeReturnIds: [otherCustomerReturn.id],
          payments: [{ method: PaymentMethod.CASH, amount: 100 }],
        },
        'staff-1',
        'staff',
      ),
    ).resolves.toBeDefined();

    // Original order without customerId may be credited to any sale (with or without customerId)
    const anonymousOrderReturn = {
      ...otherCustomerReturn,
      id: '88888888-8888-4888-8888-888888888888',
      order: {
        ...otherCustomerReturn.order,
        customerId: null,
      },
    };
    const { posService: anonSvc } = makeTxAndService({
      returns: [anonymousOrderReturn],
      variantPrice: 200,
    });
    await expect(
      anonSvc.processSale(
        {
          customerId: 'cust-B',
          items: [
            { variantId: '11111111-1111-4111-8111-111111111111', quantity: 1 },
          ],
          exchangeReturnIds: [anonymousOrderReturn.id],
          payments: [{ method: PaymentMethod.CASH, amount: 100 }],
        },
        'staff-1',
        'staff',
      ),
    ).resolves.toBeDefined();
  });

  it('QA F3d-1: processSale stamps deliveredAt at sale time so customer return is rejected after 15 days with canReturn=false and populated returnDeadline', async () => {
    const saleTime = new Date('2026-11-01T10:00:00.000Z');
    const fifteenDaysLater = new Date(
      saleTime.getTime() + 15 * 24 * 60 * 60 * 1000,
    );
    const expectedDeadline = new Date(
      saleTime.getTime() + 14 * 24 * 60 * 60 * 1000,
    ).toISOString();

    jest.useFakeTimers();
    try {
      jest.setSystemTime(saleTime);
      const { posService, tx } = makeTxAndService({ variantPrice: 250 });

      const sale = await posService.processSale(
        {
          customerId: 'cust-pos-1',
          items: [
            { variantId: '11111111-1111-4111-8111-111111111111', quantity: 1 },
          ],
          payments: [{ method: PaymentMethod.CASH, amount: 250 }],
        },
        'staff-1',
        'staff',
      );

      const createdData = tx.order.create.mock.calls[0][0].data;
      expect(createdData.status).toBe(OrderStatus.COMPLETED);
      expect(createdData.deliveredAt).toEqual(saleTime);

      jest.setSystemTime(fifteenDaysLater);

      const eligibility = evaluateCustomerReturnEligibility(
        {
          status: sale.order.status,
          deliveredAt: createdData.deliveredAt,
          shipments: [],
        },
        { now: fifteenDaysLater },
      );
      expect(eligibility.canReturn).toBe(false);
      expect(eligibility.returnDeadline).toBe(expectedDeadline);

      const returnsPrismaMock = {
        order: {
          findFirst: jest.fn().mockResolvedValueOnce({
            id: sale.order.id,
            customerId: 'cust-pos-1',
            status: sale.order.status,
            deliveredAt: createdData.deliveredAt,
            createdAt: saleTime,
            updatedAt: saleTime,
            shipments: [],
          }),
        },
      };
      const returnsService = new ReturnsService(
        returnsPrismaMock as unknown as PrismaService,
      );

      await expect(
        returnsService.createCustomerReturn('cust-pos-1', sale.order.id, {
          reason: 'Beden uymadı',
          items: [
            { variantId: '11111111-1111-4111-8111-111111111111', quantity: 1 },
          ],
        }),
      ).rejects.toThrow(
        new BadRequestException(CUSTOMER_RETURN_WINDOW_EXPIRED_MESSAGE),
      );
    } finally {
      jest.useRealTimers();
    }
  });
});
