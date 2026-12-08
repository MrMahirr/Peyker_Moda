import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, ShipmentStatus } from '@prisma/client';
import { ShippingService } from './shipping.service';

describe('ShippingService', () => {
  const prismaMock = {
    $transaction: jest.fn(),
    carrier: {
      findUnique: jest.fn(),
    },
    shippingRate: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    shipment: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    order: {
      updateMany: jest.fn(),
    },
  };

  const cargoServiceMock = {
    createShipment: jest.fn(),
    checkStatus: jest.fn(),
  };

  const configServiceMock = {
    get: jest.fn((_key: string, defaultValue?: string) => defaultValue),
  };

  let service: ShippingService;

  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.$transaction.mockImplementation(
      async <T>(cb: (tx: typeof prismaMock) => Promise<T>): Promise<T> =>
        cb(prismaMock),
    );
    configServiceMock.get.mockImplementation(
      (_key: string, defaultValue?: string) => defaultValue,
    );
    service = new ShippingService(
      prismaMock as never,
      cargoServiceMock as never,
      configServiceMock as never,
    );
  });

  describe('createRate', () => {
    const createDto = {
      carrierId: 'carrier-1',
      zone: 'Istanbul',
      minWeight: 0,
      maxWeight: 5,
      price: 89.9,
    };

    it('runs overlap check and create inside a Serializable transaction', async () => {
      prismaMock.carrier.findUnique.mockResolvedValue({ id: 'carrier-1' });
      prismaMock.shippingRate.findFirst.mockResolvedValue(null);
      prismaMock.shippingRate.create.mockResolvedValue({
        id: 'rate-1',
        ...createDto,
        isActive: true,
        carrier: { name: 'Yurtici Kargo' },
      });

      const result = await service.createRate(createDto);

      expect(prismaMock.$transaction).toHaveBeenCalledWith(
        expect.any(Function),
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      expect(result.id).toBe('rate-1');
    });

    it('retries once on P2034 serialization failure and succeeds', async () => {
      const p2034 = new Prisma.PrismaClientKnownRequestError(
        'Transaction failed due to a write conflict or a deadlock',
        { code: 'P2034', clientVersion: '6.0.0' },
      );

      prismaMock.carrier.findUnique.mockResolvedValue({ id: 'carrier-1' });
      prismaMock.shippingRate.findFirst.mockResolvedValue(null);
      prismaMock.shippingRate.create.mockResolvedValue({
        id: 'rate-1',
        ...createDto,
        isActive: true,
        carrier: { name: 'Yurtici Kargo' },
      });

      prismaMock.$transaction
        .mockRejectedValueOnce(p2034)
        .mockImplementationOnce(
          async <T>(cb: (tx: typeof prismaMock) => Promise<T>): Promise<T> =>
            cb(prismaMock),
        );

      const result = await service.createRate(createDto);

      expect(prismaMock.$transaction).toHaveBeenCalledTimes(2);
      expect(result.id).toBe('rate-1');
    });

    it('maps repeated P2034 serialization failures to ConflictException (409)', async () => {
      const p2034 = new Prisma.PrismaClientKnownRequestError(
        'Transaction failed due to a write conflict or a deadlock',
        { code: 'P2034', clientVersion: '6.0.0' },
      );

      prismaMock.$transaction.mockRejectedValue(p2034);

      await expect(service.createRate(createDto)).rejects.toThrow(
        ConflictException,
      );
      expect(prismaMock.$transaction).toHaveBeenCalledTimes(2);
    });
  });

  describe('updateRate', () => {
    it('throws NotFoundException when rate does not exist', async () => {
      prismaMock.shippingRate.findUnique.mockResolvedValue(null);

      await expect(
        service.updateRate('rate-missing', { price: 120 }),
      ).rejects.toThrow(NotFoundException);
    });

    it('throws BadRequestException when maxWeight < minWeight', async () => {
      prismaMock.shippingRate.findUnique.mockResolvedValue({
        id: 'rate-1',
        carrierId: 'carrier-1',
        zone: 'Istanbul',
        minWeight: 2,
        maxWeight: 5,
        price: 50,
        isActive: true,
      });

      await expect(
        service.updateRate('rate-1', { minWeight: 6, maxWeight: 4 }),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws ConflictException when overlapping rate exists', async () => {
      prismaMock.shippingRate.findUnique.mockResolvedValue({
        id: 'rate-1',
        carrierId: 'carrier-1',
        zone: 'Istanbul',
        minWeight: 0,
        maxWeight: 2,
        price: 50,
        isActive: true,
      });
      prismaMock.shippingRate.findFirst.mockResolvedValue({ id: 'rate-2' });

      await expect(
        service.updateRate('rate-1', { maxWeight: 5 }),
      ).rejects.toThrow(ConflictException);
    });

    it('updates and maps shipping rate cleanly', async () => {
      prismaMock.shippingRate.findUnique.mockResolvedValue({
        id: 'rate-1',
        carrierId: 'carrier-1',
        zone: 'Istanbul',
        minWeight: 0,
        maxWeight: 2,
        price: 50,
        isActive: true,
      });
      prismaMock.shippingRate.findFirst.mockResolvedValue(null);
      prismaMock.shippingRate.update.mockResolvedValue({
        id: 'rate-1',
        carrierId: 'carrier-1',
        zone: 'Istanbul',
        minWeight: 0,
        maxWeight: 3,
        price: 75,
        isActive: true,
        carrier: { name: 'Yurtici Kargo' },
      });

      const result = await service.updateRate('rate-1', {
        maxWeight: 3,
        price: 75,
      });

      expect(result).toEqual({
        id: 'rate-1',
        carrierId: 'carrier-1',
        carrierName: 'Yurtici Kargo',
        minWeight: 0,
        maxWeight: 3,
        zone: 'Istanbul',
        price: 75,
        isActive: true,
      });
      expect(prismaMock.$transaction).toHaveBeenCalledWith(
        expect.any(Function),
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    });

    it('retries once on P2034 during updateRate and maps persistent P2034 to ConflictException', async () => {
      const p2034 = new Prisma.PrismaClientKnownRequestError(
        'Transaction failed due to a write conflict or a deadlock',
        { code: 'P2034', clientVersion: '6.0.0' },
      );

      prismaMock.$transaction.mockRejectedValue(p2034);

      await expect(
        service.updateRate('rate-1', { maxWeight: 3 }),
      ).rejects.toThrow(ConflictException);
      expect(prismaMock.$transaction).toHaveBeenCalledTimes(2);
    });
  });

  describe('deleteRate', () => {
    it('deletes an existing rate', async () => {
      prismaMock.shippingRate.findUnique.mockResolvedValue({ id: 'rate-1' });
      prismaMock.shippingRate.delete.mockResolvedValue({ id: 'rate-1' });

      const result = await service.deleteRate('rate-1');

      expect(prismaMock.shippingRate.delete).toHaveBeenCalledWith({
        where: { id: 'rate-1' },
      });
      expect(result).toEqual({ message: 'Kargo tarifesi silindi' });
    });
  });

  describe('getDeliveryReport', () => {
    it('computes average delivery days from delivered shipments', async () => {
      const created = new Date('2026-04-01T00:00:00.000Z');
      const deliveredTwoDays = new Date('2026-04-03T00:00:00.000Z');
      const deliveredFourDays = new Date('2026-04-05T00:00:00.000Z');

      prismaMock.shipment.findMany.mockResolvedValue([
        {
          status: ShipmentStatus.DELIVERED,
          createdAt: created,
          deliveredAt: deliveredTwoDays,
        },
        {
          status: ShipmentStatus.DELIVERED,
          createdAt: created,
          deliveredAt: deliveredFourDays,
        },
        {
          status: ShipmentStatus.RETURNED,
          createdAt: created,
          deliveredAt: null,
        },
        {
          status: ShipmentStatus.IN_TRANSIT,
          createdAt: created,
          deliveredAt: null,
        },
      ]);

      const result = await service.getDeliveryReport({
        startDate: '2026-04-01',
        endDate: '2026-04-30',
      });

      expect(prismaMock.shipment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            createdAt: {
              gte: new Date('2026-03-31T21:00:00.000Z'),
              lte: new Date('2026-04-30T20:59:59.999Z'),
            },
          },
        }),
      );

      expect(result).toEqual({
        delivered: 2,
        returned: 1,
        inTransit: 1,
        avgDeliveryDays: 3,
      });
    });

    it('uses configured app.businessTimezone when computing date boundaries', async () => {
      configServiceMock.get.mockReturnValue('UTC');
      prismaMock.shipment.findMany.mockResolvedValue([]);

      await service.getDeliveryReport({
        startDate: '2026-04-01',
        endDate: '2026-04-30',
      });

      expect(configServiceMock.get).toHaveBeenCalledWith(
        'app.businessTimezone',
        'Europe/Istanbul',
      );
      expect(prismaMock.shipment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            createdAt: {
              gte: new Date('2026-04-01T00:00:00.000Z'),
              lte: new Date('2026-04-30T23:59:59.999Z'),
            },
          },
        }),
      );
    });

    it('throws BadRequestException for invalid date input', async () => {
      await expect(
        service.getDeliveryReport({
          startDate: 'not-a-date',
          endDate: '2026-04-30',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('QA O1 - Order.deliveredAt stamping on shipment delivery', () => {
    it('updateShipmentStatus stamps order.deliveredAt only where null when marked DELIVERED and preserves existing shipment.deliveredAt', async () => {
      const existingShipmentDeliveredAt = new Date('2026-12-02T10:00:00.000Z');
      prismaMock.shipment.findUnique.mockResolvedValueOnce({
        id: 'ship-1',
        orderId: 'ord-1',
        status: ShipmentStatus.IN_TRANSIT,
        deliveredAt: null,
      });
      prismaMock.shipment.update.mockImplementationOnce(
        async ({
          data,
        }: {
          data: { status: ShipmentStatus; deliveredAt: Date | null };
        }) => ({
          id: 'ship-1',
          orderId: 'ord-1',
          carrierId: 'carrier-1',
          trackingNumber: 'TRK-1',
          status: data.status,
          recipientName: 'Ayşe Yılmaz',
          recipientPhone: '05551234567',
          recipientAddress: 'İstanbul',
          shippingCost: 0,
          deliveredAt: data.deliveredAt,
          createdAt: new Date('2026-12-01T10:00:00.000Z'),
          order: { orderNumber: 'PM-20261201-00001' },
          carrier: { name: 'Yurtiçi Kargo' },
        }),
      );
      prismaMock.order.updateMany.mockResolvedValueOnce({ count: 1 });

      await service.updateShipmentStatus('ship-1', {
        status: ShipmentStatus.DELIVERED,
      });

      expect(prismaMock.order.updateMany).toHaveBeenCalledWith({
        where: { id: 'ord-1', deliveredAt: null },
        data: { deliveredAt: expect.any(Date) },
      });

      // When shipment already has deliveredAt, keeps original timestamp and still guards order.deliveredAt: null
      prismaMock.shipment.findUnique.mockResolvedValueOnce({
        id: 'ship-1',
        orderId: 'ord-1',
        status: ShipmentStatus.DELIVERED,
        deliveredAt: existingShipmentDeliveredAt,
      });
      prismaMock.shipment.update.mockImplementationOnce(
        async ({
          data,
        }: {
          data: { status: ShipmentStatus; deliveredAt: Date | null };
        }) => ({
          id: 'ship-1',
          orderId: 'ord-1',
          carrierId: 'carrier-1',
          trackingNumber: 'TRK-1',
          status: data.status,
          recipientName: 'Ayşe Yılmaz',
          recipientPhone: '05551234567',
          recipientAddress: 'İstanbul',
          shippingCost: 0,
          deliveredAt: data.deliveredAt,
          createdAt: new Date('2026-12-01T10:00:00.000Z'),
          order: { orderNumber: 'PM-20261201-00001' },
          carrier: { name: 'Yurtiçi Kargo' },
        }),
      );
      prismaMock.order.updateMany.mockResolvedValueOnce({ count: 0 });

      await service.updateShipmentStatus('ship-1', {
        status: ShipmentStatus.DELIVERED,
      });

      expect(prismaMock.shipment.update).toHaveBeenLastCalledWith(
        expect.objectContaining({
          data: {
            status: ShipmentStatus.DELIVERED,
            deliveredAt: existingShipmentDeliveredAt,
          },
        }),
      );
      expect(prismaMock.order.updateMany).toHaveBeenLastCalledWith({
        where: { id: 'ord-1', deliveredAt: null },
        data: { deliveredAt: existingShipmentDeliveredAt },
      });
    });

    it('trackShipment stamps order.deliveredAt only where null when provider reports DELIVERED', async () => {
      const providerDeliveredAt = new Date('2026-12-05T14:30:00.000Z');
      prismaMock.shipment.findUnique.mockResolvedValueOnce({
        id: 'ship-2',
        orderId: 'ord-2',
        trackingNumber: 'TRK-2',
        status: ShipmentStatus.IN_TRANSIT,
        deliveredAt: null,
        createdAt: new Date('2026-12-01T10:00:00.000Z'),
      });
      cargoServiceMock.checkStatus.mockResolvedValueOnce({
        status: 'delivered',
        description: 'Teslim edildi',
        updatedAt: providerDeliveredAt,
      });
      prismaMock.shipment.update.mockResolvedValueOnce({});
      prismaMock.order.updateMany.mockResolvedValueOnce({ count: 1 });

      await service.trackShipment('ship-2');

      expect(prismaMock.shipment.update).toHaveBeenCalledWith({
        where: { id: 'ship-2' },
        data: {
          status: ShipmentStatus.DELIVERED,
          deliveredAt: providerDeliveredAt,
        },
      });
      expect(prismaMock.order.updateMany).toHaveBeenCalledWith({
        where: { id: 'ord-2', deliveredAt: null },
        data: { deliveredAt: providerDeliveredAt },
      });
    });
  });
});
