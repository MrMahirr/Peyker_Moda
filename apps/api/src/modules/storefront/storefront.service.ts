import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
  Optional,
  UnauthorizedException,
  ConflictException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';
import {
  StoreProductQueryDto,
  CheckoutDto,
  CartItemDto,
  CustomerLoginDto,
  CustomerRegisterDto,
  GoogleLoginDto,
  CreateCustomerAddressDto,
  UpdateCustomerAddressDto,
} from './dto';
import { CampaignsService } from '../campaigns/campaigns.service';
import { EmailService } from '../email/email.service';
import { InvoicesService } from '../invoices/invoices.service';
import { CreateCustomerReturnDto } from '../returns/dto';
import { HydratedReturn, ReturnsService } from '../returns/returns.service';
import { TaxSettingsService } from '../settings/tax-settings.service';
import {
  DEFAULT_SHIPPING_FREE_THRESHOLD,
  DEFAULT_SHIPPING_STANDARD_COST,
  DEFAULT_SHIPPING_TAX_RATE,
  ShippingSettings,
  ShippingSettingsService,
} from '../settings/shipping-settings.service';
import {
  CompanyInfo,
  CompanyInfoService,
  DEFAULT_COMPANY_INFO_FIELDS,
  assertCompanyInfoCompleteForOrders,
  buildCompanyInfo,
} from '../settings/company-info.service';
import { LEGAL_CONTRACTS_VERSION } from '../../common/constants/legal.constants';
import { LegalDocumentBuilderService } from '../legal/legal-document-builder.service';
import { parseFrozenContractSnapshot } from '../legal/legal.types';
import {
  DEFAULT_TAX_RATE,
  allocateOrderVat,
  computeInclusiveVat,
  getConfiguredTaxRate,
  getPaginationParams,
  createPaginatedResult,
  generateOrderNumber,
  generateOrderBarcodeValue,
  calculateStorefrontPrice,
  calculateStorefrontProductHeadlinePrice,
  fromCents,
  normalizeTurkishMobilePhone,
  sanitizePdfFilenameSegment,
  toCents,
} from '../../common/utils';
import {
  OrderSource,
  OrderStatus,
  PaymentKind,
  PaymentMethod,
  PaymentStatus,
  Prisma,
} from '@prisma/client';
import { PageHeaderStorageService } from '../banners/page-header.storage.service';

export const CHECKOUT_IDEMPOTENCY_TTL_SECONDS = 24 * 60 * 60;
export const CHECKOUT_IDEMPOTENCY_LOCK_TTL_SECONDS = 60;
const CHECKOUT_TOTAL_TOLERANCE = 0.009;
const IDEMPOTENCY_KEY_MAX_LENGTH = 64;
const IDEMPOTENCY_KEY_UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const OFFLINE_CHECKOUT_PAYMENT_METHODS = new Set<PaymentMethod>([
  PaymentMethod.CASH,
  PaymentMethod.BANK_TRANSFER,
]);
import { BannerStorageService } from '../banners/banner.storage.service';
import { PriceListsService } from '../price-lists/price-lists.service';
import {
  PriceListResponse,
  PriceListScopeType,
  PriceListEffectiveStatus,
  PriceListAdjustmentType,
} from '../price-lists/price-lists.types';
import { CollectionsService } from '../collections/collections.service';
import { NOT_DELETED } from '../products/products.constants';
import { PaymentService } from '../payment/payment.service';
import { ORDER_RESERVATION_HOURS } from '../../config/env.validation';
import {
  STOREFRONT_ACTIVE_IN_STOCK_VARIANT_WHERE,
  STOREFRONT_CUSTOMER_ORDER_SELECT,
  STOREFRONT_ORDER_PAYMENT_STATUS_SELECT,
  STOREFRONT_PRODUCT_DETAIL_SELECT,
  STOREFRONT_PRODUCT_LIST_SELECT,
  STOREFRONT_RELATED_PRODUCT_SELECT,
  STOREFRONT_TRACK_ORDER_SELECT,
  StorefrontOrderPaymentStatus,
  toPublicCustomer,
  toStorefrontCustomerOrder,
  toStorefrontOrderPaymentStatus,
  toTrackedOrder,
} from './storefront.mappers';

export { ORDER_RESERVATION_HOURS };

export interface CheckoutResponse {
  success: true;
  order: {
    id: string;
    orderNumber: string;
    totalAmount: Prisma.Decimal | number;
    status: OrderStatus;
    reservationExpiresAt: Date | string | null;
  };
  message: string;
}

export interface NormalizedGuestIdentity {
  email: string | null;
  phone: string | null;
  lockKey: string;
}

export function normalizeGuestIdentity(
  email?: string | null,
  phone?: string | null,
): NormalizedGuestIdentity {
  const normalizedEmail = email?.trim().toLowerCase() || null;
  const digitsOnlyPhone = phone ? phone.replace(/\D/g, '') : '';
  const normalizedPhone = digitsOnlyPhone || null;
  return {
    email: normalizedEmail,
    phone: normalizedPhone,
    lockKey: `${normalizedEmail ?? ''}|${normalizedPhone ?? ''}`,
  };
}

@Injectable()
export class StorefrontService {
  private readonly logger = new Logger(StorefrontService.name);
  private readonly fallbackLegalDocumentBuilder =
    new LegalDocumentBuilderService();
  private readonly fallbackIncompleteLogAt = new Map<string, number>();

  constructor(
    private prisma: PrismaService,
    private campaignsService: CampaignsService,
    private emailService: EmailService,
    private jwtService: JwtService,
    private configService: ConfigService,
    private pageHeaderStorage: PageHeaderStorageService,
    private bannerStorage: BannerStorageService,
    private invoicesService: InvoicesService,
    private returnsService: ReturnsService,
    private priceListsService: PriceListsService,
    private collectionsService: CollectionsService,
    @Optional()
    private paymentService?: PaymentService,
    @Optional()
    private taxSettingsService?: TaxSettingsService,
    @Optional()
    private redisService?: RedisService,
    @Optional()
    private shippingSettingsService?: ShippingSettingsService,
    @Optional()
    private companyInfoService?: CompanyInfoService,
    @Optional()
    private legalDocumentBuilder?: LegalDocumentBuilderService,
  ) {}

  private getLegalDocumentBuilder(): LegalDocumentBuilderService {
    return this.legalDocumentBuilder ?? this.fallbackLegalDocumentBuilder;
  }

  private getOrderReservationHours(): number {
    const configured =
      typeof this.configService?.get === 'function'
        ? this.configService.get<number>('app.orderReservationHours')
        : undefined;
    if (
      typeof configured === 'number' &&
      Number.isFinite(configured) &&
      configured > 0
    ) {
      return configured;
    }
    const envValue = Number(process.env.ORDER_RESERVATION_HOURS);
    if (Number.isFinite(envValue) && envValue > 0) {
      return envValue;
    }
    return ORDER_RESERVATION_HOURS;
  }

  private async getCurrentTaxRate(): Promise<number> {
    if (this.taxSettingsService) {
      return this.taxSettingsService.getTaxRate();
    }
    if (typeof this.prisma.setting?.findUnique === 'function') {
      return getConfiguredTaxRate(this.prisma, DEFAULT_TAX_RATE);
    }
    return DEFAULT_TAX_RATE;
  }

  private async getCurrentShippingSettings(): Promise<ShippingSettings> {
    if (this.shippingSettingsService) {
      return this.shippingSettingsService.getSettings();
    }
    return {
      standardCost: DEFAULT_SHIPPING_STANDARD_COST,
      freeThreshold: DEFAULT_SHIPPING_FREE_THRESHOLD,
      taxRate: DEFAULT_SHIPPING_TAX_RATE,
    };
  }

