import { BadRequestException, ConflictException } from '@nestjs/common';
import { DiscountType } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PrismaService } from '../../prisma/prisma.service';
import { CampaignsService } from './campaigns.service';
import { CreateCampaignDto, UpdateCampaignDto } from './dto';

describe('CampaignsService', () => {
  let service: CampaignsService;
  let prisma: {
    campaign: {
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    coupon: {
      findUnique: jest.Mock;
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
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      coupon: {
        findUnique: jest.fn(),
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
  });
});
