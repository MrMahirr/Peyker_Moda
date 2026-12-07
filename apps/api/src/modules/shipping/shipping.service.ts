import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CarrierCode, Prisma, ShipmentStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CargoService } from '../cargo/cargo.service';
import {
  DEFAULT_BUSINESS_TIMEZONE,
  stampOrderDeliveredAtIfNull,
  toBusinessDayRange,
} from '../../common/utils';
import {
  CreateCarrierDto,
  CreateShipmentDto,
  CreateShippingRateDto,
  ShipmentQueryDto,
  ShippingRateQueryDto,
  ShippingReportQueryDto,
  UpdateCarrierDto,
  UpdateShipmentStatusDto,
  UpdateShippingRateDto,
  CarrierQueryDto,
} from './dto';
import {
  toCarrierResponse,
  toShipmentResponse,
  toShippingRateResponse,
} from './shipping.mapper';
import {
  ACTIVE_DELIVERY_STATUSES,
  getTrackingLocation,
  mapCargoStatusToShipmentStatus,
} from './shipping.constants';

@Injectable()
export class ShippingService {
  private readonly logger = new Logger(ShippingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cargoService: CargoService,
    private readonly configService: ConfigService,
  ) {}

  private get businessTimezone(): string {
    return this.configService.get<string>(
      'app.businessTimezone',
      DEFAULT_BUSINESS_TIMEZONE,
    );
  }

  async getCarriers(query: CarrierQueryDto) {
    const where: { isActive?: boolean; code?: CarrierCode } = {};

    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }

    if (query.code) {
      where.code = query.code;
    }

    const carriers = await this.prisma.carrier.findMany({
      where,
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    });