  private async getCurrentCompanyInfo(): Promise<CompanyInfo> {
    if (this.companyInfoService) {
      return this.companyInfoService.getCompanyInfo();
    }
    return buildCompanyInfo({ ...DEFAULT_COMPANY_INFO_FIELDS });
  }

  private ensureCompanyInfoComplete(companyInfo: CompanyInfo): void {
    if (
      this.companyInfoService &&
      typeof this.companyInfoService.assertCompleteForOrders === 'function'
    ) {
      this.companyInfoService.assertCompleteForOrders(companyInfo);
      return;
    }
    assertCompanyInfoCompleteForOrders(
      companyInfo,
      this.logger,
      this.fallbackIncompleteLogAt,
    );
  }

  async getCompanyInfo(): Promise<CompanyInfo & { legalVersion: string }> {
    const companyInfo = await this.getCurrentCompanyInfo();
    return {
      ...companyInfo,
      legalVersion: LEGAL_CONTRACTS_VERSION,
    };
  }

  // ========== AUTHENTICATION ==========

  async loginGoogle(dto: GoogleLoginDto) {
    const clientId = this.configService.get<string>('app.googleClientId');
    if (!clientId) {
      this.logger.error('Google Client ID configuration is missing.');
      throw new BadRequestException('Google giriş sistemi şu an aktif değil.');
    }

    const client = new OAuth2Client(clientId);
    let payload;

    try {
      const ticket = await client.verifyIdToken({
        idToken: dto.idToken,
        audience: clientId,
      });
      payload = ticket.getPayload();
    } catch (error) {
      this.logger.error('Failed to verify Google ID Token:', error);
      throw new UnauthorizedException('Geçersiz Google kimlik doğrulaması.');
    }

    if (!payload || !payload.email) {
      throw new BadRequestException(
        'Google profilinden geçerli bir e-posta adresi alınamadı.',
      );
    }

    if (payload.email_verified !== true) {
      throw new UnauthorizedException(
        'Google hesabınızın e-posta adresi doğrulanmamış.',
      );
    }

    const email = payload.email;
    const googleId = payload.sub;
    const firstName = payload.given_name || 'Google';
    const lastName = payload.family_name || 'Kullanıcısı';

    // Find customer by Google ID or by Email
    let customer = await this.prisma.customer.findFirst({
      where: {
        OR: [{ googleId }, { email }],
      },
    });

    if (customer) {
      // If they match by email but didn't have googleId linked, update it
      if (!customer.googleId) {
        customer = await this.prisma.customer.update({
          where: { id: customer.id },
          data: {
            googleId,
            ...(customer.kvkkAcknowledgedAt == null
              ? { kvkkAcknowledgedAt: new Date() }
              : {}),
          },
        });
      }
    } else {
      // Create a new customer (Google butonunda KVKK aydınlatma bilgilendirmesi yapıldığından ilk kayıtta zaman damgası yazılır)
      const now = new Date();
      const marketingConsent = dto.marketingConsent === true;
      customer = await this.prisma.customer.create({
        data: {
          email,
          googleId,
          firstName,
          lastName,
          isActive: true,
          kvkkAcknowledgedAt: now,
          marketingConsent,
          marketingConsentAt: marketingConsent ? now : null,
          marketingConsentChannel: marketingConsent ? 'register' : null,
        },
      });
    }

    if (!customer.isActive) {
      throw new UnauthorizedException('Bu hesap aktif değil.');
    }

    const jwtPayload = {
      sub: customer.id,
      email: customer.email,
      type: 'CUSTOMER',
    };
    const accessToken = this.jwtService.sign(jwtPayload);

    return {
      accessToken,
      user: toPublicCustomer(customer),
    };
  }

  async loginCustomer(dto: CustomerLoginDto) {
    const customer =
      (await this.prisma.customer.findFirst({
        where: { email: dto.email, password: { not: null } },
      })) ??
      (await this.prisma.customer.findFirst({
        where: { email: dto.email },
      }));

    if (!customer || !customer.isActive) {
      throw new UnauthorizedException(
        'Giriş başarısız. Bilgilerinizi kontrol edin.',
      );
    }

    if (!customer.password) {
      throw new UnauthorizedException(
        'Bu hesap için şifre tanımlanmamış. Lütfen şifremi unuttum adımını kullanın veya yeni kayıt olun.',
      );
    }

    const isPasswordValid = await bcrypt.compare(
      dto.password,
      customer.password,
    );
    if (!isPasswordValid) {
      throw new UnauthorizedException(
        'Giriş başarısız. Bilgilerinizi kontrol edin.',
      );
    }

    const payload = {
      sub: customer.id,
      email: customer.email,
      type: 'CUSTOMER',
    };
    const accessToken = this.jwtService.sign(payload);

    return {
      accessToken,
      user: toPublicCustomer(customer),
    };
  }

  async registerCustomer(dto: CustomerRegisterDto) {
    if (dto.kvkkAcknowledged !== true) {
      throw new BadRequestException(
        'Kişisel verilerin işlenmesine ilişkin aydınlatma metnini okuduğunuzu onaylamalısınız.',
      );
    }

    const existingCustomer = await this.prisma.customer.findFirst({
      where: { email: dto.email },
    });

    if (existingCustomer) {
      throw new ConflictException('Bu e-posta adresi zaten kullanılıyor.');
    }

    const hashedPassword = await bcrypt.hash(dto.password, 12);
    const now = new Date();
    const marketingConsent = dto.marketingConsent === true;

    await this.prisma.customer.create({
      data: {
        firstName: dto.firstName,
        lastName: dto.lastName,
        email: dto.email,
        phone: dto.phone,
        password: hashedPassword,
        kvkkAcknowledgedAt: now,
        marketingConsent,
        marketingConsentAt: marketingConsent ? now : null,
        marketingConsentChannel: marketingConsent ? 'register' : null,
      },
    });

    return {
      success: true,
      message: 'Kayıt başarılı. Şimdi giriş yapabilirsiniz.',
    };
  }

  // ========== HOME / SETTINGS ==========

  async getBanners(position?: string) {
    const banners = await this.bannerStorage.getBanners();
    return banners
      .filter((b) => b.isActive)
      .sort((a, b) => a.position - b.position)
      .map((b) => ({
        id: b.id,
        title: b.title,
        subtitle: b.subtitle,
        imageUrl: b.imageUrl,
        ctaText: b.ctaText,
        ctaLink: b.ctaLink,
        position: b.position,
      }));
  }

  async getAttributes(categorySlug?: string) {
    // Tüm varyantlardan benzersiz beden ve renkleri çek
    const where: any = {
      ...STOREFRONT_ACTIVE_IN_STOCK_VARIANT_WHERE,
      product: {
        isActive: true,
        ...NOT_DELETED,
        ...(categorySlug ? { category: { slug: categorySlug } } : {}),
      },
    };

    const variants = await this.prisma.variant.findMany({
      where,
      select: { size: true, color: true },
    });

    const sizes = Array.from(new Set(variants.map((v) => v.size)))
      .filter(Boolean)
      .sort();
    const colors = Array.from(new Set(variants.map((v) => v.color)))
      .filter(Boolean)
      .sort();

    return {
      sizes,
      colors: colors.map((c) => ({ name: c, value: c })),
    };
  }

  async getPageHeader(pageSlug: string) {
    const headers = await this.pageHeaderStorage.getPageHeaders();
    const header = headers.find((h) => h.pageSlug === pageSlug && h.isActive);
    return header || null;
  }

