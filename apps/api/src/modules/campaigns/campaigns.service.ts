import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateCampaignDto,
  UpdateCampaignDto,
  CreateCouponDto,
  UpdateCouponDto,
  ValidateCouponDto,
} from './dto';
import {
  DEFAULT_BUSINESS_TIMEZONE,
  endOfBusinessDay,
  startOfBusinessDay,
} from '../../common/utils';
import { DiscountType, Prisma } from '@prisma/client';

@Injectable()
export class CampaignsService {
  private readonly logger = new Logger(CampaignsService.name);

  constructor(
    private prisma: PrismaService,
    private configService?: ConfigService,
  ) {}

  private get businessTimezone(): string {
    return (
      this.configService?.get<string>(
        'app.businessTimezone',
        DEFAULT_BUSINESS_TIMEZONE,
      ) ?? DEFAULT_BUSINESS_TIMEZONE
    );
  }

  // ========== CAMPAIGNS ==========

  /**
   * Kampanya listesi
   */
  async findAllCampaigns(includeInactive = false) {
    const where = includeInactive ? {} : { isActive: true };

    return this.prisma.campaign.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Aktif kampanyalar
   */
  async getActiveCampaigns() {
    const now = new Date();

    return this.prisma.campaign.findMany({
      where: {
        isActive: true,
        startDate: { lte: now },
        endDate: { gte: now },
      },
      orderBy: { discountValue: 'desc' },
    });
  }

  /**
   * Kampanya detayı
   */
  async findOneCampaign(id: string) {
    const campaign = await this.prisma.campaign.findUnique({
      where: { id },
    });

    if (!campaign) {
      throw new NotFoundException('Kampanya bulunamadı');
    }

    return campaign;
  }

  private assertValidDateRange(startDate: Date, endDate: Date) {
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      throw new BadRequestException('Geçersiz tarih formatı');
    }

    if (endDate.getTime() < startDate.getTime()) {
      throw new BadRequestException(
        'Bitiş tarihi başlangıç tarihinden önce olamaz',
      );
    }
  }

  /**
   * Yeni kampanya oluştur
   */
  async createCampaign(createCampaignDto: CreateCampaignDto) {
    const startDate = startOfBusinessDay(
      createCampaignDto.startDate,
      this.businessTimezone,
    );
    const endDate = endOfBusinessDay(
      createCampaignDto.endDate,
      this.businessTimezone,
    );
    this.assertValidDateRange(startDate, endDate);

    const normalizedCode = createCampaignDto.code?.trim()
      ? createCampaignDto.code.trim().toUpperCase()
      : null;

    if (normalizedCode) {
      const existing = await this.prisma.campaign.findUnique({
        where: { code: normalizedCode },
      });
      if (existing)
        throw new ConflictException('Bu kampanya kodu zaten kullanılıyor');

      const existingCoupon = await this.prisma.coupon.findUnique({
        where: { code: normalizedCode },
      });
      if (existingCoupon)
        throw new ConflictException(
          'Bu kod bir kupon olarak zaten kullanılıyor',
        );
    }

    const campaign = await this.prisma.campaign.create({
      data: {
        ...createCampaignDto,
        code: normalizedCode,
        startDate,
        endDate,
        categoryIds: createCampaignDto.categoryIds || [],
        productIds: createCampaignDto.productIds || [],
      },
    });

    this.logger.log(`Yeni kampanya: ${campaign.name}`);

    return campaign;
  }

