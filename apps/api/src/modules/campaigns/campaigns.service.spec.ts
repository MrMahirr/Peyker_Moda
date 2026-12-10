import {
  BadRequestException,
  ConflictException,
  ValidationPipe,
} from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { ConfigService } from '@nestjs/config';
import { DiscountType, OrderStatus } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PrismaService } from '../../prisma/prisma.service';
import { OptionalCustomerJwtAuthGuard } from '../../common/guards';
import { CampaignsController } from './campaigns.controller';
import { CampaignsService } from './campaigns.service';
import {
  CreateCampaignDto,
  CreateCouponDto,
  UpdateCampaignDto,
  UpdateCouponDto,
  ValidateCouponDto,
} from './dto';

describe('CampaignsService', () => {
  let service: CampaignsService;
  let prisma: {
    campaign: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    coupon: {
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    order: {
      count: jest.Mock;
    };
  };

  const storedCampaign = {
    id: 'camp-1',
    name: 'Yaz İndirimi',
    description: null,
    code: 'YAZ20',
    discountType: DiscountType.PERCENTAGE,
    discountValue: 20,
    minPurchase: null,
    maxDiscount: null,
    categoryIds: [],
    productIds: [],
    startDate: new Date('2026-06-01T00:00:00.000Z'),
    endDate: new Date('2026-06-30T00:00:00.000Z'),
    isActive: true,
    createdAt: new Date('2026-05-01T00:00:00.000Z'),
    updatedAt: new Date('2026-05-01T00:00:00.000Z'),
  };

  beforeEach(() => {
    prisma = {
      campaign: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      coupon: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      order: {
        count: jest.fn().mockResolvedValue(0),
      },
    };

    service = new CampaignsService(prisma as unknown as PrismaService);
  });

  describe('DTO validation', () => {
    it('rejects CreateCampaignDto when endDate is before startDate', async () => {
      const dto = plainToInstance(CreateCampaignDto, {
        name: 'Yaz İndirimi',
        discountType: DiscountType.PERCENTAGE,
        discountValue: 20,
        startDate: '2026-06-15',
        endDate: '2026-06-10',
      });

      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].property).toBe('endDate');
      expect(errors[0].constraints?.isEndDateAfterOrEqualStartDate).toBe(
        'Bitiş tarihi başlangıç tarihinden önce olamaz',
      );
    });

    it('accepts CreateCampaignDto when endDate equals startDate', async () => {
      const dto = plainToInstance(CreateCampaignDto, {
        name: 'Günlük Fırsat',
        discountType: DiscountType.PERCENTAGE,
        discountValue: 10,
        startDate: '2026-06-15',
        endDate: '2026-06-15',
      });

      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });

    it('rejects UpdateCampaignDto when both dates are sent and endDate < startDate', async () => {
      const dto = plainToInstance(UpdateCampaignDto, {
        startDate: '2026-07-10',
        endDate: '2026-07-01',
      });

      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].property).toBe('endDate');
    });
  });

  describe('createCampaign', () => {
    it('rejects when endDate is before startDate', async () => {
      await expect(
        service.createCampaign({
          name: 'Hatalı Kampanya',
          discountType: DiscountType.PERCENTAGE,
          discountValue: 15,
          startDate: '2026-06-20T00:00:00.000Z',
          endDate: '2026-06-10T00:00:00.000Z',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.campaign.create).not.toHaveBeenCalled();
    });

    it('creates campaign when endDate equals startDate', async () => {
      prisma.campaign.create.mockResolvedValue({
        ...storedCampaign,
        startDate: new Date('2026-06-15T00:00:00.000Z'),
        endDate: new Date('2026-06-15T00:00:00.000Z'),
      });

      const result = await service.createCampaign({
        name: 'Günlük Fırsat',
        discountType: DiscountType.PERCENTAGE,
        discountValue: 15,
        startDate: '2026-06-15T00:00:00.000Z',
        endDate: '2026-06-15T00:00:00.000Z',
      });

      expect(prisma.campaign.create).toHaveBeenCalledTimes(1);
      expect(result.id).toBe('camp-1');
    });
  });

  describe('updateCampaign', () => {
    it('rejects partial update when only endDate is sent before stored startDate', async () => {
      prisma.campaign.findUnique.mockResolvedValue(storedCampaign);

      await expect(
        service.updateCampaign('camp-1', {
          endDate: '2026-05-15T00:00:00.000Z',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.campaign.update).not.toHaveBeenCalled();
    });

    it('rejects partial update when only startDate is sent after stored endDate', async () => {
      prisma.campaign.findUnique.mockResolvedValue(storedCampaign);

      await expect(
        service.updateCampaign('camp-1', {
          startDate: '2026-07-05T00:00:00.000Z',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.campaign.update).not.toHaveBeenCalled();
    });

    it('accepts partial update when only endDate is sent and >= stored startDate', async () => {
      prisma.campaign.findUnique.mockResolvedValue(storedCampaign);
      prisma.campaign.update.mockResolvedValue({
        ...storedCampaign,
        endDate: new Date('2026-06-15T00:00:00.000Z'),
      });

      const result = await service.updateCampaign('camp-1', {
        endDate: '2026-06-15T00:00:00.000Z',
      });

      expect(prisma.campaign.update).toHaveBeenCalledWith({
        where: { id: 'camp-1' },
        data: {
          endDate: new Date('2026-06-15T00:00:00.000Z'),
        },
      });
      expect(result.endDate).toEqual(new Date('2026-06-15T00:00:00.000Z'));
    });

    it('rejects duplicate code on update', async () => {
      prisma.campaign.findUnique
        .mockResolvedValueOnce(storedCampaign)
        .mockResolvedValueOnce({
          ...storedCampaign,
          id: 'camp-2',
          code: 'KIS10',
        });

      await expect(
        service.updateCampaign('camp-1', { code: 'kis10' }),
      ).rejects.toThrow(ConflictException);

      expect(prisma.campaign.update).not.toHaveBeenCalled();
    });

    it('clears code when empty string is sent on update', async () => {
      prisma.campaign.findUnique.mockResolvedValue(storedCampaign);
      prisma.campaign.update.mockResolvedValue({
        ...storedCampaign,
        code: null,
      });

      await service.updateCampaign('camp-1', { code: '' });

      expect(prisma.campaign.update).toHaveBeenCalledWith({
        where: { id: 'camp-1' },
        data: { code: null },
      });
    });

    it('allows a campaign to keep its own code on update', async () => {
      prisma.campaign.findUnique.mockResolvedValue(storedCampaign);
      prisma.campaign.update.mockResolvedValue({
        ...storedCampaign,
        name: 'Yaz İndirimi Güncel',
      });

      const result = await service.updateCampaign('camp-1', {
        name: 'Yaz İndirimi Güncel',
        code: 'yaz20',
      });

      expect(prisma.campaign.findUnique).toHaveBeenCalledTimes(1);
      expect(prisma.coupon.findUnique).not.toHaveBeenCalled();
      expect(prisma.campaign.update).toHaveBeenCalledWith({
        where: { id: 'camp-1' },
        data: {
          name: 'Yaz İndirimi Güncel',
          code: 'YAZ20',
        },
      });
      expect(result.name).toBe('Yaz İndirimi Güncel');
    });

    it('stores plain YYYY-MM-DD dates using business-day boundaries', async () => {
      prisma.campaign.create.mockImplementation(({ data }) =>
        Promise.resolve({ ...storedCampaign, ...data }),
      );

      await service.createCampaign({
        name: 'Günlük Kampanya',
        discountType: DiscountType.PERCENTAGE,
        discountValue: 10,
        startDate: '2026-06-15',
        endDate: '2026-06-15',
      });

      expect(prisma.campaign.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            startDate: new Date('2026-06-14T21:00:00.000Z'),
            endDate: new Date('2026-06-15T20:59:59.999Z'),
          }),
        }),
      );
    });
  });

  describe('createCoupon & updateCoupon', () => {
    const storedCoupon = {
      id: 'coupon-1',
      code: 'SUMMER20',
      description: 'Yaz indirimi',
      discountType: DiscountType.PERCENTAGE,
      discountValue: 20,
      minPurchase: null,
      maxDiscount: null,
      usageLimit: 100,
      usageLimitPerCustomer: 1,
      usageCount: 0,
      startDate: new Date('2026-06-14T21:00:00.000Z'),
      endDate: new Date('2026-06-30T20:59:59.999Z'),
      isActive: true,
      createdAt: new Date('2026-05-01T00:00:00.000Z'),
      updatedAt: new Date('2026-05-01T00:00:00.000Z'),
    };

    it('normalizes plain YYYY-MM-DD coupon dates using business-day boundaries on create', async () => {
      prisma.coupon.findUnique.mockResolvedValue(null);
      prisma.coupon.create.mockImplementation(({ data }) =>
        Promise.resolve({ ...storedCoupon, ...data }),
      );

      await service.createCoupon({
        code: 'summer20',
        discountType: DiscountType.PERCENTAGE,
        discountValue: 20,
        startDate: '2026-06-15',
        endDate: '2026-06-15',
      });

      expect(prisma.coupon.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            code: 'SUMMER20',
            startDate: new Date('2026-06-14T21:00:00.000Z'),
            endDate: new Date('2026-06-15T20:59:59.999Z'),
          }),
        }),
      );
    });

    it('uses configured app.businessTimezone when normalizing coupon dates', async () => {
      const configService = {
        get: jest.fn().mockReturnValue('UTC'),
      } as unknown as ConfigService;
      const utcService = new CampaignsService(
        prisma as unknown as PrismaService,
        configService,
      );
      prisma.coupon.findUnique.mockResolvedValue(null);
      prisma.coupon.create.mockImplementation(({ data }) =>
        Promise.resolve({ ...storedCoupon, ...data }),
      );

      await utcService.createCoupon({
        code: 'utc10',
        discountType: DiscountType.PERCENTAGE,
        discountValue: 10,
        startDate: '2026-06-15',
        endDate: '2026-06-15',
      });

      expect(prisma.coupon.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            startDate: new Date('2026-06-15T00:00:00.000Z'),
            endDate: new Date('2026-06-15T23:59:59.999Z'),
          }),
        }),
      );
    });

    it('rejects createCoupon when endDate is before startDate', async () => {
      await expect(
        service.createCoupon({
          code: 'BADDATE',
          discountType: DiscountType.PERCENTAGE,
          discountValue: 10,
          startDate: '2026-06-20',
          endDate: '2026-06-10',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.coupon.create).not.toHaveBeenCalled();
    });

    it('normalizes plain YYYY-MM-DD endDate using endOfBusinessDay on update', async () => {
      prisma.coupon.findUnique.mockResolvedValue(storedCoupon);
      prisma.coupon.update.mockImplementation(({ data }) =>
        Promise.resolve({ ...storedCoupon, ...data }),
      );

      await service.updateCoupon('coupon-1', {
        endDate: '2026-07-15',
      });

      expect(prisma.coupon.update).toHaveBeenCalledWith({
        where: { id: 'coupon-1' },
        data: {
          endDate: new Date('2026-07-15T20:59:59.999Z'),
        },
      });
    });

    it('rejects updateCoupon when normalized endDate is before stored startDate', async () => {
      prisma.coupon.findUnique.mockResolvedValue(storedCoupon);

      await expect(
        service.updateCoupon('coupon-1', {
          endDate: '2026-06-10',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.coupon.update).not.toHaveBeenCalled();
    });
  });

  describe('Batch 2 - H4 coupons & M3 campaigns hardening', () => {
    it('rejects a second use for the same normalized email with a different phone', async () => {
      const now = new Date();
      const coupon = {
        code: 'SAMEEMAIL',
        isActive: true,
        startDate: new Date(now.getTime() - 60_000),
        endDate: new Date(now.getTime() + 60_000),
        usageLimit: 10,
        usageCount: 1,
        usageLimitPerCustomer: 1,
      };
      const tx = {
        $queryRaw: jest.fn(),
        coupon: {
          findUnique: jest.fn().mockResolvedValue(coupon),
          updateMany: jest.fn(),
        },
        campaign: { findUnique: jest.fn() },
        customer: {
          findUnique: jest.fn().mockResolvedValue({
            email: 'buyer@example.com',
            phone: '05550000000',
          }),
          findMany: jest.fn().mockResolvedValue([{ id: 'prior-guest' }]),
        },
        order: { count: jest.fn().mockResolvedValue(1) },
      };

      await expect(
        service.useCoupon(
          'sameemail',
          tx as unknown as PrismaService,
          'current-guest',
        ),
      ).rejects.toThrow(
        new BadRequestException('Bu kuponu daha fazla kullanamazsınız'),
      );
      expect(tx.customer.findMany).toHaveBeenCalledWith({
        where: {
          OR: expect.arrayContaining([
            { email: { equals: 'buyer@example.com', mode: 'insensitive' } },
            {
              phone: {
                in: expect.arrayContaining(['05550000000']),
              },
            },
          ]),
        },
        select: { id: true },
      });
      expect(tx.coupon.updateMany).not.toHaveBeenCalled();
    });

    it('rejects PERCENTAGE discountValue > 100 in Campaign & Coupon DTOs while allowing FIXED_AMOUNT > 100', async () => {
      const badCampaign = plainToInstance(CreateCampaignDto, {
        name: 'Aşırı İndirim',
        discountType: DiscountType.PERCENTAGE,
        discountValue: 120,
        startDate: '2026-06-01',
        endDate: '2026-06-30',
      });
      const badCampaignErrors = await validate(badCampaign);
      expect(
        badCampaignErrors.some((e) => e.property === 'discountValue'),
      ).toBe(true);

      const badCoupon = plainToInstance(CreateCouponDto, {
        code: 'OVER100',
        discountType: DiscountType.PERCENTAGE,
        discountValue: 101,
        startDate: '2026-06-01',
        endDate: '2026-06-30',
      });
      const badCouponErrors = await validate(badCoupon);
      expect(badCouponErrors.some((e) => e.property === 'discountValue')).toBe(
        true,
      );

      const goodFixedCoupon = plainToInstance(CreateCouponDto, {
        code: 'FIXED250',
        discountType: DiscountType.FIXED_AMOUNT,
        discountValue: 250,
        startDate: '2026-06-01',
        endDate: '2026-06-30',
      });
      expect(await validate(goodFixedCoupon)).toHaveLength(0);

      const badUpdateCoupon = plainToInstance(UpdateCouponDto, {
        discountType: DiscountType.PERCENTAGE,
        discountValue: 150,
      });
      expect(
        (await validate(badUpdateCoupon)).some(
          (e) => e.property === 'discountValue',
        ),
      ).toBe(true);
    });

    it('excludes coded campaigns (code != null) from getActiveCampaigns', async () => {
      await service.getActiveCampaigns();

      expect(prisma.campaign.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            isActive: true,
            code: null,
          }),
        }),
      );
    });

    it('enforces per-customer limit counting only non-CANCELLED orders and clamps discount to subtotal', async () => {
      const now = new Date();
      prisma.coupon.findUnique.mockResolvedValue({
        id: 'cp-1',
        code: 'BIG500',
        isActive: true,
        startDate: new Date(now.getTime() - 60_000),
        endDate: new Date(now.getTime() + 60_000),
        usageLimit: 10,
        usageCount: 1,
        usageLimitPerCustomer: 1,
        discountType: DiscountType.FIXED_AMOUNT,
        discountValue: 500,
        minPurchase: null,
        maxDiscount: null,
      });
      prisma.order.count.mockResolvedValueOnce(0);

      const validRes = await service.validateCoupon({
        code: 'big500',
        cartTotal: 150,
        customerId: 'cust-1',
      });

      expect(prisma.order.count).toHaveBeenCalledWith({
        where: {
          customerId: 'cust-1',
          couponCode: 'BIG500',
          status: { not: OrderStatus.CANCELLED },
        },
      });
      // Clamped to 150 so total is never negative
      expect(validRes.discount).toBe(150);
      expect(validRes.finalTotal).toBe(0);

      prisma.order.count.mockResolvedValueOnce(1);
      await expect(
        service.validateCoupon({
          code: 'BIG500',
          cartTotal: 150,
          customerId: 'cust-1',
        }),
      ).rejects.toThrow(/daha fazla kullanamazsınız/i);
    });

    it('respects productIds/categoryIds scope on coded campaigns and clamps discount to eligible subtotal', async () => {
      const now = new Date();
      prisma.coupon.findUnique.mockResolvedValue(null);
      prisma.campaign.findUnique.mockResolvedValue({
        id: 'camp-coded',
        code: 'ELBISE50',
        isActive: true,
        startDate: new Date(now.getTime() - 60_000),
        endDate: new Date(now.getTime() + 60_000),
        discountType: DiscountType.FIXED_AMOUNT,
        discountValue: 200,
        minPurchase: null,
        maxDiscount: null,
        productIds: ['prod-elbise'],
        categoryIds: [],
      });

      const res = await service.validateCoupon({
        code: 'ELBISE50',
        cartTotal: 500,
        items: [
          { productId: 'prod-elbise', categoryId: 'cat-1', total: 120 },
          { productId: 'prod-canta', categoryId: 'cat-2', total: 380 },
        ],
      });

      // Discount clamped to eligible subtotal (120), NOT 200
      expect(res.discount).toBe(120);
      expect(res.finalTotal).toBe(380);

      await expect(
        service.validateCoupon({
          code: 'ELBISE50',
          cartTotal: 380,
          items: [{ productId: 'prod-canta', categoryId: 'cat-2', total: 380 }],
        }),
      ).rejects.toThrow(/sepetinizdeki ürünler için geçerli değil/i);
    });

    it('atomically increments coupon usageCount with updateMany and throws 400 when limit reached', async () => {
      const now = new Date();
      prisma.coupon.findUnique.mockResolvedValue({
        id: 'cp-limit',
        code: 'LIMIT1',
        isActive: true,
        startDate: new Date(now.getTime() - 60_000),
        endDate: new Date(now.getTime() + 60_000),
        usageLimit: 5,
        usageCount: 4,
        usageLimitPerCustomer: 1,
      });
      prisma.order.count.mockResolvedValue(0);
      prisma.coupon.updateMany.mockResolvedValueOnce({ count: 0 });

      await expect(
        service.useCoupon(
          'limit1',
          prisma as unknown as PrismaService,
          'cust-1',
        ),
      ).rejects.toThrow(new BadRequestException('Kupon kullanım limiti doldu'));

      expect(prisma.coupon.updateMany).toHaveBeenCalledWith({
        where: expect.objectContaining({
          code: 'LIMIT1',
          isActive: true,
          OR: [{ usageLimit: null }, { usageCount: { lt: 5 } }],
        }),
        data: { usageCount: { increment: 1 } },
      });
    });

    it('acquires FOR UPDATE row lock on coupons BEFORE counting customer uses and incrementing usageCount', async () => {
      const now = new Date();
      const callOrder: string[] = [];
      const txMock = {
        $queryRaw: jest.fn(
          (strings: TemplateStringsArray, ...values: unknown[]) => {
            callOrder.push(`lock:${strings.join('$')}:${values.join(',')}`);
            return Promise.resolve([{ id: 'cp-lock' }]);
          },
        ),
        coupon: {
          findUnique: jest.fn(() => {
            callOrder.push('coupon.findUnique');
            return Promise.resolve({
              id: 'cp-lock',
              code: 'RACE1',
              isActive: true,
              startDate: new Date(now.getTime() - 60_000),
              endDate: new Date(now.getTime() + 60_000),
              usageLimit: 10,
              usageCount: 0,
              usageLimitPerCustomer: 1,
            });
          }),
          updateMany: jest.fn(() => {
            callOrder.push('coupon.updateMany');
            return Promise.resolve({ count: 1 });
          }),
        },
        campaign: {
          findUnique: jest.fn(),
        },
        order: {
          count: jest.fn(() => {
            callOrder.push('order.count');
            return Promise.resolve(0);
          }),
        },
      };

      await service.useCoupon(
        'race1',
        txMock as unknown as PrismaService,
        'cust-race',
      );

      expect(callOrder).toEqual([
        'lock:SELECT id FROM coupons WHERE code = $ FOR UPDATE:RACE1',
        'coupon.findUnique',
        'order.count',
        'coupon.updateMany',
      ]);
    });

    it('acquires FOR UPDATE row lock on campaigns BEFORE reading coded campaign in useCoupon', async () => {
      const now = new Date();
      const callOrder: string[] = [];
      const txMock = {
        $queryRaw: jest.fn(
          (strings: TemplateStringsArray, ...values: unknown[]) => {
            callOrder.push(`lock:${strings.join('$')}:${values.join(',')}`);
            return Promise.resolve([]);
          },
        ),
        coupon: {
          findUnique: jest.fn(() => {
            callOrder.push('coupon.findUnique');
            return Promise.resolve(null);
          }),
          updateMany: jest.fn(),
        },
        campaign: {
          findUnique: jest.fn(() => {
            callOrder.push('campaign.findUnique');
            return Promise.resolve({
              id: 'camp-lock',
              code: 'CAMP1',
              isActive: true,
              startDate: new Date(now.getTime() - 60_000),
              endDate: new Date(now.getTime() + 60_000),
            });
          }),
        },
        order: {
          count: jest.fn(),
        },
      };

      await service.useCoupon(
        'camp1',
        txMock as unknown as PrismaService,
        'cust-1',
      );

      expect(callOrder).toEqual([
        'lock:SELECT id FROM coupons WHERE code = $ FOR UPDATE:CAMP1',
        'coupon.findUnique',
        'lock:SELECT id FROM campaigns WHERE code = $ FOR UPDATE:CAMP1',
        'campaign.findUnique',
      ]);
    });

    it('counts prior coupon usage across ALL customer rows sharing normalized email or phone (guest + registered) in validateCoupon and useCoupon', async () => {
      const now = new Date();
      const couponRow = {
        id: 'cp-guest-shared',
        code: 'ONCE100',
        isActive: true,
        startDate: new Date(now.getTime() - 60_000),
        endDate: new Date(now.getTime() + 60_000),
        usageLimit: 100,
        usageCount: 1,
        usageLimitPerCustomer: 1,
        discountType: DiscountType.FIXED_AMOUNT,
        discountValue: 100,
        minPurchase: null,
        maxDiscount: null,
      };

      const callOrder: string[] = [];
      const txMock = {
        $queryRaw: jest.fn(() => {
          callOrder.push('lock');
          return Promise.resolve([{ id: 'cp-guest-shared' }]);
        }),
        coupon: {
          findUnique: jest.fn(() => {
            callOrder.push('coupon.findUnique');
            return Promise.resolve(couponRow);
          }),
          updateMany: jest.fn(() => {
            callOrder.push('coupon.updateMany');
            return Promise.resolve({ count: 1 });
          }),
        },
        campaign: {
          findUnique: jest.fn(),
        },
        customer: {
          findUnique: jest.fn(({ where }: { where: { id: string } }) => {
            callOrder.push('customer.findUnique');
            if (where.id === 'guest-row-1') {
              return Promise.resolve({
                email: '  Ayse.Yilmaz@Example.COM ',
                phone: '05321234567',
              });
            }
            return Promise.resolve({
              email: 'ayse.yilmaz@example.com',
              phone: '+905321234567',
            });
          }),
          findMany: jest.fn(() => {
            callOrder.push('customer.findMany');
            return Promise.resolve([
              { id: 'reg-row-1' },
              { id: 'guest-row-1' },
            ]);
          }),
        },
        order: {
          count: jest.fn(() => {
            callOrder.push('order.count');
            return Promise.resolve(1);
          }),
        },
      };

      // 1) In-transaction useCoupon: guest ordering customer blocked because registered row already used coupon
      await expect(
        service.useCoupon(
          'once100',
          txMock as unknown as PrismaService,
          'guest-row-1',
        ),
      ).rejects.toThrow(
        new BadRequestException('Bu kuponu daha fazla kullanamazsınız'),
      );

      // FOR UPDATE lock acquired BEFORE reading coupon, resolving sibling customers, and counting orders
      expect(callOrder).toEqual([
        'lock',
        'coupon.findUnique',
        'customer.findUnique',
        'customer.findMany',
        'order.count',
      ]);
      expect(txMock.coupon.updateMany).not.toHaveBeenCalled();

      expect(txMock.customer.findMany).toHaveBeenCalledWith({
        where: {
          OR: expect.arrayContaining([
            {
              email: {
                equals: 'ayse.yilmaz@example.com',
                mode: 'insensitive',
              },
            },
            {
              phone: {
                in: expect.arrayContaining(['+905321234567', '05321234567']),
              },
            },
          ]),
        },
        select: { id: true },
      });

      expect(txMock.order.count).toHaveBeenCalledWith({
        where: {
          customerId: { in: ['guest-row-1', 'reg-row-1'] },
          couponCode: 'ONCE100',
          status: { not: OrderStatus.CANCELLED },
        },
      });

      // 2) Pre-checkout validateCoupon for a brand-new guest (no customerId yet, only email/phone)
      txMock.customer.findMany.mockClear();
      txMock.order.count.mockClear();
      txMock.customer.findMany.mockResolvedValueOnce([{ id: 'reg-row-1' }]);
      txMock.order.count.mockResolvedValueOnce(1);

      await expect(
        service.validateCoupon(
          {
            code: 'ONCE100',
            cartTotal: 500,
            customerEmail: 'AYSE.YILMAZ@EXAMPLE.COM',
            customerPhone: '0532 123 45 67',
          },
          txMock as unknown as PrismaService,
        ),
      ).rejects.toThrow(
        new BadRequestException('Bu kuponu daha fazla kullanamazsınız'),
      );

      expect(txMock.order.count).toHaveBeenCalledWith({
        where: {
          customerId: 'reg-row-1',
          couponCode: 'ONCE100',
          status: { not: OrderStatus.CANCELLED },
        },
      });
    });
  });

  describe('A6 - POST /coupons/validate hardening', () => {
    it('rejects customerId in ValidateCouponDto via ValidationPipe', async () => {
      const pipe = new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      });

      await expect(
        pipe.transform(
          {
            code: 'SUMMER20',
            cartTotal: 500,
            customerId: '11111111-1111-4111-8111-111111111111',
          },
          { type: 'body', metatype: ValidateCouponDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('uses OptionalCustomerJwtAuthGuard, 10/min throttle, and ignores body customerId in favor of req.user.id', async () => {
      const handler = CampaignsController.prototype.validateCoupon;
      const guards =
        (Reflect.getMetadata(GUARDS_METADATA, handler) as unknown[]) ?? [];
      expect(guards).toContain(OptionalCustomerJwtAuthGuard);
      expect(Reflect.getMetadata('THROTTLER:LIMITdefault', handler)).toBe(10);
      expect(Reflect.getMetadata('THROTTLER:TTLdefault', handler)).toBe(60000);

      const mockValidate = jest.fn().mockResolvedValue({ valid: true });
      const controller = new CampaignsController({
        validateCoupon: mockValidate,
      } as unknown as CampaignsService);

      // Anonymous request with forged customerId in body must NOT pass customerId
      await controller.validateCoupon({}, {
        code: 'SUMMER20',
        cartTotal: 300,
        customerId: 'forged-victim-id',
      } as unknown as ValidateCouponDto);
      expect(mockValidate).toHaveBeenLastCalledWith({
        code: 'SUMMER20',
        cartTotal: 300,
        items: undefined,
      });

      // Authenticated customer uses req.user.id only
      await controller.validateCoupon({ user: { id: 'real-customer-id' } }, {
        code: 'SUMMER20',
        cartTotal: 300,
        customerId: 'forged-victim-id',
      } as unknown as ValidateCouponDto);
      expect(mockValidate).toHaveBeenLastCalledWith({
        code: 'SUMMER20',
        cartTotal: 300,
        items: undefined,
        customerId: 'real-customer-id',
      });
    });
  });
});
