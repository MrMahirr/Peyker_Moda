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
  ValidateCouponInput,
} from './dto';
import {
  DEFAULT_BUSINESS_TIMEZONE,
  buildPhoneMatchCandidates,
  endOfBusinessDay,
  fromCents,
  normalizeEmail,
  startOfBusinessDay,
  toCents,
} from '../../common/utils';
import { DiscountType, OrderStatus, Prisma } from '@prisma/client';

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
   * Aktif otomatik kampanyalar (kodlu kampanyalar hariç tutulur; kodlu kampanyalar
   * yalnızca sepet/ödeme aşamasında kod girildiğinde uygulanır)
   */
  async getActiveCampaigns() {
    const now = new Date();

    return this.prisma.campaign.findMany({
      where: {
        isActive: true,
        code: null,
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

  private assertValidDiscountValue(
    discountType: DiscountType,
    discountValue: number,
  ) {
    if (!Number.isFinite(discountValue) || discountValue < 0) {
      throw new BadRequestException('İndirim değeri negatif olamaz');
    }
    if (discountType === DiscountType.PERCENTAGE && discountValue > 100) {
      throw new BadRequestException('Yüzde indirim oranı 100’den büyük olamaz');
    }
  }

  private toStringArray(value: unknown): string[] {
    if (!Array.isArray(value)) {
      return [];
    }
    return value.filter((item): item is string => typeof item === 'string');
  }

  /**
   * Yeni kampanya oluştur
   */
  async createCampaign(createCampaignDto: CreateCampaignDto) {
    this.assertValidDiscountValue(
      createCampaignDto.discountType,
      createCampaignDto.discountValue,
    );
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

    const nextDiscountType =
      updateCampaignDto.discountType ?? existing.discountType;
    const nextDiscountValue =
      updateCampaignDto.discountValue ?? Number(existing.discountValue);
    this.assertValidDiscountValue(nextDiscountType, nextDiscountValue);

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
    this.assertValidDiscountValue(
      createCouponDto.discountType,
      createCouponDto.discountValue,
    );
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

    const nextDiscountType =
      updateCouponDto.discountType ?? existing.discountType;
    const nextDiscountValue =
      updateCouponDto.discountValue ?? Number(existing.discountValue);
    this.assertValidDiscountValue(nextDiscountType, nextDiscountValue);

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
   * Kupon veya kodlu kampanya doğrula
   */
  async validateCoupon(
    validateDto: ValidateCouponInput,
    client: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    const normalizedCode = validateDto.code.trim().toUpperCase();
    let isCampaign = false;
    let coupon: any = await client.coupon.findUnique({
      where: { code: normalizedCode },
    });

    if (!coupon) {
      coupon = await client.campaign.findUnique({
        where: { code: normalizedCode },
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
    if (
      coupon.usageLimit !== null &&
      coupon.usageLimit !== undefined &&
      (coupon.usageCount ?? 0) >= coupon.usageLimit
    ) {
      throw new BadRequestException('Kupon kullanım limiti doldu');
    }

    // Kodlu kampanya ürün/kategori kapsamı kontrolü
    const cartTotalCents = Math.max(0, toCents(Number(validateDto.cartTotal)));
    let eligibleSubtotalCents = cartTotalCents;

    if (isCampaign) {
      const productIds = this.toStringArray(coupon.productIds);
      const categoryIds = this.toStringArray(coupon.categoryIds);
      const hasScope = productIds.length > 0 || categoryIds.length > 0;

      if (hasScope) {
        if (
          !Array.isArray(validateDto.items) ||
          validateDto.items.length === 0
        ) {
          eligibleSubtotalCents = 0;
        } else {
          eligibleSubtotalCents = validateDto.items
            .filter(
              (item) =>
                productIds.includes(item.productId) ||
                (Boolean(item.categoryId) &&
                  categoryIds.includes(item.categoryId!)),
            )
            .reduce(
              (sum, item) => sum + Math.max(0, toCents(Number(item.total))),
              0,
            );
          eligibleSubtotalCents = Math.min(
            eligibleSubtotalCents,
            cartTotalCents,
          );
        }

        if (eligibleSubtotalCents <= 0) {
          throw new BadRequestException(
            'Bu kampanya kodu sepetinizdeki ürünler için geçerli değil',
          );
        }
      }
    }

    const eligibleSubtotal = fromCents(eligibleSubtotalCents);

    // Minimum sepet tutarı kontrolü
    if (
      coupon.minPurchase &&
      eligibleSubtotalCents < toCents(Number(coupon.minPurchase))
    ) {
      throw new BadRequestException(
        `Bu kupon için minimum sepet tutarı ${coupon.minPurchase} TL`,
      );
    }

    // Müşteri bazlı kullanım kontrolü (misafir/kayıtlı ayrımı nedeniyle aynı normalize e-posta
    // veya telefon numarasını paylaşan tüm müşteri kayıtlarının iptal edilmemiş siparişleri sayılır)
    const hasCustomerIdentity = Boolean(
      validateDto.customerId ||
        normalizeEmail(validateDto.customerEmail) ||
        (typeof validateDto.customerPhone === 'string' &&
          validateDto.customerPhone.trim().length > 0),
    );
    if (!isCampaign && hasCustomerIdentity && coupon.usageLimitPerCustomer) {
      const customerUsage = await this.countCustomerCouponUsage(
        client,
        coupon.code,
        {
          customerId: validateDto.customerId,
          email: validateDto.customerEmail,
          phone: validateDto.customerPhone,
        },
      );

      if (customerUsage >= coupon.usageLimitPerCustomer) {
        throw new BadRequestException('Bu kuponu daha fazla kullanamazsınız');
      }
    }

    // İndirim hesapla (kuruş bazında, uygun ara toplamla sınırlandırılır — asla negatif toplam üretmez)
    const rawDiscountValue = Number(coupon.discountValue ?? 0);
    let discountCents = 0;
    if (coupon.discountType === DiscountType.PERCENTAGE) {
      const clampedPct = Math.max(0, Math.min(100, rawDiscountValue));
      discountCents = Math.round(
        Number(((eligibleSubtotalCents * clampedPct) / 100).toFixed(6)),
      );
    } else {
      discountCents = Math.max(0, toCents(rawDiscountValue));
    }

    // Maksimum indirim kontrolü
    if (
      coupon.maxDiscount !== null &&
      coupon.maxDiscount !== undefined &&
      discountCents > toCents(Number(coupon.maxDiscount))
    ) {
      discountCents = toCents(Number(coupon.maxDiscount));
    }

    // Uygun ara toplamı asla aşma
    discountCents = Math.max(0, Math.min(discountCents, eligibleSubtotalCents));
    const discount = fromCents(discountCents);

    return {
      valid: true,
      coupon: {
        code: coupon.code,
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
      },
      eligibleSubtotal,
      discount,
      finalTotal: fromCents(Math.max(0, cartTotalCents - discountCents)),
    };
  }

  /**
   * Sipariş veren müşterinin (misafir veya kayıtlı) kendisiyle aynı normalize e-posta
   * veya normalize telefon numarasını paylaşan tüm müşteri kayıtlarındaki iptal edilmemiş
   * kupon kullanımlarını sayar.
   */
  private async countCustomerCouponUsage(
    client: Prisma.TransactionClient | PrismaService,
    couponCode: string,
    identity: {
      customerId?: string;
      email?: string | null;
      phone?: string | null;
    },
  ): Promise<number> {
    const customerIds = new Set<string>();
    if (identity.customerId) {
      customerIds.add(identity.customerId);
    }

    const rawEmails: Array<string | null | undefined> = [identity.email];
    const rawPhones: Array<string | null | undefined> = [identity.phone];

    if (
      identity.customerId &&
      typeof client.customer?.findUnique === 'function'
    ) {
      const orderingCustomer = await client.customer.findUnique({
        where: { id: identity.customerId },
        select: { email: true, phone: true },
      });
      if (orderingCustomer) {
        rawEmails.push(orderingCustomer.email);
        rawPhones.push(orderingCustomer.phone);
      }
    }

    const normalizedEmails = new Set<string>();
    for (const rawEmail of rawEmails) {
      const normalized = normalizeEmail(rawEmail);
      if (normalized) {
        normalizedEmails.add(normalized);
      }
    }

    const phoneCandidates = new Set<string>();
    for (const rawPhone of rawPhones) {
      for (const candidate of buildPhoneMatchCandidates(rawPhone)) {
        phoneCandidates.add(candidate);
      }
      if (typeof rawPhone === 'string') {
        const digitsOnly = rawPhone.replace(/\D/g, '');
        if (digitsOnly.length >= 7) {
          phoneCandidates.add(digitsOnly);
        }
      }
    }

    const contactFilters: Prisma.CustomerWhereInput[] = [];
    for (const email of normalizedEmails) {
      contactFilters.push({
        email: { equals: email, mode: 'insensitive' },
      });
    }
    if (phoneCandidates.size > 0) {
      contactFilters.push({
        phone: { in: Array.from(phoneCandidates) },
      });
    }

    if (
      contactFilters.length > 0 &&
      typeof client.customer?.findMany === 'function'
    ) {
      const matchingCustomers = await client.customer.findMany({
        where: { OR: contactFilters },
        select: { id: true },
      });
      for (const row of matchingCustomers) {
        customerIds.add(row.id);
      }
    }

    if (customerIds.size === 0) {
      return 0;
    }

    const ids = Array.from(customerIds);
    return client.order.count({
      where: {
        customerId: ids.length === 1 ? ids[0] : { in: ids },
        couponCode,
        status: { not: OrderStatus.CANCELLED },
      },
    });
  }

  /**
   * Kuponu veya kodlu kampanyayı atomik olarak kullan (checkout transaction içinde çağrılır)
   */
  async useCoupon(
    code: string,
    client: Prisma.TransactionClient | PrismaService = this.prisma,
    customerId?: string,
  ) {
    const normalizedCode = code.trim().toUpperCase();
    const now = new Date();
    const txWithRaw = client as Prisma.TransactionClient;

    // Satır kilidi: eşzamanlı checkout işlemlerinde müşteri bazlı ve genel kullanım limit yarışını önle
    if (typeof txWithRaw.$queryRaw === 'function') {
      await txWithRaw.$queryRaw`SELECT id FROM coupons WHERE code = ${normalizedCode} FOR UPDATE`;
    }

    const coupon = await client.coupon.findUnique({
      where: { code: normalizedCode },
    });

    if (coupon) {
      if (!coupon.isActive) {
        throw new BadRequestException('Bu kupon aktif değil');
      }

      if (now < coupon.startDate || now > coupon.endDate) {
        throw new BadRequestException('Bu kupon geçerli değil');
      }

      if (customerId && coupon.usageLimitPerCustomer) {
        const customerUsage = await this.countCustomerCouponUsage(
          client,
          coupon.code,
          { customerId },
        );

        if (customerUsage >= coupon.usageLimitPerCustomer) {
          throw new BadRequestException('Bu kuponu daha fazla kullanamazsınız');
        }
      }

      const usageLimitFieldRef = (
        client.coupon as unknown as { fields?: { usageLimit?: unknown } }
      ).fields?.usageLimit;

      const limitClause: Prisma.CouponWhereInput[] =
        usageLimitFieldRef !== undefined
          ? [
              { usageLimit: null },
              {
                usageCount: {
                  lt: usageLimitFieldRef as Prisma.IntFieldRefInput<'Coupon'>,
                },
              },
            ]
          : coupon.usageLimit !== null && coupon.usageLimit !== undefined
            ? [{ usageLimit: null }, { usageCount: { lt: coupon.usageLimit } }]
            : [{ usageLimit: null }];

      const updated = await client.coupon.updateMany({
        where: {
          code: normalizedCode,
          isActive: true,
          startDate: { lte: now },
          endDate: { gte: now },
          OR: limitClause,
        },
        data: { usageCount: { increment: 1 } },
      });

      if (updated.count !== 1) {
        throw new BadRequestException('Kupon kullanım limiti doldu');
      }

      this.logger.log(`Kupon kullanıldı: ${normalizedCode}`);
      return { message: 'Kupon kullanıldı' };
    }

    if (typeof txWithRaw.$queryRaw === 'function') {
      await txWithRaw.$queryRaw`SELECT id FROM campaigns WHERE code = ${normalizedCode} FOR UPDATE`;
    }

    const campaign = await client.campaign.findUnique({
      where: { code: normalizedCode },
    });

    if (!campaign) {
      throw new NotFoundException('İndirim kodu bulunamadı');
    }

    if (!campaign.isActive) {
      throw new BadRequestException('Bu kampanya aktif değil');
    }

    if (now < campaign.startDate || now > campaign.endDate) {
      throw new BadRequestException('Bu kampanya geçerli değil');
    }

    this.logger.log(`Kodlu kampanya kullanıldı: ${normalizedCode}`);
    return { message: 'Kupon kullanıldı' };
  }
}