  /**
   * Kampanya güncelle
   */
  async updateCampaign(id: string, updateCampaignDto: UpdateCampaignDto) {
    const existing = await this.findOneCampaign(id);

    const nextStartDate = updateCampaignDto.startDate
      ? startOfBusinessDay(updateCampaignDto.startDate, this.businessTimezone)
      : existing.startDate;
    const nextEndDate = updateCampaignDto.endDate
      ? endOfBusinessDay(updateCampaignDto.endDate, this.businessTimezone)
      : existing.endDate;
    this.assertValidDateRange(nextStartDate, nextEndDate);

    const data: Prisma.CampaignUpdateInput = { ...updateCampaignDto };
    if (updateCampaignDto.startDate) {
      data.startDate = nextStartDate;
    }
    if (updateCampaignDto.endDate) {
      data.endDate = nextEndDate;
    }

    if (updateCampaignDto.code !== undefined) {
      const normalizedCode = updateCampaignDto.code.trim()
        ? updateCampaignDto.code.trim().toUpperCase()
        : null;

      if (normalizedCode && normalizedCode !== existing.code) {
        const existingWithCode = await this.prisma.campaign.findUnique({
          where: { code: normalizedCode },
        });
        if (existingWithCode && existingWithCode.id !== id) {
          throw new ConflictException('Bu kampanya kodu zaten kullanılıyor');
        }

        const existingCoupon = await this.prisma.coupon.findUnique({
          where: { code: normalizedCode },
        });
        if (existingCoupon) {
          throw new ConflictException(
            'Bu kod bir kupon olarak zaten kullanılıyor',
          );
        }
      }

      data.code = normalizedCode;
    }

    const campaign = await this.prisma.campaign.update({
      where: { id },
      data,
    });

    this.logger.log(`Kampanya güncellendi: ${campaign.name}`);

    return campaign;
  }

  /**
   * Kampanya sil
   */
  async removeCampaign(id: string) {
    const campaign = await this.findOneCampaign(id);

    await this.prisma.campaign.delete({
      where: { id },
    });

    this.logger.log(`Kampanya silindi: ${campaign.name}`);

    return { message: 'Kampanya silindi' };
  }

  // ========== COUPONS ==========

