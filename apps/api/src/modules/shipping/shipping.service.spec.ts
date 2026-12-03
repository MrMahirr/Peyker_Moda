import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { ShipmentStatus } from '@prisma/client';
import { ShippingService } from './shipping.service';

describe('ShippingService', () => {
  const prismaMock = {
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
    configServiceMock.get.mockImplementation(
      (_key: string, defaultValue?: string) => defaultValue,
    );
    service = new ShippingService(
      prismaMock as never,
      cargoServiceMock as never,
      configServiceMock as never,
    );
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
});