  /**
   * Ana sayfada gösterilecek aktif koleksiyonlar (kapak görseli + link için)
   */
  async getActiveCollections() {
    const collections = await this.collectionsService.findAll({
      isActive: true,
    });
    return collections.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      imageUrl: c.imageUrl,
    }));
  }

  // ========== CATEGORIES ==========

  /**
   * Mağaza kategorileri (aktif, parent-child yapısı)
   */
  async getCategories() {
    const categories = await this.prisma.category.findMany({
      where: { isActive: true },
      orderBy: [{ parentId: 'asc' }, { order: 'asc' }],
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        imageUrl: true,
        parentId: true,
      },
    });

    // Tree yapısına dönüştür
    const buildTree = (parentId: string | null): any[] => {
      return categories
        .filter((c) => c.parentId === parentId)
        .map((c) => ({
          ...c,
          children: buildTree(c.id),
        }));
    };

    return buildTree(null);
  }

  /**
   * Kategori detayı
   */
  async getCategoryBySlug(slug: string) {
    const category = await this.prisma.category.findUnique({
      where: { slug, isActive: true },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        imageUrl: true,
        _count: {
          select: { products: { where: { isActive: true, ...NOT_DELETED } } },
        },
      },
    });

    if (!category) {
      throw new NotFoundException('Kategori bulunamadı');
    }

    return category;
  }

  async getCollectionBySlug(slug: string, customerGroupId?: string | null) {
    const collection = await this.prisma.collection.findUnique({
      where: { slug },
      include: {
        products: {
          where: { isActive: true, ...NOT_DELETED },
          select: STOREFRONT_PRODUCT_LIST_SELECT,
        },
      },
    });

    if (!collection || !collection.isActive) {
      throw new NotFoundException('Koleksiyon bulunamadı');
    }

    const [campaigns, activePriceLists] = await Promise.all([
      this.campaignsService.getActiveCampaigns(),
      this.getActivePriceLists(customerGroupId),
    ]);

    return {
      id: collection.id,
      title: collection.name,
      description: collection.description || '',
      coverImage: collection.imageUrl || '/peyker-moda-kapak1.png',
      accentColor: 'bg-amber-500',
      products: this.applyStorefrontPricing(
        collection.products,
        campaigns,
        activePriceLists,
      ),
    };
  }

  // ========== PRODUCTS ==========

  /**
   * Mağaza ürün listesi
   */
  async getProducts(
    query: StoreProductQueryDto,
    customerGroupId?: string | null,
  ) {
    const { page, limit, skip } = getPaginationParams(query);

    const where: any = {
      isActive: true,
      ...NOT_DELETED,
    };

    if (query.categoryId) {
      where.categoryId = query.categoryId;
    }

    if (query.categorySlug) {
      if (query.categorySlug === 'giyim') {
        where.category = {
          slug: {
            in: ['elbise', 'ust-giyim', 'dis-giyim', 'alt-giyim'],
          },
        };
      } else {
        where.category = {
          slug: query.categorySlug,
        };
      }
    }

    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { description: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    if (query.minPrice || query.maxPrice) {
      where.basePrice = {};
      if (query.minPrice) where.basePrice.gte = query.minPrice;
      if (query.maxPrice) where.basePrice.lte = query.maxPrice;
    }

    if (query.sizes || query.colors) {
      where.variants = {
        some: {
          ...STOREFRONT_ACTIVE_IN_STOCK_VARIANT_WHERE,
        },
      };
      if (query.sizes) {
        where.variants.some.size = { in: query.sizes.split(',') };
      }
      if (query.colors) {
        where.variants.some.color = { in: query.colors.split(',') };
      }
    }

    // Sıralama
    const [campaigns, activePriceLists] = await Promise.all([
      this.campaignsService.getActiveCampaigns(),
      this.getActivePriceLists(customerGroupId),
    ]);

    const productSelect = STOREFRONT_PRODUCT_LIST_SELECT;

    const usesComputedPrice =
      query.sort === 'price_asc' ||
      query.sort === 'price_desc' ||
      query.sort === 'discount' ||
      query.onSale === 'true';

    if (usesComputedPrice) {
      const products = await this.prisma.product.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        select: productSelect,
      });

      let pricedEntries = products.map((product) =>
        this.buildPricedProductEntry(product, campaigns, activePriceLists),
      );

      if (query.onSale === 'true') {
        pricedEntries = pricedEntries.filter(
          (entry) => entry.pricing.discountAmount > 0,
        );
      }

      pricedEntries.sort((a, b) => {
        switch (query.sort) {
          case 'price_asc':
            return a.pricing.finalPrice - b.pricing.finalPrice;
          case 'price_desc':
            return b.pricing.finalPrice - a.pricing.finalPrice;
          case 'discount':
            return b.pricing.discountPercent - a.pricing.discountPercent;
          default:
            return 0;
        }
      });

      const total = pricedEntries.length;
      const pagedProducts = pricedEntries
        .slice(skip, skip + limit)
        .map((entry) => entry.product);

      return createPaginatedResult(pagedProducts, total, page, limit);
    }

    let orderBy: any = { createdAt: 'desc' };
    if (query.sort) {
      switch (query.sort) {
        case 'newest':
          orderBy = { createdAt: 'desc' };
          break;
        case 'popular':
        case 'bestseller':
          orderBy = { viewCount: 'desc' };
          break;
      }
    }

    const [products, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        select: productSelect,
      }),
      this.prisma.product.count({ where }),
    ]);

    const productsWithDiscounts = this.applyStorefrontPricing(
      products,
      campaigns,
      activePriceLists,
    );

    return createPaginatedResult(productsWithDiscounts, total, page, limit);
  }

  /**
   * Storefront pricing helpers — ortak `calculateStorefrontPrice` kullanır
   */
  private async resolveCustomerGroupId(
    customerId?: string,
    customerGroupId?: string | null,
  ): Promise<string | null> {
    if (customerGroupId !== undefined) {
      return customerGroupId?.trim() || null;
    }

    if (!customerId || !this.prisma.customer?.findUnique) {
      return null;
    }

    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      select: { groupId: true },
    });

    return customer?.groupId?.trim() || null;
  }

  private async getActivePriceLists(
    customerGroupId?: string | null,
  ): Promise<PriceListResponse[]> {
    const allPriceLists = await this.priceListsService.findAll();
    const normalizedGroupId = customerGroupId?.trim() || null;

    return allPriceLists.filter((pl) => {
      if (pl.effectiveStatus !== PriceListEffectiveStatus.ACTIVE) {
        return false;
      }

      const listGroupId = pl.customerGroupId?.trim() || null;
      if (!listGroupId) {
        return true;
      }

      return normalizedGroupId !== null && listGroupId === normalizedGroupId;
    });
  }

  private buildPricedProductEntry(
    product: any,
    campaigns: any[],
    priceLists: PriceListResponse[],
  ) {
    const pricing = calculateStorefrontProductHeadlinePrice(
      product,
      campaigns,
      priceLists,
    );
    const pricedVariants = Array.isArray(product.variants)
      ? product.variants.map((variant: any) => {
          const variantPricing = calculateStorefrontPrice(
            product,
            campaigns,
            priceLists,
            variant.price,
          );
          return {
            ...variant,
            price: variantPricing.finalPrice,
            listPrice: variantPricing.basePrice,
          };
        })
      : undefined;

    return {
      product: {
        ...product,
        basePrice: pricing.basePrice,
        salePrice: pricing.effectiveSalePrice,
        ...(pricedVariants !== undefined ? { variants: pricedVariants } : {}),
      },
      pricing,
    };
  }

  private applyStorefrontPricing(
    products: any[],
    campaigns: any[],
    priceLists: PriceListResponse[],
  ) {
    return products.map(
      (product) =>
        this.buildPricedProductEntry(product, campaigns, priceLists).product,
    );
  }

  async getProductBySlug(slug: string, customerGroupId?: string | null) {
    const [campaigns, activePriceLists] = await Promise.all([
      this.campaignsService.getActiveCampaigns(),
      this.getActivePriceLists(customerGroupId),
    ]);

    const product = await this.prisma.product.findFirst({
      where: { slug, isActive: true, ...NOT_DELETED },
      select: STOREFRONT_PRODUCT_DETAIL_SELECT,
    });

    if (!product) {
      throw new NotFoundException('Ürün bulunamadı');
    }

    // Görüntülenme sayısını artır
    await this.prisma.product.update({
      where: { id: product.id },
      data: { viewCount: { increment: 1 } },
    });

    // İlgili ürünler
    const productCategoryId =
      product.category?.id ??
      (product as { categoryId?: string | null }).categoryId ??
      null;
    const relatedProducts = productCategoryId
      ? await this.prisma.product.findMany({
          where: {
            categoryId: productCategoryId,
            id: { not: product.id },
            isActive: true,
            ...NOT_DELETED,
          },
          take: 4,
          select: STOREFRONT_RELATED_PRODUCT_SELECT,
        })
      : [];

    const headlinePricing = calculateStorefrontProductHeadlinePrice(
      product,
      campaigns,
      activePriceLists,
    );

    const pricedVariants = (product.variants ?? []).map((variant) => {
      const variantPricing = calculateStorefrontPrice(
        product,
        campaigns,
        activePriceLists,
        variant.price,
      );
      return {
        id: variant.id,
        sku: variant.sku,
        size: variant.size,
        color: variant.color,
        stock: variant.stock,
        price: variantPricing.finalPrice,
        listPrice: variantPricing.basePrice,
      };
    });

    const relatedProductsWithDiscounts = this.applyStorefrontPricing(
      relatedProducts,
      campaigns,
      activePriceLists,
    );

    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      description: product.description,
      sku: product.sku,
      brand: product.brand,
      images: product.images,
      createdAt: product.createdAt,
      category: product.category,
      basePrice: headlinePricing.basePrice,
      salePrice: headlinePricing.effectiveSalePrice,
      variants: pricedVariants,
      relatedProducts: relatedProductsWithDiscounts,
    };
  }

  // ========== FAVORITES ==========

  async updateCustomerProfile(
    customerId: string,
    data: {
      firstName?: string;
      lastName?: string;
      phone?: string;
      marketingConsent?: boolean;
    },
  ) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
    });
    if (!customer) throw new NotFoundException('Müşteri bulunamadı');

    if (data.phone && data.phone !== customer.phone) {
      const phoneExists = await this.prisma.customer.findFirst({
        where: { phone: data.phone },
      });
      if (phoneExists) {
        throw new BadRequestException(
          'Bu telefon numarası başka bir hesaba aittir.',
        );
      }
    }

    const marketingConsentUpdate =
      data.marketingConsent !== undefined &&
      data.marketingConsent !== Boolean(customer.marketingConsent)
        ? {
            marketingConsent: data.marketingConsent,
            marketingConsentAt: new Date(),
            marketingConsentChannel: 'profile' as const,
          }
        : {};

    const updated = await this.prisma.customer.update({
      where: { id: customerId },
      data: {
        firstName:
          data.firstName !== undefined ? data.firstName : customer.firstName,
        lastName:
          data.lastName !== undefined ? data.lastName : customer.lastName,
        phone: data.phone !== undefined ? data.phone : customer.phone,
        ...marketingConsentUpdate,
      },
    });

    return toPublicCustomer(updated);
  }

  // ========== HOME / SETTINGS ==========

  async getFavorites(customerId: string, customerGroupId?: string | null) {
    const effectiveGroupId = await this.resolveCustomerGroupId(
      customerId,
      customerGroupId,
    );
    const [campaigns, activePriceLists] = await Promise.all([
      this.campaignsService.getActiveCampaigns(),
      this.getActivePriceLists(effectiveGroupId),
    ]);

    const favorites = await this.prisma.favorite.findMany({
      where: { customerId, product: { isActive: true, ...NOT_DELETED } },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            slug: true,
            basePrice: true,
            salePrice: true,
            images: true,
            category: { select: { id: true, name: true, slug: true } },
            variants: {
              where: STOREFRONT_ACTIVE_IN_STOCK_VARIANT_WHERE,
              select: { price: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return favorites.map((fav) => {
      const product = fav.product;
      const images = product.images as string[];
      const pricing = calculateStorefrontProductHeadlinePrice(
        product,
        campaigns,
        activePriceLists,
      );

      const price = pricing.finalPrice;
      const compareAtPrice =
        pricing.discountAmount > 0 ? pricing.basePrice : undefined;

      return {
        id: product.id,
        name: product.name,
        slug: product.slug,
        price,
        compareAtPrice,
        image: images?.[0] || '',
        category: product.category?.name || 'Giyim',
        inStock: true,
      };
    });
  }

  async addFavorite(customerId: string, productId: string) {
    const existing = await this.prisma.favorite.findUnique({
      where: {
        customerId_productId: {
          customerId,
          productId,
        },
      },
    });

    if (existing) {
      return existing;
    }

    return this.prisma.favorite.create({
      data: {
        customerId,
        productId,
      },
    });
  }

  async removeFavorite(customerId: string, productId: string) {
    try {
      await this.prisma.favorite.delete({
        where: {
          customerId_productId: {
            customerId,
            productId,
          },
        },
      });
      return { success: true };
    } catch (error) {
      return { success: true };
    }
  }

  // ========== ADDRESSES ==========

  async getAddresses(customerId: string) {
    return this.prisma.customerAddress.findMany({
      where: { customerId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async addAddress(customerId: string, dto: CreateCustomerAddressDto) {
    let isDefault = Boolean(dto.isDefault);

    // İlk adres ise veya varsayılan işaretlendiyse diğer varsayılanları kaldır
    if (isDefault) {
      await this.prisma.customerAddress.updateMany({
        where: { customerId },
        data: { isDefault: false },
      });
    } else {
      const count = await this.prisma.customerAddress.count({
        where: { customerId },
      });
      if (count === 0) isDefault = true;
    }

    return this.prisma.customerAddress.create({
      data: {
        customerId,
        title: dto.title,
        fullName: dto.fullName,
        phone: dto.phone,
        address: dto.address,
        city: dto.city,
        district: dto.district,
        ...(dto.postalCode !== undefined ? { postalCode: dto.postalCode } : {}),
        ...(dto.type !== undefined ? { type: dto.type } : {}),
        isDefault,
      },
    });
  }

  async updateAddress(
    customerId: string,
    addressId: string,
    dto: UpdateCustomerAddressDto,
  ) {
    // Sahiplik doğrulaması
    const address = await this.prisma.customerAddress.findFirst({
      where: { id: addressId, customerId },
    });

    if (!address) throw new NotFoundException('Adres bulunamadı');

    if (dto.isDefault) {
      await this.prisma.customerAddress.updateMany({
        where: { customerId, id: { not: addressId } },
        data: { isDefault: false },
      });
    }

    // Yalnızca izin verilen adres alanları güncellenir; id ve customerId asla atanamaz
    const updateData: Prisma.CustomerAddressUpdateInput = {
      ...(dto.title !== undefined ? { title: dto.title } : {}),
      ...(dto.fullName !== undefined ? { fullName: dto.fullName } : {}),
      ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
      ...(dto.address !== undefined ? { address: dto.address } : {}),
      ...(dto.city !== undefined ? { city: dto.city } : {}),
      ...(dto.district !== undefined ? { district: dto.district } : {}),
      ...(dto.postalCode !== undefined ? { postalCode: dto.postalCode } : {}),
      ...(dto.isDefault !== undefined ? { isDefault: dto.isDefault } : {}),
      ...(dto.type !== undefined ? { type: dto.type } : {}),
    };

    return this.prisma.customerAddress.update({
      where: { id: addressId },
      data: updateData,
    });
  }

  async deleteAddress(customerId: string, addressId: string) {
    const address = await this.prisma.customerAddress.findFirst({
      where: { id: addressId, customerId },
    });

    if (!address) throw new NotFoundException('Adres bulunamadı');

    await this.prisma.customerAddress.delete({
      where: { id: addressId },
    });

    // If we deleted the default address, make the most recently created one default
    if (address.isDefault) {
      const nextAddress = await this.prisma.customerAddress.findFirst({
        where: { customerId },
        orderBy: { createdAt: 'desc' },
      });

      if (nextAddress) {
        await this.prisma.customerAddress.update({
          where: { id: nextAddress.id },
          data: { isDefault: true },
        });
      }
    }

    return { success: true };
  }

  async setDefaultAddress(customerId: string, addressId: string) {
    const address = await this.prisma.customerAddress.findFirst({
      where: { id: addressId, customerId },
    });

    if (!address) throw new NotFoundException('Adres bulunamadı');

    await this.prisma.customerAddress.updateMany({
      where: { customerId },
      data: { isDefault: false },
    });

    return this.prisma.customerAddress.update({
      where: { id: addressId },
      data: { isDefault: true },
    });
  }

  // ========== CART & CHECKOUT ==========

  async getShippingInfo() {
    const shippingSettings = await this.getCurrentShippingSettings();
    return {
      freeShippingThreshold: shippingSettings.freeThreshold,
      shippingCost: shippingSettings.standardCost,
    };
  }

  /**
   * Sepet hesaplama — listeleme ve ürün detayı ile birebir aynı
   * `calculateStorefrontPrice` fonksiyonunu (kampanya + aktif fiyat listeleri,
   * indirimler üst üste binmeden, <= 0 tanımsız kuralıyla) kullanır.
   */
  async calculateCart(
    items: CartItemDto[],
    couponCode?: string,
    customerGroupId?: string | null,
    customerId?: string,
    options?: {
      throwOnCouponError?: boolean;
      shippingSettings?: ShippingSettings;
    },
  ) {
    let subtotalCents = 0;
    const cartItems: any[] = [];
    const [campaigns, activePriceLists] = await Promise.all([
      this.campaignsService.getActiveCampaigns(),
      this.getActivePriceLists(customerGroupId),
    ]);

    for (const item of items) {
      const variant = await this.prisma.variant.findFirst({
        where: { id: item.variantId, product: NOT_DELETED },
        select: {
          id: true,
          size: true,
          color: true,
          stock: true,
          price: true,
          isActive: true,
          product: {
            select: {
              id: true,
              name: true,
              slug: true,
              images: true,
              basePrice: true,
              salePrice: true,
              categoryId: true,
              isActive: true,
            },
          },
        },
      });

      if (!variant) {
        throw new BadRequestException(`Ürün bulunamadı: ${item.variantId}`);
      }

      if (variant.isActive === false || variant.product.isActive === false) {
        throw new BadRequestException(
          `Ürün şu an satışta değil: ${variant.product.name}`,
        );
      }

      if (variant.stock < item.quantity) {
        throw new BadRequestException(
          `Yetersiz stok: ${variant.product.name} (${variant.size}/${variant.color})`,
        );
      }

      const pricing = calculateStorefrontPrice(
        variant.product,
        campaigns,
        activePriceLists,
        variant.price,
      );
      const price = pricing.finalPrice;
      const itemTotalCents = toCents(price) * item.quantity;
      const itemTotal = fromCents(itemTotalCents);
      subtotalCents += itemTotalCents;

      const publicCartProduct = {
        id: variant.product.id,
        name: variant.product.name,
        slug: variant.product.slug,
        images: variant.product.images,
        basePrice: variant.product.basePrice,
        salePrice: variant.product.salePrice,
        categoryId: variant.product.categoryId,
      };

      cartItems.push({
        variantId: variant.id,
        product: publicCartProduct,
        variant: { size: variant.size, color: variant.color },
        quantity: item.quantity,
        unitPrice: price,
        total: itemTotal,
      });
    }

    const subtotal = fromCents(subtotalCents);

    // Kupon veya kodlu kampanya indirimi
    let discountCents = 0;
    let couponInfo: any = null;
    let couponError: string | null = null;

    if (couponCode && couponCode.trim()) {
      try {
        const validation = await this.campaignsService.validateCoupon({
          code: couponCode,
          cartTotal: subtotal,
          ...(customerId ? { customerId } : {}),
          items: cartItems.map((ci) => ({
            productId: ci.product.id,
            categoryId: ci.product.categoryId ?? null,
            total: ci.total,
          })),
        });
        discountCents = Math.max(
          0,
          Math.min(toCents(Number(validation.discount ?? 0)), subtotalCents),
        );
        if (discountCents > 0) {
          couponInfo = validation.coupon;
        }
      } catch (error) {
        const message = this.extractCouponErrorMessage(error);
        if (options?.throwOnCouponError) {
          throw new BadRequestException(message);
        }
        couponError = message;
      }
    }

    const discount = fromCents(discountCents);
    // Ücretsiz kargo eşiği indirim sonrası ürün ara toplamı (subtotal - discount) üzerinden hesaplanır
    const shippingSettings =
      options?.shippingSettings ?? (await this.getCurrentShippingSettings());
    const discountedSubtotalCents = Math.max(0, subtotalCents - discountCents);
    const thresholdCents = toCents(shippingSettings.freeThreshold);
    const shippingCost =
      discountedSubtotalCents >= thresholdCents
        ? 0
        : shippingSettings.standardCost;
    const total = fromCents(
      Math.max(0, discountedSubtotalCents + toCents(shippingCost)),
    );

    return {
      items: cartItems,
      subtotal,
      discount,
      coupon: couponInfo,
      couponError,
      shippingCost,
      total,
      freeShippingThreshold: shippingSettings.freeThreshold,
      remainingForFreeShipping: fromCents(
        Math.max(0, thresholdCents - discountedSubtotalCents),
      ),
    };
  }

  /**
   * Sepet + kargo + KDV hesabını tek yerde üretir.
   * Hem checkout hem de POST /store/legal/checkout-preview tarafından ortak kullanılır (DRY).
   */
  async calculateCheckoutPricing(params: {
    items: CartItemDto[];
    couponCode?: string;
    customerId?: string;
    customerGroupId?: string | null;
    throwOnCouponError?: boolean;
  }) {
    const effectiveGroupId = await this.resolveCustomerGroupId(
      params.customerId,
      params.customerGroupId,
    );
    const shippingSettings = await this.getCurrentShippingSettings();

    const cart = await this.calculateCart(
      params.items,
      params.couponCode,
      effectiveGroupId,
      params.customerId,
      {
        throwOnCouponError: params.throwOnCouponError,
        shippingSettings,
      },
    );

    const currentTaxRate = await this.getCurrentTaxRate();

    // KDV anlık görüntüsü: ürün satırları + kargo KDV'si
    // İnvariant: sum(line.taxAmount) + shippingTaxAmount === order.taxAmount
    const vatAllocation = allocateOrderVat(
      cart.items.map((item) => ({ lineTotalCents: toCents(item.total) })),
      toCents(cart.discount),
      currentTaxRate,
    );
    const shippingTaxRate = shippingSettings.taxRate;
    const shippingTaxCents = computeInclusiveVat(
      toCents(cart.shippingCost),
      shippingTaxRate,
    );
    const shippingTaxAmount = fromCents(shippingTaxCents);
    const totalOrderTaxAmount = fromCents(
      vatAllocation.orderTaxCents + shippingTaxCents,
    );

    return {
      cart,
      shippingSettings,
      vatAllocation,
      shippingTaxRate,
      shippingTaxAmount,
      totalOrderTaxAmount,
    };
  }

  private extractCouponErrorMessage(error: unknown): string {
    if (error && typeof error === 'object' && 'getResponse' in error) {
      const response = (error as { getResponse: () => unknown }).getResponse();
      if (typeof response === 'string' && response.trim()) {
        return response;
      }
      if (response && typeof response === 'object' && 'message' in response) {
        const msg = (response as { message?: string | string[] }).message;
        if (Array.isArray(msg) && msg[0]) {
          return String(msg[0]);
        }
        if (typeof msg === 'string' && msg.trim()) {
          return msg;
        }
      }
    }
    if (error instanceof Error && error.message.trim()) {
      return error.message;
    }
    return 'Kupon doğrulanamadı';
  }

  private validateAndNormalizeIdempotencyKey(
    rawKey?: string | string[],
  ): string | null {
    if (rawKey === undefined || rawKey === null) {
      return null;
    }
    if (Array.isArray(rawKey)) {
      throw new BadRequestException('Geçersiz Idempotency-Key başlığı');
    }
    const trimmed = rawKey.trim();
    if (!trimmed) {
      return null;
    }
    if (
      trimmed.length > IDEMPOTENCY_KEY_MAX_LENGTH ||
      !IDEMPOTENCY_KEY_UUID_REGEX.test(trimmed)
    ) {
      throw new BadRequestException('Geçersiz Idempotency-Key formatı');
    }
    return trimmed.toLowerCase();
  }

  private buildCheckoutIdempotencyRedisKey(
    normalizedKey: string,
    checkoutDto: CheckoutDto,
    customerId?: string,
  ): string | null {
    if (customerId) {
      return `checkout:idempotency:customer:${customerId}:${normalizedKey}`;
    }

    const guestIdentity = normalizeGuestIdentity(
      checkoutDto.shippingAddress?.email,
      checkoutDto.shippingAddress?.phone,
    );
    if (guestIdentity.email) {
      return `checkout:idempotency:guest:${guestIdentity.email}:${normalizedKey}`;
    }
    if (guestIdentity.phone) {
      return `checkout:idempotency:guest-phone:${guestIdentity.phone}:${normalizedKey}`;
    }
    return null;
  }

  private isRedisAvailableForIdempotency(): boolean {
    if (!this.redisService) {
      return false;
    }
    if (typeof this.redisService.isAvailable === 'function') {
      return this.redisService.isAvailable();
    }
    return true;
  }

  private validateCheckoutLegalConsent(
    legalConsent: CheckoutDto['legalConsent'] | undefined,
  ): void {
    if (
      !legalConsent ||
      typeof legalConsent !== 'object' ||
      legalConsent.preInformationAccepted !== true ||
      legalConsent.distanceSalesAccepted !== true
    ) {
      throw new BadRequestException(
        'Ön bilgilendirme formu ve mesafeli satış sözleşmesini onaylamalısınız.',
      );
    }

    if (
      typeof legalConsent.version !== 'string' ||
      legalConsent.version.trim() === ''
    ) {
      throw new BadRequestException('Sözleşme sürümü zorunludur.');
    }

    if (legalConsent.version.trim() !== LEGAL_CONTRACTS_VERSION) {
      throw new ConflictException({
        code: 'LEGAL_VERSION_CHANGED',
        message: 'Sözleşme metinleri güncellendi, lütfen yeniden onaylayın.',
      });
    }
  }

  /**
   * Checkout (sipariş oluştur)
   */
  async checkout(
    checkoutDto: CheckoutDto,
    customerId?: string,
    customerGroupId?: string | null,
    rawIdempotencyKey?: string | string[],
    clientIp?: string,
  ): Promise<CheckoutResponse> {
    const companyInfo = await this.getCurrentCompanyInfo();
    this.ensureCompanyInfoComplete(companyInfo);

    this.validateCheckoutLegalConsent(checkoutDto.legalConsent);

    const normalizedIdempotencyKey =
      this.validateAndNormalizeIdempotencyKey(rawIdempotencyKey);
    const idempotencyRedisKey = normalizedIdempotencyKey
      ? this.buildCheckoutIdempotencyRedisKey(
          normalizedIdempotencyKey,
          checkoutDto,
          customerId,
        )
      : null;

    let lockAcquired = false;

    if (idempotencyRedisKey) {
      if (!this.isRedisAvailableForIdempotency()) {
        this.logger.warn(
          'Redis erişilemez olduğu için checkout idempotency kontrolü atlandı',
        );
      } else {
        let existingRaw: string | null | undefined;
        let redisFailed = false;

        try {
          const inProgressPayload = JSON.stringify({
            status: 'IN_PROGRESS',
            startedAt: new Date().toISOString(),
          });
          lockAcquired = await this.redisService!.setIfNotExists(
            idempotencyRedisKey,
            inProgressPayload,
            CHECKOUT_IDEMPOTENCY_LOCK_TTL_SECONDS,
          );

          if (!lockAcquired) {
            existingRaw = await this.redisService!.get(idempotencyRedisKey);
            if (existingRaw === null) {
              // Kilit tam arada düştüyse bir kez daha atomik kilitlemeyi dene
              lockAcquired = await this.redisService!.setIfNotExists(
                idempotencyRedisKey,
                inProgressPayload,
                CHECKOUT_IDEMPOTENCY_LOCK_TTL_SECONDS,
              );
              if (!lockAcquired) {
                existingRaw = await this.redisService!.get(idempotencyRedisKey);
              }
            }
          }
        } catch (redisError: unknown) {
          redisFailed = true;
          lockAcquired = false;
          this.logger.warn(
            `Redis hatası nedeniyle checkout idempotency kontrolü atlandı: ${redisError instanceof Error ? redisError.message : String(redisError)}`,
          );
        }

        if (!redisFailed && !lockAcquired) {
          let parsed: { status?: string; response?: CheckoutResponse } | null =
            null;
          if (existingRaw) {
            try {
              parsed = JSON.parse(existingRaw) as {
                status?: string;
                response?: CheckoutResponse;
              };
            } catch {
              parsed = null;
            }
          }

          if (parsed?.status === 'COMPLETED' && parsed.response) {
            return parsed.response;
          }

          throw new ConflictException({
            message:
              'Sipariş işleminiz devam ediyor. Lütfen birkaç saniye bekleyin.',
            code: 'CHECKOUT_IN_PROGRESS',
          });
        }
      }
    }

    try {
      const result = await this.executeCheckoutCore(
        checkoutDto,
        companyInfo,
        customerId,
        customerGroupId,
        clientIp,
      );

      if (lockAcquired && idempotencyRedisKey && this.redisService) {
        const completedPayload = JSON.stringify({
          status: 'COMPLETED',
          response: result,
        });
        try {
          await this.redisService.set(
            idempotencyRedisKey,
            completedPayload,
            CHECKOUT_IDEMPOTENCY_TTL_SECONDS,
          );
        } catch {
          try {
            await this.redisService.set(
              idempotencyRedisKey,
              completedPayload,
              CHECKOUT_IDEMPOTENCY_TTL_SECONDS,
            );
          } catch (retryError: unknown) {
            this.logger.error(
              `Checkout idempotency yanıtı yeniden denemeye rağmen Redis'e yazılamadı: ${retryError instanceof Error ? retryError.message : String(retryError)}`,
            );
          }
        }
      }

      return result;
    } catch (error) {
      if (lockAcquired && idempotencyRedisKey && this.redisService) {
        try {
          await this.redisService.del(idempotencyRedisKey);
        } catch (redisError: unknown) {
          this.logger.warn(
            `Checkout idempotency kilidi temizlenemedi: ${redisError instanceof Error ? redisError.message : String(redisError)}`,
          );
        }
      }
      throw error;
    }
  }

  private async executeCheckoutCore(
    checkoutDto: CheckoutDto,
    companyInfo: CompanyInfo,
    customerId?: string,
    customerGroupId?: string | null,
    clientIp?: string,
  ): Promise<CheckoutResponse> {
    if (!OFFLINE_CHECKOUT_PAYMENT_METHODS.has(checkoutDto.paymentMethod)) {
      const paymentConfig = await this.paymentService?.getPaymentConfig();
      if (!paymentConfig?.cardPaymentEnabled) {
        throw new BadRequestException('Kartla ödeme şu anda kullanılamıyor');
      }
    }

    if (
      checkoutDto.paymentMethod === PaymentMethod.CREDIT_CARD &&
      !normalizeTurkishMobilePhone(checkoutDto.shippingAddress.phone)
    ) {
      throw new BadRequestException(
        'Kartla ödeme için geçerli bir cep telefonu numarası gerekli (05XX XXX XX XX)',
      );
    }

    const effectiveGroupId = await this.resolveCustomerGroupId(
      customerId,
      customerGroupId,
    );

    // Misafir müşteriler için yalnızca misafir (şifresiz/girişsiz) müşteri kaydını bul;
    // kayıtlı (password veya googleId sahibi) hesaplara asla misafir siparişi bağlama.
    const guestIdentity = !customerId
      ? normalizeGuestIdentity(
          checkoutDto.shippingAddress.email,
          checkoutDto.shippingAddress.phone,
        )
      : null;

    let resolvedCustomerIdForCart = customerId;
    if (
      !resolvedCustomerIdForCart &&
      guestIdentity &&
      this.prisma.customer?.findFirst
    ) {
      const contactFilters: Prisma.CustomerWhereInput[] = [];
      if (guestIdentity.phone) {
        contactFilters.push({ phone: guestIdentity.phone });
      }
      if (guestIdentity.email) {
        contactFilters.push({ email: guestIdentity.email });
      }
      if (contactFilters.length > 0) {
        const existingGuest = await this.prisma.customer.findFirst({
          where: {
            password: null,
            googleId: null,
            OR: contactFilters,
          },
          select: { id: true },
        });
        if (existingGuest?.id) {
          resolvedCustomerIdForCart = existingGuest.id;
        }
      }
    }

    const pricing = await this.calculateCheckoutPricing({
      items: checkoutDto.items,
      couponCode: checkoutDto.couponCode,
      customerId: resolvedCustomerIdForCart,
      customerGroupId: effectiveGroupId,
      throwOnCouponError: true,
    });

    const {
      cart,
      vatAllocation,
      shippingTaxRate,
      shippingTaxAmount,
      totalOrderTaxAmount,
    } = pricing;

    if (
      checkoutDto.expectedTotal !== undefined &&
      Math.abs(Number(cart.total) - checkoutDto.expectedTotal) >
        CHECKOUT_TOTAL_TOLERANCE
    ) {
      throw new ConflictException({
        message: 'Sepet tutarı değişti. Lütfen güncel tutarı kontrol edin.',
        code: 'PRICE_CHANGED',
        currentTotal: Number(cart.total),
      });
    }

    const variantQuantities = this.getCartVariantQuantities(checkoutDto.items);

    // Kupon kodu yalnızca fiili indirim > 0 olduğunda siparişe kaydedilir ve kullanım sayılır
    const appliedCouponCode =
      cart.discount > 0 && cart.coupon?.code ? cart.coupon.code : null;

    // Sipariş numarası
    const { order, contractSnapshot: frozenContractSnapshot } =
      await this.prisma.$transaction(async (tx) => {
        // Kilit sırası: misafir kimlik kilidi → kupon FOR UPDATE kilidi → stok düşümü.
        // Aynı misafir kimliğiyle eşzamanlı ilk siparişleri sıraya sokarak tek misafir kaydı kullanılmasını sağlar.
        if (
          !customerId &&
          guestIdentity &&
          (guestIdentity.email || guestIdentity.phone)
        ) {
          const txWithRaw = tx as Prisma.TransactionClient;
          if (typeof txWithRaw.$executeRaw === 'function') {
            await txWithRaw.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${guestIdentity.lockKey}))`;
          }
        }

        const orderNumber = await this.generateUniqueOrderNumber(tx);
        const barcodeValue = await this.generateUniqueBarcodeValue(tx);

        // Müşteri bul veya oluştur (misafir siparişleri yalnızca misafir kayda bağlanır)
        let customer;

        if (customerId) {
          customer = await tx.customer.findUnique({
            where: { id: customerId },
          });
        } else if (guestIdentity) {
          if (guestIdentity.phone) {
            customer = await tx.customer.findFirst({
              where: {
                phone: guestIdentity.phone,
                password: null,
                googleId: null,
              },
            });
          }

          if (!customer && guestIdentity.email) {
            customer = await tx.customer.findFirst({
              where: {
                email: guestIdentity.email,
                password: null,
                googleId: null,
              },
            });
          }
        }

        if (!customer) {
          const [firstName, ...lastNameParts] =
            checkoutDto.shippingAddress.fullName.split(' ');
          customer = await tx.customer.create({
            data: {
              firstName,
              lastName: lastNameParts.join(' ') || '',
              phone: guestIdentity
                ? guestIdentity.phone
                : checkoutDto.shippingAddress.phone,
              email: guestIdentity
                ? guestIdentity.email
                : checkoutDto.shippingAddress.email,
              address: checkoutDto.shippingAddress.address,
              city: checkoutDto.shippingAddress.city,
              district: checkoutDto.shippingAddress.district,
            },
          });
        }

        // Kupon kullanımını transaction içinde atomik olarak artır ve geçerliliği yeniden doğrula
        if (appliedCouponCode) {
          await this.campaignsService.useCoupon(
            appliedCouponCode,
            tx,
            customer.id,
          );
        }

        // Kapıda ödeme (CASH) hariç ödenmemiş online siparişler için stok rezervasyon süresi
        const reservationExpiresAt =
          checkoutDto.paymentMethod !== PaymentMethod.CASH
            ? new Date(
                Date.now() + this.getOrderReservationHours() * 60 * 60 * 1000,
              )
            : null;

        const legalConsentAcceptedAt = new Date();
        const contractSnapshot =
          this.getLegalDocumentBuilder().buildFrozenOrderContractSnapshot({
            version: LEGAL_CONTRACTS_VERSION,
            acceptedAt: legalConsentAcceptedAt,
            orderNumber,
            companyInfo,
            shippingAddress: checkoutDto.shippingAddress,
            customerEmail: customer?.email ?? null,
            items: cart.items,
            subtotal: cart.subtotal,
            discountAmount: cart.discount,
            shippingCost: cart.shippingCost,
            totalAmount: cart.total,
            taxAmount: totalOrderTaxAmount,
            paymentMethod: checkoutDto.paymentMethod,
          });

        // Sipariş oluştur
        const order = await tx.order.create({
          data: {
            orderNumber,
            barcodeValue,
            customerId: customer.id,
            subtotal: cart.subtotal,
            discountAmount: cart.discount,
            shippingCost: cart.shippingCost,
            shippingTaxRate,
            shippingTaxAmount,
            totalAmount: cart.total,
            taxRate: vatAllocation.taxRate,
            taxAmount: totalOrderTaxAmount,
            ...(reservationExpiresAt ? { reservationExpiresAt } : {}),
            couponCode: appliedCouponCode,
            shippingAddress: checkoutDto.shippingAddress as any,
            notes: checkoutDto.notes,
            legalConsentVersion: LEGAL_CONTRACTS_VERSION,
            legalConsentAcceptedAt,
            legalConsentIp: clientIp?.trim() || null,
            contractSnapshot:
              contractSnapshot as unknown as Prisma.InputJsonValue,
            source: OrderSource.ONLINE,
            status: OrderStatus.PENDING,
            paymentStatus: PaymentStatus.PENDING,
            payments: {
              create: {
                amount: cart.total,
                method: checkoutDto.paymentMethod,
                kind: PaymentKind.CHARGE,
                status: PaymentStatus.PENDING,
              },
            },
            items: {
              create: cart.items.map((item, idx) => ({
                variantId: item.variantId,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                total: item.total,
                taxRate: vatAllocation.lines[idx].taxRate,
                taxAmount: vatAllocation.lines[idx].taxAmount,
              })),
            },
          },
          include: {
            items: true,
            customer: {
              select: { firstName: true, lastName: true, phone: true },
            },
          },
        });

        // Stokları düşür
        for (const [variantId, quantity] of variantQuantities.entries()) {
          const stockUpdate = await tx.variant.updateMany({
            where: {
              id: variantId,
              isActive: true,
              stock: { gte: quantity },
              product: {
                ...NOT_DELETED,
                isActive: true,
              },
            },
            data: { stock: { decrement: quantity } },
          });

          if (stockUpdate.count !== 1) {
            throw new BadRequestException(
              `Yetersiz stok veya ürün satışta değil: ${variantId}`,
            );
          }
        }

        return { order, contractSnapshot };
      });

    this.logger.log(`Yeni online sipariş: ${order.orderNumber}`);

    // Kart siparişlerinde onay e-postası checkout'ta değil, ödeme doğrulandığında (PaymentService) gider
    if (checkoutDto.paymentMethod !== PaymentMethod.CREDIT_CARD) {
      try {
        const shippingAddr = checkoutDto.shippingAddress;
        if (shippingAddr.email) {
          await this.emailService.sendOrderConfirmation(shippingAddr.email, {
            orderId: order.id,
            orderNumber: order.orderNumber,
            customerName: shippingAddr.fullName,
            items: cart.items.map((item) => ({
              name: item.product.name,
              quantity: item.quantity,
              price: Number(item.total),
            })),
            totalAmount: Number(cart.total),
            shippingAddress: `${shippingAddr.address}, ${shippingAddr.district}/${shippingAddr.city}`,
            companyInfo,
            contractDocuments: frozenContractSnapshot.documents,
          });
        }
      } catch (emailError: any) {
        this.logger.warn(`Email gönderilemedi: ${emailError.message}`);
      }
    }

    return {
      success: true,
      order: {
        id: order.id,
        orderNumber: order.orderNumber,
        totalAmount: order.totalAmount,
        status: order.status,
        reservationExpiresAt: order.reservationExpiresAt ?? null,
      },
      message: 'Siparişiniz başarıyla oluşturuldu',
    };
  }

  /**
   * Müşteri siparişlerini getir
   */
  async getCustomerOrders(customerId: string) {
    const orders = await this.prisma.order.findMany({
      where: { customerId },
      select: STOREFRONT_CUSTOMER_ORDER_SELECT,
      orderBy: { createdAt: 'desc' },
    });

    const returnSummaries = await this.returnsService.getOrderReturnSummaries(
      orders.map((order) => order.id),
    );

    return orders.map((order) =>
      toStorefrontCustomerOrder(order, returnSummaries.get(order.id)),
    );
  }

  /**
   * Müşteri sipariş ödeme durumunu getir (id veya orderNumber, sahiplik kontrollü)
   */
  async getOrderPaymentStatus(
    customerId: string,
    orderId: string,
  ): Promise<StorefrontOrderPaymentStatus> {
    const order = await this.prisma.order.findFirst({
      where: {
        customerId,
        OR: [{ id: orderId }, { orderNumber: orderId }],
      },
      select: STOREFRONT_ORDER_PAYMENT_STATUS_SELECT,
    });

    if (!order) {
      throw new NotFoundException('Sipariş bulunamadı');
    }

    return toStorefrontOrderPaymentStatus(order);
  }

  /**
   * Müşteri siparişine ait mesafeli satış sözleşmesi anlık görüntüsünü getir (sahiplik kontrollü)
   */
  async getOrderContract(customerId: string, orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: {
        customerId,
        OR: [{ id: orderId }, { orderNumber: orderId }],
      },
      select: {
        orderNumber: true,
        createdAt: true,
        contractSnapshot: true,
      },
    });

    if (!order) {
      throw new NotFoundException('Sipariş bulunamadı');
    }

    const frozen = parseFrozenContractSnapshot(order.contractSnapshot);
    if (!frozen) {
      throw new NotFoundException('Bu sipariş için sözleşme kaydı yok.');
    }

    return {
      orderNumber: order.orderNumber,
      createdAt: order.createdAt,
      version: frozen.version,
      acceptedAt: frozen.acceptedAt,
      documents: frozen.documents,
    };
  }

  /**
   * Sipariş takibi
   */
  async trackOrder(orderNumber: string, phone: string) {
    const order = await this.prisma.order.findFirst({
      where: {
        orderNumber,
        customer: { phone },
      },
      select: STOREFRONT_TRACK_ORDER_SELECT,
    });

    if (!order) {
      throw new NotFoundException('Sipariş bulunamadı');
    }

    const returnInfo = await this.returnsService.getOrderReturnSummary(
      order.id,
    );
    return toTrackedOrder(order, returnInfo);
  }

  async createReturn(
    customerId: string,
    orderId: string,
    body: CreateCustomerReturnDto,
  ): Promise<HydratedReturn> {
    return this.returnsService.createCustomerReturn(customerId, orderId, body);
  }

  private async resolveEligibleOrderInvoice(
    customerId: string,
    orderId: string,
  ) {
    const order = await this.prisma.order.findFirst({
      where: {
        customerId,
        OR: [{ id: orderId }, { orderNumber: orderId }],
      },
      include: { invoice: true },
    });

    if (!order) {
      throw new NotFoundException('Sipariş bulunamadı');
    }

    const isEligibleStatus =
      order.status === OrderStatus.DELIVERED ||
      order.status === OrderStatus.COMPLETED;
    if (!isEligibleStatus || order.paymentStatus !== PaymentStatus.COMPLETED) {
      throw new BadRequestException(
        'Fatura yalnızca ödemesi tamamlanmış ve teslim edilmiş/tamamlanmış siparişler için oluşturulabilir',
      );
    }

    const invoice =
      order.invoice ||
      (await this.invoicesService.create({ orderId: order.id }));
    const pdfPath = await this.invoicesService.getPdfPath(invoice.id);

    return { order, invoice, pdfPath };
  }

  async getOrderInvoice(customerId: string, orderId: string) {
    const { order, pdfPath } = await this.resolveEligibleOrderInvoice(
      customerId,
      orderId,
    );

    if (!pdfPath) {
      return {
        success: false,
        downloadPath: null,
        message: 'Fatura PDF dosyası oluşturulamadı.',
      };
    }

    return {
      success: true,
      downloadPath: `/store/orders/${order.id}/invoice/pdf`,
    };
  }

  async getOrderInvoicePdf(customerId: string, orderId: string) {
    const { order, pdfPath } = await this.resolveEligibleOrderInvoice(
      customerId,
      orderId,
    );

    if (!pdfPath) {
      throw new NotFoundException('Fatura PDF dosyası bulunamadı');
    }

    const safeOrderNumber = sanitizePdfFilenameSegment(
      order.orderNumber || order.id,
    );

    return {
      filePath: pdfPath,
      filename: `fatura-${safeOrderNumber}.pdf`,
    };
  }

  private getCartVariantQuantities(items: CartItemDto[]): Map<string, number> {
    const quantities = new Map<string, number>();
    for (const item of items) {
      quantities.set(
        item.variantId,
        (quantities.get(item.variantId) || 0) + item.quantity,
      );
    }

    return quantities;
  }

  private async generateUniqueOrderNumber(
    client: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<string> {
    let orderNumber: string;
    let exists = true;

    while (exists) {
      orderNumber = generateOrderNumber();
      const existing = await client.order.findUnique({
        where: { orderNumber },
      });
      exists = !!existing;
    }

    return orderNumber!;
  }

  private async generateUniqueBarcodeValue(
    client: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<string> {
    let barcodeValue: string;
    let exists = true;

    while (exists) {
      barcodeValue = generateOrderBarcodeValue();
      const existing = await client.order.findUnique({
        where: { barcodeValue },
      });
      exists = !!existing;
    }

    return barcodeValue!;
  }
}