  /**
   * Kupon listesi
   */
  async findAllCoupons(includeInactive = false) {
    const where = includeInactive ? {} : { isActive: true };

    return this.prisma.coupon.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Kupon detayı
   */
  async findOneCoupon(id: string) {
    const coupon = await this.prisma.coupon.findUnique({
      where: { id },
    });

    if (!coupon) {
      throw new NotFoundException('Kupon bulunamadı');
    }

    return coupon;
  }

  /**
   * Kupon kodu ile ara
   */
  async findCouponByCode(code: string) {
    const coupon = await this.prisma.coupon.findUnique({
      where: { code: code.toUpperCase() },
    });

    if (!coupon) {
      throw new NotFoundException('Kupon bulunamadı');
    }

    return coupon;
  }

  /**
   * Yeni kupon oluştur
   */
  async createCoupon(createCouponDto: CreateCouponDto) {
    const startDate = startOfBusinessDay(
      createCouponDto.startDate,
      this.businessTimezone,
    );
    const endDate = endOfBusinessDay(
      createCouponDto.endDate,
      this.businessTimezone,
    );
    this.assertValidDateRange(startDate, endDate);

    // Kod benzersiz mi kontrol et
    const existing = await this.prisma.coupon.findUnique({
      where: { code: createCouponDto.code.toUpperCase() },
    });

    if (existing) {
      throw new ConflictException('Bu kupon kodu zaten kullanılıyor');
    }

    const coupon = await this.prisma.coupon.create({
      data: {
        ...createCouponDto,
        code: createCouponDto.code.toUpperCase(),
        startDate,
        endDate,
      },
    });

    this.logger.log(`Yeni kupon: ${coupon.code}`);

    return coupon;
  }

  /**
   * Kupon güncelle
   */
  async updateCoupon(id: string, updateCouponDto: UpdateCouponDto) {
    const existing = await this.findOneCoupon(id);

    const data: Prisma.CouponUpdateInput = { ...updateCouponDto };
    if (updateCouponDto.endDate) {
      const nextEndDate = endOfBusinessDay(
        updateCouponDto.endDate,
        this.businessTimezone,
      );
      this.assertValidDateRange(existing.startDate, nextEndDate);
      data.endDate = nextEndDate;
    }

    const coupon = await this.prisma.coupon.update({
      where: { id },
      data,
    });

    this.logger.log(`Kupon güncellendi: ${coupon.code}`);

    return coupon;
  }

  /**
   * Kupon sil
   */
  async removeCoupon(id: string) {
    const coupon = await this.findOneCoupon(id);

    await this.prisma.coupon.delete({
      where: { id },
    });

    this.logger.log(`Kupon silindi: ${coupon.code}`);

    return { message: 'Kupon silindi' };
  }

  /**
   * Kupon doğrula
   */
  async validateCoupon(validateDto: ValidateCouponDto) {
    let isCampaign = false;
    let coupon: any = await this.prisma.coupon.findUnique({
      where: { code: validateDto.code.toUpperCase() },
    });

    if (!coupon) {
      coupon = await this.prisma.campaign.findUnique({
        where: { code: validateDto.code.toUpperCase() },
      });
      if (coupon) isCampaign = true;
    }

    if (!coupon) {
      throw new NotFoundException('İndirim kodu bulunamadı');
    }

    const now = new Date();

    // Aktif mi kontrol et
    if (!coupon.isActive) {
      throw new BadRequestException('Bu kupon aktif değil');
    }

    // Tarih kontrolü
    if (now < coupon.startDate || now > coupon.endDate) {
      throw new BadRequestException('Bu kupon geçerli değil');
    }

    // Kullanım limiti kontrolü
    if (coupon.usageLimit && coupon.usageCount >= coupon.usageLimit) {
      throw new BadRequestException('Bu kupon kullanım limitine ulaştı');
    }

    // Minimum sepet tutarı kontrolü
    if (
      coupon.minPurchase &&
      validateDto.cartTotal < Number(coupon.minPurchase)
    ) {
      throw new BadRequestException(
        `Bu kupon için minimum sepet tutarı ${coupon.minPurchase} TL`,
      );
    }

    // Müşteri bazlı kullanım kontrolü
    if (!isCampaign && validateDto.customerId && coupon.usageLimitPerCustomer) {
      const customerUsage = await this.prisma.order.count({
        where: {
          customerId: validateDto.customerId,
          couponCode: coupon.code,
        },
      });

      if (customerUsage >= coupon.usageLimitPerCustomer) {
        throw new BadRequestException('Bu kuponu daha fazla kullanamazsınız');
      }
    }

    // İndirim hesapla
    let discount = 0;
    if (coupon.discountType === DiscountType.PERCENTAGE) {
      discount = (validateDto.cartTotal * Number(coupon.discountValue)) / 100;
    } else {
      discount = Number(coupon.discountValue);
    }

    // Maksimum indirim kontrolü
    if (coupon.maxDiscount && discount > Number(coupon.maxDiscount)) {
      discount = Number(coupon.maxDiscount);
    }

    return {
      valid: true,
      coupon: {
        code: coupon.code,
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
      },
      discount,
      finalTotal: validateDto.cartTotal - discount,
    };
  }

  /**
   * Kupon kullan
   */
  async useCoupon(
    code: string,
    client: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    let isCampaign = false;
    let coupon: any = await client.coupon.findUnique({
      where: { code: code.toUpperCase() },
    });

    if (!coupon) {
      coupon = await client.campaign.findUnique({
        where: { code: code.toUpperCase() },
      });
      if (coupon) isCampaign = true;
    }

    if (!coupon) {
      throw new NotFoundException('İndirim kodu bulunamadı');
    }

    if (!isCampaign) {
      await client.coupon.update({
        where: { id: coupon.id },
        data: { usageCount: { increment: 1 } },
      });
    }

    this.logger.log(`Kupon kullanıldı: ${code}`);

    return { message: 'Kupon kullanıldı' };
  }
}