    return carriers.map(toCarrierResponse);
  }

  async createCarrier(dto: CreateCarrierDto) {
    const existingCarrier = await this.prisma.carrier.findUnique({
      where: { code: dto.code },
    });

    if (existingCarrier) {
      throw new ConflictException('Bu kargo koduna sahip firma zaten mevcut');
    }

    const carrier = await this.prisma.carrier.create({
      data: {
        ...dto,
        isActive: dto.isActive ?? true,
      },
    });

    this.logger.log(`Carrier created: ${carrier.name}`);
    return toCarrierResponse(carrier);
  }

  async updateCarrier(id: string, dto: UpdateCarrierDto) {
    await this.ensureCarrierExists(id);

    if (dto.code) {
      const existingCarrier = await this.prisma.carrier.findFirst({
        where: {
          code: dto.code,
          NOT: { id },
        },
      });

      if (existingCarrier) {
        throw new ConflictException('Bu kargo koduna sahip firma zaten mevcut');
      }
    }

    const carrier = await this.prisma.carrier.update({
      where: { id },
      data: dto,
    });

    this.logger.log(`Carrier updated: ${carrier.name}`);
    return toCarrierResponse(carrier);
  }

  async deleteCarrier(id: string) {
    await this.ensureCarrierExists(id);

    const [shipmentCount, rateCount] = await Promise.all([
      this.prisma.shipment.count({ where: { carrierId: id } }),
      this.prisma.shippingRate.count({ where: { carrierId: id } }),
    ]);

    if (shipmentCount > 0 || rateCount > 0) {
      throw new BadRequestException(
        'Bu kargo firmasi kullaniliyor. Once bagli gonderi ve tarifeleri temizleyin.',
      );
    }

    await this.prisma.carrier.delete({
      where: { id },
    });

    return { message: 'Kargo firmasi silindi' };
  }

  async getShipments(query: ShipmentQueryDto) {
    const where: { status?: ShipmentStatus } = {};

    if (query.status) {
      where.status = query.status;
    }

    const shipments = await this.prisma.shipment.findMany({
      where,
      include: {
        order: {
          select: { orderNumber: true },
        },
        carrier: {
          select: { name: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return shipments.map(toShipmentResponse);
  }

  async createShipment(dto: CreateShipmentDto) {
    const [order, carrier] = await Promise.all([
      this.prisma.order.findUnique({
        where: { id: dto.orderId },
        include: {
          items: true,
        },
      }),
      this.prisma.carrier.findUnique({
        where: { id: dto.carrierId },
      }),
    ]);

    if (!order) {
      throw new NotFoundException('Siparis bulunamadi');
    }

    if (!carrier) {
      throw new NotFoundException('Kargo firmasi bulunamadi');
    }

    const providerShipment = await this.cargoService.createShipment({
      orderId: order.id,
      customerName: dto.recipientName,
      customerAddress: dto.recipientAddress,
      customerPhone: dto.recipientPhone,
      items: order.items,
    });

    const initialStatus = dto.status ?? ShipmentStatus.PREPARING;
    const initialDeliveredAt =
      initialStatus === ShipmentStatus.DELIVERED ? new Date() : null;

    const shipment = await this.prisma.shipment.create({
      data: {
        orderId: order.id,
        carrierId: carrier.id,
        trackingNumber: providerShipment.trackingCode,
        status: initialStatus,
        deliveredAt: initialDeliveredAt,
        recipientName: dto.recipientName,
        recipientPhone: dto.recipientPhone,
        recipientAddress: dto.recipientAddress,
        weight: dto.weight,
        desi: dto.desi,
        shippingCost: dto.shippingCost ?? 0,
        estimatedDelivery: dto.estimatedDelivery
          ? new Date(dto.estimatedDelivery)
          : undefined,
      },
      include: {
        order: {
          select: { orderNumber: true },
        },
        carrier: {
          select: { name: true },
        },
      },
    });

    if (initialStatus === ShipmentStatus.DELIVERED && initialDeliveredAt) {
      await stampOrderDeliveredAtIfNull(
        this.prisma,
        order.id,
        initialDeliveredAt,
      );
    }

    this.logger.log(
      `Shipment created: ${shipment.trackingNumber} for order ${order.orderNumber}`,
    );

    return toShipmentResponse(shipment);
  }

  async updateShipmentStatus(id: string, dto: UpdateShipmentStatusDto) {
    const existingShipment = await this.ensureShipmentExists(id);
    const deliveredAt =
      dto.status === ShipmentStatus.DELIVERED
        ? (existingShipment.deliveredAt ?? new Date())
        : null;

    const shipment = await this.prisma.shipment.update({
      where: { id },
      data: {
        status: dto.status,
        deliveredAt,
      },
      include: {
        order: {
          select: { orderNumber: true },
        },
        carrier: {
          select: { name: true },
        },
      },
    });

    if (dto.status === ShipmentStatus.DELIVERED && deliveredAt) {
      await stampOrderDeliveredAtIfNull(
        this.prisma,
        shipment.orderId,
        deliveredAt,
      );
    }

    return toShipmentResponse(shipment);
  }

  async trackShipment(id: string) {
    const shipment = await this.prisma.shipment.findUnique({
      where: { id },
    });

    if (!shipment) {
      throw new NotFoundException('Gonderi bulunamadi');
    }

    const providerStatus = await this.cargoService.checkStatus(
      shipment.trackingNumber,
    );
    const mappedStatus = mapCargoStatusToShipmentStatus(providerStatus.status);

    if (shipment.status !== mappedStatus) {
      const deliveredAt =
        mappedStatus === ShipmentStatus.DELIVERED
          ? (shipment.deliveredAt ?? providerStatus.updatedAt ?? new Date())
          : shipment.deliveredAt;

      await this.prisma.shipment.update({
        where: { id: shipment.id },
        data: {
          status: mappedStatus,
          deliveredAt,
        },
      });

      if (mappedStatus === ShipmentStatus.DELIVERED && deliveredAt) {
        await stampOrderDeliveredAtIfNull(
          this.prisma,
          shipment.orderId,
          deliveredAt,
        );
      }
    }

    return {
      events: [
        {
          date: shipment.createdAt.toISOString(),
          status: 'Gonderi olusturuldu',
          location: 'Peyker Moda',
        },
        {
          date: providerStatus.updatedAt.toISOString(),
          status: providerStatus.description,
          location: getTrackingLocation(providerStatus.status),
        },
      ],
    };
  }

  async getRates(query: ShippingRateQueryDto) {
    const where: { carrierId?: string; isActive?: boolean } = {};

    if (query.carrierId) {
      where.carrierId = query.carrierId;
    }

    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }

    const rates = await this.prisma.shippingRate.findMany({
      where,
      include: {
        carrier: {
          select: { name: true },
        },
      },
      orderBy: [{ carrier: { name: 'asc' } }, { minWeight: 'asc' }],
    });

    return rates.map(toShippingRateResponse);
  }

  async createRate(dto: CreateShippingRateDto) {
    this.validateRateRange(dto.minWeight, dto.maxWeight);

    return this.runSerializableRateTransaction(async (tx) => {
      await this.ensureCarrierExists(dto.carrierId, tx);

      const overlappingRate = await tx.shippingRate.findFirst({
        where: {
          carrierId: dto.carrierId,
          zone: dto.zone,
          OR: [
            {
              minWeight: { lte: dto.minWeight },
              maxWeight: { gte: dto.minWeight },
            },
            {
              minWeight: { lte: dto.maxWeight },
              maxWeight: { gte: dto.maxWeight },
            },
            {
              minWeight: { gte: dto.minWeight },
              maxWeight: { lte: dto.maxWeight },
            },
          ],
        },
      });

      if (overlappingRate) {
        throw new ConflictException(
          'Bu firma ve bolge icin agirlik araligi cakisan bir tarife zaten mevcut',
        );
      }

      const rate = await tx.shippingRate.create({
        data: {
          ...dto,
          isActive: dto.isActive ?? true,
        },
        include: {
          carrier: {
            select: { name: true },
          },
        },
      });

      return toShippingRateResponse(rate);
    });
  }

  async updateRate(id: string, dto: UpdateShippingRateDto) {
    return this.runSerializableRateTransaction(async (tx) => {
      const existingRate = await this.ensureRateExists(id, tx);

      const carrierId = dto.carrierId ?? existingRate.carrierId;
      if (dto.carrierId && dto.carrierId !== existingRate.carrierId) {
        await this.ensureCarrierExists(dto.carrierId, tx);
      }

      const zone = dto.zone ?? existingRate.zone;
      const minWeight = dto.minWeight ?? Number(existingRate.minWeight);
      const maxWeight = dto.maxWeight ?? Number(existingRate.maxWeight);

      this.validateRateRange(minWeight, maxWeight);

      const overlappingRate = await tx.shippingRate.findFirst({
        where: {
          carrierId,
          zone,
          NOT: { id },
          OR: [
            {
              minWeight: { lte: minWeight },
              maxWeight: { gte: minWeight },
            },
            {
              minWeight: { lte: maxWeight },
              maxWeight: { gte: maxWeight },
            },
            {
              minWeight: { gte: minWeight },
              maxWeight: { lte: maxWeight },
            },
          ],
        },
      });

      if (overlappingRate) {
        throw new ConflictException(
          'Bu firma ve bolge icin agirlik araligi cakisan bir tarife zaten mevcut',
        );
      }

      const rate = await tx.shippingRate.update({
        where: { id },
        data: dto,
        include: {
          carrier: {
            select: { name: true },
          },
        },
      });

      return toShippingRateResponse(rate);
    });
  }

  async deleteRate(id: string) {
    await this.ensureRateExists(id);

    await this.prisma.shippingRate.delete({
      where: { id },
    });

    return { message: 'Kargo tarifesi silindi' };
  }

  async getDeliveryReport(query: ShippingReportQueryDto) {
    const dateRange = toBusinessDayRange(
      query.startDate,
      query.endDate,
      this.businessTimezone,
    );

    if (
      !dateRange.gte ||
      !dateRange.lte ||
      Number.isNaN(dateRange.gte.getTime()) ||
      Number.isNaN(dateRange.lte.getTime())
    ) {
      throw new BadRequestException('Gecersiz tarih araligi');
    }

    const shipments = await this.prisma.shipment.findMany({
      where: {
        createdAt: dateRange,
      },
      select: {
        status: true,
        createdAt: true,
        deliveredAt: true,
      },
    });

    const delivered = shipments.filter(
      (shipment) => shipment.status === ShipmentStatus.DELIVERED,
    );
    const returned = shipments.filter(
      (shipment) => shipment.status === ShipmentStatus.RETURNED,
    );
    const inTransit = shipments.filter((shipment) =>
      ACTIVE_DELIVERY_STATUSES.includes(shipment.status),
    );

    const deliveredWithDuration = delivered.filter(
      (shipment) => shipment.deliveredAt !== null,
    );
    const avgDeliveryDays =
      deliveredWithDuration.length > 0
        ? deliveredWithDuration.reduce((total, shipment) => {
            const deliveredAt = shipment.deliveredAt as Date;
            const diffMs = deliveredAt.getTime() - shipment.createdAt.getTime();
            return total + diffMs / (1000 * 60 * 60 * 24);
          }, 0) / deliveredWithDuration.length
        : 0;

    return {
      delivered: delivered.length,
      returned: returned.length,
      inTransit: inTransit.length,
      avgDeliveryDays: Number(avgDeliveryDays.toFixed(2)),
    };
  }

  private async ensureCarrierExists(
    id: string,
    client: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    const carrier = await client.carrier.findUnique({
      where: { id },
    });

    if (!carrier) {
      throw new NotFoundException('Kargo firmasi bulunamadi');
    }

    return carrier;
  }

  private async ensureShipmentExists(id: string) {
    const shipment = await this.prisma.shipment.findUnique({
      where: { id },
    });

    if (!shipment) {
      throw new NotFoundException('Gonderi bulunamadi');
    }

    return shipment;
  }

  private async ensureRateExists(
    id: string,
    client: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    const rate = await client.shippingRate.findUnique({
      where: { id },
    });

    if (!rate) {
      throw new NotFoundException('Kargo tarifesi bulunamadi');
    }

    return rate;
  }

  private isSerializationFailure(error: unknown): boolean {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      return error.code === 'P2034';
    }
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: unknown }).code === 'P2034'
    );
  }

  private async runSerializableRateTransaction<T>(
    operation: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    const maxAttempts = 2;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        return await this.prisma.$transaction(operation, {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        });
      } catch (error) {
        if (this.isSerializationFailure(error)) {
          if (attempt < maxAttempts) {
            this.logger.warn(
              'Serializable transaction conflict (P2034) on shipping rate write; retrying once',
            );
            continue;
          }
          throw new ConflictException(
            'Bu firma ve bolge icin agirlik araligi cakisan bir tarife zaten mevcut',
          );
        }
        throw error;
      }
    }

    throw new ConflictException(
      'Bu firma ve bolge icin agirlik araligi cakisan bir tarife zaten mevcut',
    );
  }

  private validateRateRange(minWeight: number, maxWeight: number) {
    if (maxWeight < minWeight) {
      throw new BadRequestException(
        'Maksimum agirlik minimum agirliktan kucuk olamaz',
      );
    }
  }
}
