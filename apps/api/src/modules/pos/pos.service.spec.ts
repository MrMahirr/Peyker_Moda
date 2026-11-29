import { PaymentMethod, TransactionType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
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
