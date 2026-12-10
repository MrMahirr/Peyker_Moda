import {
  BadRequestException,
  ConflictException,
  HttpStatus,
  NotFoundException,
  UnauthorizedException,
  UnprocessableEntityException,
  ValidationPipe,
} from '@nestjs/common';
import { of, firstValueFrom } from 'rxjs';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { PassThrough } from 'stream';
import type { Response } from 'express';
import {
  OrderStatus,
  PaymentAttemptStatus,
  PaymentKind,
  PaymentMethod,
  PaymentStatus,
  Prisma,
} from '@prisma/client';
import {
  ORDER_RESERVATION_HOURS,
  StorefrontService,
  normalizeGuestIdentity,
} from './storefront.service';
import {
  DEFAULT_SHIPPING_FREE_THRESHOLD,
  DEFAULT_SHIPPING_STANDARD_COST,
  DEFAULT_SHIPPING_TAX_RATE,
  ShippingSettingsService,
} from '../settings/shipping-settings.service';
import {
  CompanyInfoService,
  buildCompanyInfo,
} from '../settings/company-info.service';
import { StorefrontController } from './storefront.controller';
import { StorefrontAuthController } from './auth/storefront-auth.controller';
import { CustomerAuthService } from './auth/customer-auth.service';
import { CUSTOMER_LOGIN_INVALID_MESSAGE } from './auth/customer-auth.constants';
import { CustomerJwtStrategy } from './strategies/customer-jwt.strategy';
import {
  CUSTOMER_AUTH_SELECT,
  STOREFRONT_CUSTOMER_ORDER_SELECT,
  STOREFRONT_ORDER_PAYMENT_STATUS_SELECT,
  STOREFRONT_PRODUCT_DETAIL_SELECT,
  STOREFRONT_PRODUCT_PRICE_RANGE_SELECT,
  canRetryOrderPayment,
  resolveOrderPaymentState,
} from './storefront.mappers';
import {
  CheckoutDto,
  CreateCustomerAddressDto,
  CustomerLoginDto,
  CustomerRegisterDto,
  UpdateCartDto,
  UpdateCustomerAddressDto,
  UpdateCustomerProfileDto,
} from './dto';
import {
  CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS,
  CUSTOMER_ADDRESS_MAX_LENGTHS,
  GOOGLE_ACCOUNT_ALREADY_LINKED_MESSAGE,
  GOOGLE_EMAIL_LINKED_TO_OTHER_ACCOUNT_MESSAGE,
  MAX_CART_LINE_QUANTITY,
  MAX_CART_LINES,
  PRODUCT_PRICE_RANGE_CACHE_TTL_MS,
  PROFILE_PHONE_UPDATE_ERROR_MESSAGE,
  REGISTER_FAILED_MESSAGE,
} from './storefront.constants';
import {
  TURNSTILE_ACTION_CHECKOUT,
  TURNSTILE_OPTIONS_KEY,
  TurnstileGuard,
} from '../../common/turnstile';
import { OptionalCustomerJwtAuthGuard } from '../../common/guards';
import { PaymentSessionTokenService } from '../payment/payment-session-token.service';
import { CustomerOrPaymentSessionGuard } from './guards/customer-or-payment-session.guard';
import { LegalPreviewDto } from '../legal/dto/legal-preview.dto';
import { TransformInterceptor } from '../../common/interceptors/transform.interceptor';
import { PrismaService } from '../../prisma/prisma.service';
import { CampaignsService } from '../campaigns/campaigns.service';
import { PriceListsService } from '../price-lists/price-lists.service';
import { TaxSettingsService } from '../settings/tax-settings.service';
import {
  PriceListAdjustmentType,
  PriceListEffectiveStatus,
  PriceListScopeType,
} from '../price-lists/price-lists.types';
import { PaymentService } from '../payment/payment.service';
import { RedisService } from '../../redis/redis.service';
import { LEGAL_CONTRACTS_VERSION } from '../../common/constants/legal.constants';

const VALID_LEGAL_CONSENT = {
  version: LEGAL_CONTRACTS_VERSION,
  preInformationAccepted: true,
  distanceSalesAccepted: true,
};

describe('StorefrontService - listing/detail/cart/checkout pricing, group price lists & card guard', () => {
  let service: StorefrontService;
  let authService: CustomerAuthService;
  let tx: {
    order: { findUnique: jest.Mock; create: jest.Mock };
    customer: {
      findUnique: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    variant: { updateMany: jest.Mock };
    $executeRaw: jest.Mock;
    $queryRaw: jest.Mock;
  };
  let prisma: {
    variant: { findFirst: jest.Mock; findMany: jest.Mock };
    product: {
      findMany: jest.Mock;
      count: jest.Mock;
      findFirst: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    orderItem: {
      groupBy: jest.Mock;
    };
    favorite: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
    };
    customer: {
      findUnique: jest.Mock;
      findFirst: jest.Mock;
      update: jest.Mock;
      create: jest.Mock;
    };
    customerSession: {
      findUnique: jest.Mock;
    };
    customerAddress: {
      count: jest.Mock;
      updateMany: jest.Mock;
      create: jest.Mock;
      findFirst: jest.Mock;
      update: jest.Mock;
    };
    order: { findFirst: jest.Mock; findMany: jest.Mock };
    invoice: { findUnique: jest.Mock };
    $transaction: jest.Mock;
  };
  let returnsService: {
    getOrderReturnSummaries: jest.Mock;
    getOrderReturnSummary: jest.Mock;
    createCustomerReturn: jest.Mock;
  };
  let jwtService: { sign: jest.Mock };
  let configService: { get: jest.Mock };
  let invoicesService: { create: jest.Mock; getPdfPath: jest.Mock };
  let taxSettingsService: { getTaxRate: jest.Mock };
  let shippingSettingsService: { getSettings: jest.Mock };
  let campaignsService: {
    getActiveCampaigns: jest.Mock;
    validateCoupon: jest.Mock;
    useCoupon: jest.Mock;
  };
  let priceListsService: {
    findAll: jest.Mock;
  };
  let paymentService: {
    getPaymentConfig: jest.Mock;
  };

  beforeEach(() => {
    tx = {
      order: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn(({ data }) =>
          Promise.resolve({
            id: 'ord-created-1',
            orderNumber: data.orderNumber,
            totalAmount: data.totalAmount,
            status: data.status,
            items: data.items.create,
          }),
        ),
      },
      customer: {
        findUnique: jest.fn().mockResolvedValue(null),
        findFirst: jest.fn().mockResolvedValue({ id: 'cust-1' }),
        create: jest.fn().mockResolvedValue({ id: 'cust-new' }),
        update: jest.fn(),
      },
      variant: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      $executeRaw: jest.fn().mockResolvedValue(1),
      $queryRaw: jest.fn().mockResolvedValue([]),
    };

    prisma = {
      variant: {
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
      },
      product: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(1),
        findFirst: jest.fn(),
        update: jest.fn().mockResolvedValue({}),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      orderItem: {
        groupBy: jest.fn().mockResolvedValue([]),
      },
      favorite: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn(),
      },
      customer: {
        findUnique: jest.fn().mockResolvedValue(null),
        findFirst: jest.fn().mockResolvedValue(null),
        update: jest.fn(),
        create: jest.fn(),
      },
      customerSession: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
      customerAddress: {
        count: jest.fn().mockResolvedValue(0),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        create: jest.fn(({ data }) =>
          Promise.resolve({ id: 'addr-1', ...data }),
        ),
        findFirst: jest.fn(),
        update: jest.fn(({ where, data }) =>
          Promise.resolve({ id: where.id, ...data }),
        ),
      },
      order: {
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
      },
      invoice: {
        findUnique: jest.fn(),
      },
      $transaction: jest.fn((cb: (client: typeof tx) => Promise<unknown>) =>
        cb(tx),
      ),
    };
    returnsService = {
      getOrderReturnSummaries: jest.fn().mockResolvedValue(new Map()),
      getOrderReturnSummary: jest.fn().mockResolvedValue(undefined),
      createCustomerReturn: jest.fn(),
    };
    jwtService = {
      sign: jest.fn().mockReturnValue('mock-jwt-token'),
    };
    configService = {
      get: jest.fn((key: string) =>
        key === 'app.googleClientId' ? 'test-google-client-id' : undefined,
      ),
    };
    invoicesService = {
      create: jest.fn(),
      getPdfPath: jest.fn(),
    };
    taxSettingsService = {
      getTaxRate: jest.fn().mockResolvedValue(20),
    };
    shippingSettingsService = {
      getSettings: jest.fn().mockResolvedValue({
        standardCost: DEFAULT_SHIPPING_STANDARD_COST,
        freeThreshold: DEFAULT_SHIPPING_FREE_THRESHOLD,
        taxRate: DEFAULT_SHIPPING_TAX_RATE,
      }),
    };
    campaignsService = {
      getActiveCampaigns: jest.fn().mockResolvedValue([]),
      validateCoupon: jest.fn(),
      useCoupon: jest.fn().mockResolvedValue(undefined),
    };
    priceListsService = {
      findAll: jest.fn().mockResolvedValue([]),
    };
    paymentService = {
      getPaymentConfig: jest.fn().mockReturnValue({ cardPaymentEnabled: true }),
    };

    const completeCompanyInfo = buildCompanyInfo({
      legalName: 'Peyker Moda Tekstil Ltd. Şti.',
      tradeName: 'Peyker Moda',
      mersisNo: '0123456789012345',
      taxOffice: 'Kadıköy Vergi Dairesi',
      taxNumber: '1234567890',
      tradeRegistryNo: '123456-5',
      address: 'Bağdat Cad. No:123',
      city: 'İstanbul',
      district: 'Kadıköy',
      postalCode: '34710',
      phone: '+90 216 555 00 00',
      email: 'info@peykermoda.com',
      kepAddress: '',
      returnAddress: '',
      customerServiceHours: 'Hafta içi 09:00–18:00',
      websiteUrl: 'https://peykermoda.com',
      cargoCompany: 'Yurtiçi Kargo',
      returnShippingPolicy:
        'Anlaşmalı kargo firmamız ile iade gönderimi ücretsizdir.',
    });
    const companyInfoService = {
      getCompanyInfo: jest.fn().mockResolvedValue(completeCompanyInfo),
      assertCompleteForOrders: jest.fn(),
    };

    service = new StorefrontService(
      prisma as unknown as PrismaService,
      campaignsService as unknown as CampaignsService,
      { sendOrderConfirmation: jest.fn().mockResolvedValue(undefined) } as any,
      jwtService as any,
      configService as any,
      {} as any,
      {} as any,
      invoicesService as any,
      returnsService as any,
      priceListsService as unknown as PriceListsService,
      {} as any,
      {
        sign: jest.fn((orderId: string) => `signed-ps:${orderId}`),
      } as unknown as PaymentSessionTokenService,
      paymentService as unknown as PaymentService,
      taxSettingsService as unknown as TaxSettingsService,
      undefined,
      shippingSettingsService as unknown as ShippingSettingsService,
      companyInfoService as unknown as CompanyInfoService,
    );

    authService = new CustomerAuthService(
      prisma as unknown as PrismaService,
      configService as any,
      {
        sendCustomerEmailVerification: jest.fn().mockResolvedValue(true),
        sendCustomerPasswordReset: jest.fn().mockResolvedValue(true),
        sendCustomerSecurityPasswordResetNotice: jest
          .fn()
          .mockResolvedValue(true),
      } as any,
      {
        createSession: jest.fn().mockResolvedValue({
          sessionId: 'sess-1',
          accessToken: 'mock-jwt-token',
          refreshToken: 'mock-refresh-token',
        }),
        hasCustomerPassword: jest.fn().mockResolvedValue(true),
        revokeAllForCustomer: jest.fn().mockResolvedValue(undefined),
        deleteAllForCustomer: jest.fn().mockResolvedValue(undefined),
      } as any,
      {
        createToken: jest.fn().mockResolvedValue({
          rawToken: 'verify-tok',
          expiresAt: new Date(Date.now() + 86400000),
        }),
        createTokenIfWithinLimit: jest.fn().mockResolvedValue({
          rawToken: 'verify-tok',
          expiresAt: new Date(Date.now() + 86400000),
        }),
        invalidateUnusedTokens: jest.fn().mockResolvedValue(undefined),
        deleteAllForCustomer: jest.fn().mockResolvedValue(undefined),
      } as any,
    );
  });

  const setupProductMocks = (product: {
    id: string;
    name: string;
    slug: string;
    basePrice: number;
    salePrice: number | null;
    categoryId: string;
    variantPrice?: number | null;
    variants?: Array<{ id: string; price: number | null; size?: string }>;
  }) => {
    const variantsList = product.variants
      ? product.variants.map((v, idx) => ({
          id: v.id,
          sku: `SKU-${idx + 1}`,
          size: v.size ?? 'M',
          color: 'Siyah',
          stock: 10,
          price: v.price,
        }))
      : [
          {
            id: 'var-1',
            sku: 'SKU-1',
            size: 'M',
            color: 'Siyah',
            stock: 10,
            price: product.variantPrice ?? null,
          },
        ];

    const dbProduct = {
      id: product.id,
      name: product.name,
      slug: product.slug,
      basePrice: product.basePrice,
      salePrice: product.salePrice,
      categoryId: product.categoryId,
      images: [],
      category: { id: product.categoryId, name: 'Elbise', slug: 'elbise' },
      variants: variantsList,
    };

    prisma.product.findMany.mockResolvedValueOnce([dbProduct]);
    prisma.product.count.mockResolvedValueOnce(1);

    prisma.product.findFirst.mockResolvedValueOnce({ ...dbProduct });
    prisma.product.findMany.mockResolvedValueOnce([]); // relatedProducts

    const mapVariantRow = (matched: (typeof variantsList)[number]) => ({
      id: matched.id,
      price: matched.price,
      stock: matched.stock,
      size: matched.size,
      color: matched.color,
      isActive: true,
      product: {
        id: product.id,
        name: product.name,
        slug: product.slug,
        images: [],
        basePrice: product.basePrice,
        salePrice: product.salePrice,
        categoryId: product.categoryId,
        isActive: true,
        deletedAt: null,
      },
    });

    prisma.variant.findFirst.mockImplementation(({ where }: any) => {
      const matched = variantsList.find((v) => v.id === where.id);
      if (!matched) return Promise.resolve(null);
      return Promise.resolve(mapVariantRow(matched));
    });

    prisma.variant.findMany.mockImplementation(({ where }: any) => {
      const ids: string[] = where?.id?.in ?? [];
      return Promise.resolve(
        variantsList.filter((v) => ids.includes(v.id)).map(mapVariantRow),
      );
    });
  };

  it('variant.price == basePrice (100) + sale 80 => 80 in listing, detail, variant, cart, and checkout', async () => {
    setupProductMocks({
      id: 'prod-1',
      name: 'Elbise',
      slug: 'elbise',
      basePrice: 100,
      salePrice: 80,
      categoryId: 'cat-1',
      variantPrice: 100,
    });

    const listing = await service.getProducts({});
    const detail = await service.getProductBySlug('elbise');
    const cart = await service.calculateCart([
      { variantId: 'var-1', quantity: 1 },
    ]);
    const checkoutRes = await service.checkout({
      items: [{ variantId: 'var-1', quantity: 1 }],
      shippingAddress: {
        fullName: 'Ayşe Yılmaz',
        phone: '05551234567',
        address: 'Moda Cd.',
        city: 'İstanbul',
      },
      paymentMethod: PaymentMethod.CASH,
      legalConsent: VALID_LEGAL_CONSENT,
    });

    const listingDisplayed =
      listing.data[0].salePrice ?? Number(listing.data[0].basePrice);
    const detailDisplayed =
      detail.salePrice !== null
        ? Number(detail.salePrice)
        : Number(detail.basePrice);

    expect(listingDisplayed).toBe(80);
    expect(listing.data[0].variants[0].price).toBe(80);
    expect(detailDisplayed).toBe(80);
    expect(Number(detail.variants[0].price)).toBe(80);
    expect(cart.items[0].unitPrice).toBe(80);
    expect(cart.subtotal).toBe(80);
    expect(tx.order.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          subtotal: 80,
          items: {
            create: [
              expect.objectContaining({
                variantId: 'var-1',
                unitPrice: 80,
                total: 80,
              }),
            ],
          },
        }),
      }),
    );
    expect(checkoutRes.success).toBe(true);
  });

  it('variant.price == basePrice (100) + sale 80 + 15% campaign => 80 everywhere (min(80, 85), never stacks)', async () => {
    campaignsService.getActiveCampaigns.mockResolvedValue([
      {
        id: 'camp-15',
        productIds: ['prod-1'],
        categoryIds: [],
        discountType: 'PERCENTAGE',
        discountValue: 15,
      },
    ]);

    setupProductMocks({
      id: 'prod-1',
      name: 'Elbise',
      slug: 'elbise',
      basePrice: 100,
      salePrice: 80,
      categoryId: 'cat-1',
      variantPrice: 100,
    });

    const listing = await service.getProducts({});
    const detail = await service.getProductBySlug('elbise');
    const cart = await service.calculateCart([
      { variantId: 'var-1', quantity: 1 },
    ]);

    const listingDisplayed =
      listing.data[0].salePrice ?? Number(listing.data[0].basePrice);
    const detailDisplayed =
      detail.salePrice !== null
        ? Number(detail.salePrice)
        : Number(detail.basePrice);

    expect(listingDisplayed).toBe(80);
    expect(detailDisplayed).toBe(80);
    expect(Number(detail.variants[0].price)).toBe(80);
    expect(cart.items[0].unitPrice).toBe(80);
    expect(cart.subtotal).toBe(80);
  });

  it('variant override 120 + sale 80 (base 100) => 120 for override variant, 80 for non-override variant, headline matches cheapest', async () => {
    setupProductMocks({
      id: 'prod-mix',
      name: 'Kaban',
      slug: 'kaban',
      basePrice: 100,
      salePrice: 80,
      categoryId: 'cat-1',
      variants: [
        { id: 'var-std', price: 100, size: 'M' },
        { id: 'var-ovr', price: 120, size: 'XL' },
      ],
    });

    const listing = await service.getProducts({});
    const detail = await service.getProductBySlug('kaban');
    const cartStd = await service.calculateCart([
      { variantId: 'var-std', quantity: 1 },
    ]);
    const cartOvr = await service.calculateCart([
      { variantId: 'var-ovr', quantity: 1 },
    ]);

    // Headline is cheapest variant = 80
    expect(listing.data[0].salePrice).toBe(80);
    expect(detail.salePrice).toBe(80);
    // Detail variants[].price and listPrice match calculateStorefrontPrice per variant
    expect(detail.variants[0].price).toBe(80);
    expect(detail.variants[0].listPrice).toBe(100);
    expect(detail.variants[1].price).toBe(120);
    expect(detail.variants[1].listPrice).toBe(120);
    expect(cartStd.items[0].unitPrice).toBe(80);
    expect(cartOvr.items[0].unitPrice).toBe(120);
  });

  it('when only override variant (120) exists with base 100 + sale 80 => listing/detail/variant/cart all equal 120', async () => {
    setupProductMocks({
      id: 'prod-ovr-only',
      name: 'Özel Kaban',
      slug: 'ozel-kaban',
      basePrice: 100,
      salePrice: 80,
      categoryId: 'cat-1',
      variantPrice: 120,
    });

    const listing = await service.getProducts({});
    const detail = await service.getProductBySlug('ozel-kaban');
    const cart = await service.calculateCart([
      { variantId: 'var-1', quantity: 1 },
    ]);

    expect(listing.data[0].basePrice).toBe(120);
    expect(listing.data[0].salePrice).toBeNull();
    expect(detail.basePrice).toBe(120);
    expect(detail.salePrice).toBeNull();
    expect(detail.variants[0].price).toBe(120);
    expect(cart.items[0].unitPrice).toBe(120);
  });

  it('base 100, sale 80, 30% campaign => 70 everywhere (campaign beats salePrice without stacking)', async () => {
    campaignsService.getActiveCampaigns.mockResolvedValue([
      {
        id: 'camp-30',
        productIds: [],
        categoryIds: ['cat-1'],
        discountType: 'PERCENTAGE',
        discountValue: 30,
      },
    ]);

    setupProductMocks({
      id: 'prod-1',
      name: 'Elbise',
      slug: 'elbise',
      basePrice: 100,
      salePrice: 80,
      categoryId: 'cat-1',
      variantPrice: 100,
    });

    const listing = await service.getProducts({});
    const detail = await service.getProductBySlug('elbise');
    const cart = await service.calculateCart([
      { variantId: 'var-1', quantity: 2 },
    ]);

    expect(listing.data[0].salePrice).toBe(70);
    expect(Number(detail.salePrice)).toBe(70);
    expect(detail.variants[0].price).toBe(70);
    expect(cart.items[0].unitPrice).toBe(70);
    expect(cart.subtotal).toBe(140);
  });

  it('salePrice = 0 is treated as unset => basePrice (100) everywhere and salePrice normalized to null', async () => {
    setupProductMocks({
      id: 'prod-2',
      name: 'Bluz',
      slug: 'bluz',
      basePrice: 100,
      salePrice: 0,
      categoryId: 'cat-1',
      variantPrice: 0,
    });

    const listing = await service.getProducts({});
    const detail = await service.getProductBySlug('bluz');
    const cart = await service.calculateCart([
      { variantId: 'var-1', quantity: 1 },
    ]);

    expect(listing.data[0].salePrice).toBeNull();
    expect(detail.salePrice).toBeNull();
    expect(detail.variants[0].price).toBe(100);
    expect(cart.items[0].unitPrice).toBe(100);
    expect(cart.subtotal).toBe(100);
  });

  it('applies active price lists consistently across listing, detail, and cart', async () => {
    priceListsService.findAll.mockResolvedValue([
      {
        id: 'pl-1',
        name: 'Sezon İndirimi',
        scopeType: PriceListScopeType.CATEGORY,
        categoryId: 'cat-1',
        adjustmentType: PriceListAdjustmentType.PERCENTAGE_DISCOUNT,
        amount: 25,
        effectiveStatus: PriceListEffectiveStatus.ACTIVE,
      },
      {
        id: 'pl-expired',
        name: 'Eski Liste',
        scopeType: PriceListScopeType.ALL_PRODUCTS,
        adjustmentType: PriceListAdjustmentType.PERCENTAGE_DISCOUNT,
        amount: 50,
        effectiveStatus: PriceListEffectiveStatus.EXPIRED,
      },
    ]);

    setupProductMocks({
      id: 'prod-3',
      name: 'Ceket',
      slug: 'ceket',
      basePrice: 200,
      salePrice: 180,
      categoryId: 'cat-1',
    });

    const listing = await service.getProducts({});
    const detail = await service.getProductBySlug('ceket');
    const cart = await service.calculateCart([
      { variantId: 'var-1', quantity: 1 },
    ]);

    // min(salePrice=180, active price list 200*0.75=150) => 150 everywhere (expired 50% ignored)
    expect(listing.data[0].salePrice).toBe(150);
    expect(Number(detail.salePrice)).toBe(150);
    expect(detail.variants[0].price).toBe(150);
    expect(cart.items[0].unitPrice).toBe(150);
  });

  describe('Round 4 #4 - customerGroupId price list filtering', () => {
    const groupPriceLists = [
      {
        id: 'pl-public',
        name: 'Genel %10',
        scopeType: PriceListScopeType.ALL_PRODUCTS,
        adjustmentType: PriceListAdjustmentType.PERCENTAGE_DISCOUNT,
        amount: 10,
        effectiveStatus: PriceListEffectiveStatus.ACTIVE,
      },
      {
        id: 'pl-vip',
        name: 'VIP %30',
        customerGroupId: 'group-vip',
        scopeType: PriceListScopeType.ALL_PRODUCTS,
        adjustmentType: PriceListAdjustmentType.PERCENTAGE_DISCOUNT,
        amount: 30,
        effectiveStatus: PriceListEffectiveStatus.ACTIVE,
      },
      {
        id: 'pl-wholesale',
        name: 'Toptan %50',
        customerGroupId: 'group-wholesale',
        scopeType: PriceListScopeType.ALL_PRODUCTS,
        adjustmentType: PriceListAdjustmentType.PERCENTAGE_DISCOUNT,
        amount: 50,
        effectiveStatus: PriceListEffectiveStatus.ACTIVE,
      },
    ];

    it('anonymous shopper receives ONLY group-less price lists (VIP/wholesale lists excluded)', async () => {
      priceListsService.findAll.mockResolvedValue(groupPriceLists);
      setupProductMocks({
        id: 'prod-grp',
        name: 'Tunik',
        slug: 'tunik',
        basePrice: 200,
        salePrice: null,
        categoryId: 'cat-1',
        variantPrice: 200,
      });

      const listing = await service.getProducts({});
      const detail = await service.getProductBySlug('tunik');
      const cart = await service.calculateCart([
        { variantId: 'var-1', quantity: 1 },
      ]);

      // Only 10% public list applies -> 180
      expect(listing.data[0].salePrice).toBe(180);
      expect(detail.salePrice).toBe(180);
      expect(detail.variants[0].price).toBe(180);
      expect(cart.items[0].unitPrice).toBe(180);
    });

    it('VIP customer receives group-less + VIP lists, and NOT wholesale list across listing/detail/cart/checkout', async () => {
      priceListsService.findAll.mockResolvedValue(groupPriceLists);
      setupProductMocks({
        id: 'prod-grp',
        name: 'Tunik',
        slug: 'tunik',
        basePrice: 200,
        salePrice: null,
        categoryId: 'cat-1',
        variantPrice: 200,
      });

      const listing = await service.getProducts({}, 'group-vip');
      const detail = await service.getProductBySlug('tunik', 'group-vip');
      const cart = await service.calculateCart(
        [{ variantId: 'var-1', quantity: 1 }],
        undefined,
        'group-vip',
      );
      await service.checkout(
        {
          items: [{ variantId: 'var-1', quantity: 1 }],
          shippingAddress: {
            fullName: 'VIP Müşteri',
            phone: '05550001122',
            address: 'Nişantaşı',
            city: 'İstanbul',
          },
          paymentMethod: PaymentMethod.CASH,
          legalConsent: VALID_LEGAL_CONSENT,
        },
        'cust-vip-1',
        'group-vip',
      );

      // min(10% public = 180, 30% VIP = 140) -> 140 (50% wholesale excluded)
      expect(listing.data[0].salePrice).toBe(140);
      expect(detail.salePrice).toBe(140);
      expect(detail.variants[0].price).toBe(140);
      expect(cart.items[0].unitPrice).toBe(140);
      expect(tx.order.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            subtotal: 140,
          }),
        }),
      );
    });

    it('checkout resolves customer groupId from DB when customerId is passed without explicit customerGroupId', async () => {
      priceListsService.findAll.mockResolvedValue(groupPriceLists);
      prisma.customer.findUnique.mockResolvedValue({ groupId: 'group-vip' });
      setupProductMocks({
        id: 'prod-grp-2',
        name: 'Şal',
        slug: 'sal',
        basePrice: 200,
        salePrice: null,
        categoryId: 'cat-1',
        variantPrice: 200,
      });

      await service.checkout(
        {
          items: [{ variantId: 'var-1', quantity: 1 }],
          shippingAddress: {
            fullName: 'VIP Müşteri',
            phone: '05550001122',
            address: 'Nişantaşı',
            city: 'İstanbul',
          },
          paymentMethod: PaymentMethod.CASH,
          legalConsent: VALID_LEGAL_CONSENT,
        },
        'cust-vip-1',
      );

      expect(tx.order.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            subtotal: 140,
          }),
        }),
      );
    });
  });

  describe('Round 4 #6 - reject CREDIT_CARD checkout when payment provider is not configured', () => {
    const baseCheckoutDto = {
      items: [{ variantId: 'var-1', quantity: 1 }],
      shippingAddress: {
        fullName: 'Ayşe Yılmaz',
        phone: '05551234567',
        address: 'Moda Cd.',
        city: 'İstanbul',
      },
      legalConsent: VALID_LEGAL_CONSENT,
    };

    it('rejects CREDIT_CARD checkout with 400 "Kartla ödeme şu anda kullanılamıyor" when provider is not configured', async () => {
      paymentService.getPaymentConfig.mockResolvedValue({
        cardPaymentEnabled: false,
      });

      await expect(
        service.checkout({
          ...baseCheckoutDto,
          paymentMethod: PaymentMethod.CREDIT_CARD,
        }),
      ).rejects.toThrow(
        new BadRequestException('Kartla ödeme şu anda kullanılamıyor'),
      );

      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('allows CASH checkout even when card payment provider is not configured', async () => {
      paymentService.getPaymentConfig.mockReturnValue({
        cardPaymentEnabled: false,
      });
      setupProductMocks({
        id: 'prod-cod',
        name: 'Elbise',
        slug: 'elbise',
        basePrice: 100,
        salePrice: null,
        categoryId: 'cat-1',
      });

      const res = await service.checkout({
        ...baseCheckoutDto,
        paymentMethod: PaymentMethod.CASH,
      });

      expect(res.success).toBe(true);
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    });

    it('allows CREDIT_CARD checkout when card payment provider IS configured', async () => {
      paymentService.getPaymentConfig.mockReturnValue({
        cardPaymentEnabled: true,
      });
      setupProductMocks({
        id: 'prod-cc',
        name: 'Elbise',
        slug: 'elbise',
        basePrice: 100,
        salePrice: null,
        categoryId: 'cat-1',
      });

      const res = await service.checkout({
        ...baseCheckoutDto,
        paymentMethod: PaymentMethod.CREDIT_CARD,
      });

      expect(res.success).toBe(true);
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    });

    it('rejects DEBIT_CARD and OTHER checkout when provider is not configured (D4)', async () => {
      paymentService.getPaymentConfig.mockResolvedValue({
        cardPaymentEnabled: false,
      });

      for (const method of [PaymentMethod.DEBIT_CARD, PaymentMethod.OTHER]) {
        await expect(
          service.checkout({
            ...baseCheckoutDto,
            paymentMethod: method,
          }),
        ).rejects.toThrow(
          new BadRequestException('Kartla ödeme şu anda kullanılamıyor'),
        );
      }

      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('allows BANK_TRANSFER checkout when card payment provider is not configured (D4)', async () => {
      paymentService.getPaymentConfig.mockReturnValue({
        cardPaymentEnabled: false,
      });
      setupProductMocks({
        id: 'prod-bt',
        name: 'Elbise',
        slug: 'elbise',
        basePrice: 100,
        salePrice: null,
        categoryId: 'cat-1',
      });

      const res = await service.checkout({
        ...baseCheckoutDto,
        paymentMethod: PaymentMethod.BANK_TRANSFER,
      });

      expect(res.success).toBe(true);
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    });

    it('exposes shipping info from ShippingSettingsService matching calculateCart (D3, F1d)', async () => {
      shippingSettingsService.getSettings.mockResolvedValue({
        standardCost: 49.9,
        freeThreshold: 750,
        taxRate: 10,
      });
      setupProductMocks({
        id: 'prod-ship',
        name: 'Eşarp',
        slug: 'esarp',
        basePrice: 100,
        salePrice: null,
        categoryId: 'cat-1',
      });

      const shippingInfo = await service.getShippingInfo();
      const cart = await service.calculateCart([
        { variantId: 'var-1', quantity: 1 },
      ]);

      expect(shippingInfo).toEqual({
        freeShippingThreshold: 750,
        shippingCost: 49.9,
      });
      expect(cart.freeShippingThreshold).toBe(
        shippingInfo.freeShippingThreshold,
      );
      expect(cart.shippingCost).toBe(shippingInfo.shippingCost);
      expect(cart.remainingForFreeShipping).toBe(650);
    });

    it('uses (subtotal - discount) for free-shipping threshold, snapshots goods + shipping VAT (sum(line.taxAmount) + shippingTaxAmount === order.taxAmount), resolves guest customer & stores couponCode only when discount > 0', async () => {
      taxSettingsService.getTaxRate.mockResolvedValue(20);
      prisma.customer.findFirst.mockResolvedValue({ id: 'guest-cust-1' });
      setupProductMocks({
        id: 'prod-ship-disc',
        name: 'Elbise',
        slug: 'elbise',
        basePrice: 540,
        salePrice: null,
        categoryId: 'cat-1',
      });
      campaignsService.validateCoupon.mockResolvedValue({
        valid: true,
        coupon: {
          code: 'IND60',
          discountType: 'FIXED_AMOUNT',
          discountValue: 60,
        },
        discount: 60,
        finalTotal: 480,
      });

      // Subtotal 540 - discount 60 = 480 (< 500 free shipping threshold) -> shippingCost = 29.99, total = 509.99
      // Goods net = 480 -> VAT @ 20% = 80.00
      // Shipping = 29.99 -> VAT @ 20% = round(2999 - 2999/1.2) = 500 cents = 5.00
      // Order taxAmount = 80.00 + 5.00 = 85.00
      await service.checkout({
        ...baseCheckoutDto,
        couponCode: 'IND60',
        paymentMethod: PaymentMethod.CASH,
      });

      expect(campaignsService.validateCoupon).toHaveBeenCalledWith(
        expect.objectContaining({
          code: 'IND60',
          cartTotal: 540,
          customerId: 'guest-cust-1',
          items: [
            { productId: 'prod-ship-disc', categoryId: 'cat-1', total: 540 },
          ],
        }),
      );
      expect(campaignsService.useCoupon).toHaveBeenCalledWith(
        'IND60',
        tx,
        'cust-1',
      );
      const createdOrderData = tx.order.create.mock.calls[0][0].data;
      expect(createdOrderData.shippingCost).toBe(
        DEFAULT_SHIPPING_STANDARD_COST,
      );
      expect(createdOrderData.shippingTaxRate).toBe(20);
      expect(createdOrderData.shippingTaxAmount).toBe(5);
      expect(createdOrderData.totalAmount).toBe(509.99);
      expect(createdOrderData.taxRate).toBe(20);
      expect(createdOrderData.taxAmount).toBe(85);
      expect(createdOrderData.items.create[0].taxRate).toBe(20);
      expect(createdOrderData.items.create[0].taxAmount).toBe(80);
      const lineTaxSum = createdOrderData.items.create.reduce(
        (sum: number, item: { taxAmount: number }) => sum + item.taxAmount,
        0,
      );
      expect(lineTaxSum + createdOrderData.shippingTaxAmount).toBe(
        createdOrderData.taxAmount,
      );
      expect(createdOrderData.couponCode).toBe('IND60');
      expect(createdOrderData.payments.create.kind).toBe(PaymentKind.CHARGE);
    });

    it('sets shippingTaxAmount=0 when order qualifies for free shipping and applies custom shipping taxRate otherwise', async () => {
      taxSettingsService.getTaxRate.mockResolvedValue(10);
      shippingSettingsService.getSettings.mockResolvedValue({
        standardCost: 55,
        freeThreshold: 500,
        taxRate: 10,
      });
      setupProductMocks({
        id: 'prod-custom-ship',
        name: 'Tunik',
        slug: 'tunik',
        basePrice: 110,
        salePrice: null,
        categoryId: 'cat-1',
      });

      await service.checkout({
        ...baseCheckoutDto,
        paymentMethod: PaymentMethod.CASH,
      });

      const paidShippingOrder = tx.order.create.mock.calls[0][0].data;
      // Goods 110 @ 10% -> VAT 10; Shipping 55 @ 10% -> VAT 5; total tax = 15
      expect(paidShippingOrder.shippingCost).toBe(55);
      expect(paidShippingOrder.shippingTaxRate).toBe(10);
      expect(paidShippingOrder.shippingTaxAmount).toBe(5);
      expect(paidShippingOrder.taxAmount).toBe(15);
      expect(paidShippingOrder.items.create[0].taxAmount).toBe(10);

      // Now test free shipping (subtotal 660 >= 500)
      tx.order.create.mockClear();
      setupProductMocks({
        id: 'prod-free-ship',
        name: 'Kaban',
        slug: 'kaban',
        basePrice: 660,
        salePrice: null,
        categoryId: 'cat-1',
      });

      await service.checkout({
        ...baseCheckoutDto,
        paymentMethod: PaymentMethod.CASH,
      });

      const freeShippingOrder = tx.order.create.mock.calls[0][0].data;
      expect(freeShippingOrder.shippingCost).toBe(0);
      expect(freeShippingOrder.shippingTaxRate).toBe(10);
      expect(freeShippingOrder.shippingTaxAmount).toBe(0);
      expect(freeShippingOrder.taxAmount).toBe(60);
      expect(freeShippingOrder.items.create[0].taxAmount).toBe(60);
    });

    it('throws 400 with validation message on checkout when couponCode validation fails, while cart preview returns couponError silently', async () => {
      setupProductMocks({
        id: 'prod-nocoupon',
        name: 'Tişört',
        slug: 'tisort',
        basePrice: 120,
        salePrice: null,
        categoryId: 'cat-1',
      });
      campaignsService.validateCoupon.mockRejectedValue(
        new BadRequestException('Bu kupon için minimum sepet tutarı 500 TL'),
      );

      // Cart preview keeps silent behaviour and returns couponError
      const preview = await service.calculateCart(
        [{ variantId: 'var-1', quantity: 1 }],
        'MIN500',
      );
      expect(preview.coupon).toBeNull();
      expect(preview.discount).toBe(0);
      expect(preview.couponError).toBe(
        'Bu kupon için minimum sepet tutarı 500 TL',
      );

      // Checkout rejects with 400 and the validation message
      await expect(
        service.checkout({
          ...baseCheckoutDto,
          couponCode: 'MIN500',
          paymentMethod: PaymentMethod.CASH,
        }),
      ).rejects.toThrow(
        new BadRequestException('Bu kupon için minimum sepet tutarı 500 TL'),
      );
      expect(tx.order.create).not.toHaveBeenCalled();

      // Even NotFoundException from validateCoupon becomes 400 in checkout
      campaignsService.validateCoupon.mockRejectedValueOnce(
        new NotFoundException('İndirim kodu bulunamadı'),
      );
      await expect(
        service.checkout({
          ...baseCheckoutDto,
          couponCode: 'YOKBOYLE',
          paymentMethod: PaymentMethod.CASH,
        }),
      ).rejects.toThrow(new BadRequestException('İndirim kodu bulunamadı'));
      expect(tx.order.create).not.toHaveBeenCalled();
    });

    it('does not store couponCode or call useCoupon when valid coupon yields 0 discount', async () => {
      setupProductMocks({
        id: 'prod-zero-discount',
        name: 'Tişört',
        slug: 'tisort',
        basePrice: 120,
        salePrice: null,
        categoryId: 'cat-1',
      });
      campaignsService.validateCoupon.mockResolvedValue({
        valid: true,
        coupon: {
          code: 'ZERO',
          discountType: 'FIXED_AMOUNT',
          discountValue: 0,
        },
        discount: 0,
        finalTotal: 120,
      });

      await service.checkout({
        ...baseCheckoutDto,
        couponCode: 'ZERO',
        paymentMethod: PaymentMethod.CASH,
      });

      const createdOrderData = tx.order.create.mock.calls[0][0].data;
      expect(createdOrderData.couponCode).toBeNull();
      expect(campaignsService.useCoupon).not.toHaveBeenCalled();
    });

    it('L1 - validates address DTOs (rejecting id/customerId) and explicitly picks fields on create/update', async () => {
      const pipe = new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      });

      await expect(
        pipe.transform(
          {
            title: 'Ev',
            fullName: 'Ayşe Yılmaz',
            phone: '05551112233',
            address: 'Cadde No 1',
            city: 'İstanbul',
            district: 'Kadıköy',
            customerId: 'attacker-id',
          },
          { type: 'body', metatype: CreateCustomerAddressDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        pipe.transform(
          { title: 'İş', id: 'override-id' },
          { type: 'body', metatype: UpdateCustomerAddressDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      prisma.customerAddress.findFirst.mockResolvedValue({
        id: 'addr-1',
        customerId: 'cust-1',
        isDefault: false,
      });

      await service.updateAddress('cust-1', 'addr-1', {
        title: 'Yeni Ev',
        customerId: 'hacked',
        id: 'hacked-id',
      } as any);

      expect(prisma.customerAddress.update).toHaveBeenCalledWith({
        where: { id: 'addr-1' },
        data: { title: 'Yeni Ev' },
      });
    });

    it('L3 - getOrderInvoice allows only DELIVERED/COMPLETED orders with COMPLETED paymentStatus', async () => {
      prisma.order.findFirst.mockResolvedValueOnce({
        id: 'ord-pending',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.COMPLETED,
        invoice: null,
      });
      await expect(
        service.getOrderInvoice('cust-1', 'ord-pending'),
      ).rejects.toBeInstanceOf(BadRequestException);

      prisma.order.findFirst.mockResolvedValueOnce({
        id: 'ord-unpaid',
        status: OrderStatus.DELIVERED,
        paymentStatus: PaymentStatus.PENDING,
        invoice: null,
      });
      await expect(
        service.getOrderInvoice('cust-1', 'ord-unpaid'),
      ).rejects.toBeInstanceOf(BadRequestException);

      prisma.order.findFirst.mockResolvedValueOnce({
        id: 'ord-ok',
        orderNumber: 'PM-2026-001',
        status: OrderStatus.DELIVERED,
        paymentStatus: PaymentStatus.COMPLETED,
        invoice: { id: 'inv-1', pdfUrl: '/uploads/invoices/inv-1.pdf' },
      });
      invoicesService.getPdfPath.mockResolvedValue(
        '/app/uploads/invoices/inv-1.pdf',
      );

      const res = await service.getOrderInvoice('cust-1', 'ord-ok');
      expect(res.success).toBe(true);
      expect(res.downloadPath).toBe('/store/orders/ord-ok/invoice/pdf');
      expect('url' in res).toBe(false);
    });
  });

  describe('Batch 2 Step B2 (E & F) - reservationExpiresAt, guest-only customer isolation & track throttle', () => {
    const sampleVariant = {
      id: 'var-res-1',
      stock: 5,
      price: null,
      size: 'M',
      color: 'Siyah',
      product: {
        id: 'prod-res-1',
        name: 'Tunik',
        slug: 'tunik',
        images: [],
        basePrice: 600,
        salePrice: null,
        categoryId: 'cat-1',
      },
    };

    beforeEach(() => {
      prisma.variant.findFirst.mockResolvedValue(sampleVariant);
      prisma.variant.findMany.mockResolvedValue([sampleVariant]);
      paymentService.getPaymentConfig.mockReturnValue({
        cardPaymentEnabled: true,
      });
      tx.order.create.mockImplementation(({ data }) =>
        Promise.resolve({
          id: 'ord-res-1',
          orderNumber: data.orderNumber,
          totalAmount: data.totalAmount,
          status: data.status,
          reservationExpiresAt: data.reservationExpiresAt ?? null,
          items: data.items.create,
        }),
      );
    });

    it('sets reservationExpiresAt (~24h) for non-CASH online orders (BANK_TRANSFER / CREDIT_CARD) and omits it for CASH (COD)', async () => {
      const before = Date.now();
      const bankRes = await service.checkout({
        items: [{ variantId: 'var-res-1', quantity: 1 }],
        paymentMethod: PaymentMethod.BANK_TRANSFER,
        shippingAddress: {
          fullName: 'Ayşe Kaya',
          phone: '05551112233',
          email: 'ayse@example.com',
          address: 'Adres 1',
          city: 'Istanbul',
          district: 'Kadikoy',
        },
        legalConsent: VALID_LEGAL_CONSENT,
      });
      const after = Date.now();

      const bankData = tx.order.create.mock.calls[0][0].data;
      expect(bankData.reservationExpiresAt).toBeInstanceOf(Date);
      const expectedMs = ORDER_RESERVATION_HOURS * 60 * 60 * 1000;
      expect(bankData.reservationExpiresAt.getTime()).toBeGreaterThanOrEqual(
        before + expectedMs - 1000,
      );
      expect(bankData.reservationExpiresAt.getTime()).toBeLessThanOrEqual(
        after + expectedMs + 1000,
      );
      expect(bankRes.order.reservationExpiresAt).toEqual(
        bankData.reservationExpiresAt,
      );

      // CASH (COD) must NOT set reservationExpiresAt
      const codRes = await service.checkout({
        items: [{ variantId: 'var-res-1', quantity: 1 }],
        paymentMethod: PaymentMethod.CASH,
        shippingAddress: {
          fullName: 'Ayşe Kaya',
          phone: '05551112233',
          address: 'Adres 1',
          city: 'Istanbul',
          district: 'Kadikoy',
        },
        legalConsent: VALID_LEGAL_CONSENT,
      });
      const codData = tx.order.create.mock.calls[1][0].data;
      expect(codData.reservationExpiresAt).toBeUndefined();
      expect(codRes.order.reservationExpiresAt).toBeNull();
    });

    it('L2 - guest checkout never attaches to a registered customer (filters password: null, googleId: null) and creates a guest-only record', async () => {
      prisma.customer.findFirst.mockResolvedValue(null);
      tx.customer.findFirst.mockResolvedValue(null);
      tx.customer.create.mockResolvedValue({ id: 'guest-cust-new' });

      await service.checkout({
        items: [{ variantId: 'var-res-1', quantity: 1 }],
        paymentMethod: PaymentMethod.CASH,
        shippingAddress: {
          fullName: 'Misafir Kullanıcı',
          phone: '05559998877',
          email: 'registered@example.com',
          address: 'Adres 2',
          city: 'Ankara',
          district: 'Cankaya',
        },
        legalConsent: VALID_LEGAL_CONSENT,
      });

      // Pre-cart lookup only matches guest-only customers (email case-insensitive)
      expect(prisma.customer.findFirst).toHaveBeenCalledWith({
        where: {
          password: null,
          googleId: null,
          OR: [
            { phone: '05559998877' },
            {
              email: { equals: 'registered@example.com', mode: 'insensitive' },
            },
          ],
        },
        select: { id: true },
      });
      // Transaction lookups also strictly require password: null, googleId: null
      expect(tx.customer.findFirst).toHaveBeenNthCalledWith(1, {
        where: {
          phone: '05559998877',
          password: null,
          googleId: null,
        },
      });
      expect(tx.customer.findFirst).toHaveBeenNthCalledWith(2, {
        where: {
          email: { equals: 'registered@example.com', mode: 'insensitive' },
          password: null,
          googleId: null,
        },
      });
      expect(tx.customer.create).toHaveBeenCalled();
      expect(tx.order.create.mock.calls[0][0].data.customerId).toBe(
        'guest-cust-new',
      );
    });

    it('normalises guest identity once and takes pg_advisory_xact_lock before lookup/create, coupon lock, and stock decrement', async () => {
      expect(
        normalizeGuestIdentity(
          '  Ayse.Yilmaz@Example.COM  ',
          '+90 (555) 111-22-33',
        ),
      ).toEqual({
        email: 'ayse.yilmaz@example.com',
        phone: '905551112233',
        lockKeys: ['email:ayse.yilmaz@example.com', 'phone:905551112233'],
      });

      const callOrder: string[] = [];
      prisma.customer.findFirst.mockResolvedValue(null);
      tx.$executeRaw.mockImplementation(() => {
        callOrder.push('advisory_lock');
        return Promise.resolve(1);
      });
      tx.customer.findFirst.mockImplementation(() => {
        callOrder.push('customer_lookup');
        return Promise.resolve(null);
      });
      tx.customer.create.mockImplementation(({ data }) => {
        callOrder.push('customer_create');
        return Promise.resolve({ id: 'guest-norm-1', ...data });
      });
      campaignsService.validateCoupon.mockResolvedValue({
        valid: true,
        coupon: {
          code: 'ONCE100',
          discountType: 'FIXED_AMOUNT',
          discountValue: 100,
        },
        discount: 100,
        finalTotal: 500,
      });
      campaignsService.useCoupon.mockImplementation(() => {
        callOrder.push('coupon_lock_and_use');
        return Promise.resolve(undefined);
      });
      tx.variant.updateMany.mockImplementation(() => {
        callOrder.push('stock_decrement');
        return Promise.resolve({ count: 1 });
      });

      await service.checkout({
        items: [{ variantId: 'var-res-1', quantity: 1 }],
        couponCode: 'ONCE100',
        paymentMethod: PaymentMethod.CASH,
        shippingAddress: {
          fullName: 'Ayşe Yılmaz',
          phone: '0 (555) 111-22-33',
          email: '  Ayse@Example.COM ',
          address: 'Adres 1',
          city: 'Istanbul',
          district: 'Kadikoy',
        },
        legalConsent: VALID_LEGAL_CONSENT,
      });

      // Advisory lock called with normalised key
      expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
      const [sqlStrings, lockKeysArg] = tx.$executeRaw.mock.calls[0];
      const lockSql = sqlStrings.join('?');
      expect(lockSql).toContain('SELECT pg_advisory_xact_lock(h)');
      expect(lockSql).toContain('SELECT DISTINCT hashtext(k) AS h');
      expect(lockSql).toMatch(/ORDER BY\s+h/);
      expect(lockKeysArg).toEqual([
        'email:ayse@example.com',
        'phone:05551112233',
      ]);

      // Consistent lock order: identity lock -> lookup/create -> coupon lock -> stock
      expect(callOrder).toEqual([
        'advisory_lock',
        'customer_lookup',
        'customer_lookup',
        'customer_create',
        'coupon_lock_and_use',
        'stock_decrement',
      ]);

      // Normalised email & digits-only phone used for pre-cart lookup, tx lookup, and create
      expect(prisma.customer.findFirst).toHaveBeenCalledWith({
        where: {
          password: null,
          googleId: null,
          OR: [
            { phone: '05551112233' },
            { email: { equals: 'ayse@example.com', mode: 'insensitive' } },
          ],
        },
        select: { id: true },
      });
      expect(tx.customer.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          phone: '05551112233',
          email: 'ayse@example.com',
        }),
      });
      expect(campaignsService.useCoupon).toHaveBeenCalledWith(
        'ONCE100',
        tx,
        'guest-norm-1',
      );

      // Authenticated customer checkout does not take guest advisory lock
      tx.$executeRaw.mockClear();
      tx.customer.findUnique.mockResolvedValue({ id: 'auth-cust-1' });
      await service.checkout(
        {
          items: [{ variantId: 'var-res-1', quantity: 1 }],
          paymentMethod: PaymentMethod.CASH,
          shippingAddress: {
            fullName: 'Kayıtlı Müşteri',
            phone: '05551112233',
            email: 'auth@example.com',
            address: 'Adres 1',
            city: 'Istanbul',
            district: 'Kadikoy',
          },
          legalConsent: VALID_LEGAL_CONSENT,
        },
        'auth-cust-1',
      );
      expect(tx.$executeRaw).not.toHaveBeenCalled();
    });
  });

  describe('Faz 0 API Security Fixes (A1-A4, A6, A7)', () => {
    it('A1 - CustomerJwtStrategy uses explicit select and /store/auth/me + profile return only public customer fields', async () => {
      const strategy = new CustomerJwtStrategy(
        {
          get: jest
            .fn()
            .mockReturnValue('customer-test-secret-long-enough-32-chars'),
        } as unknown as ConfigService,
        prisma as unknown as PrismaService,
      );

      prisma.customerSession.findUnique.mockResolvedValueOnce({
        id: 'sess-1',
        customerId: 'cust-1',
        revokedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
        createdAt: new Date(Date.now() - 10_000),
        customer: {
          id: 'cust-1',
          email: 'ayse@example.com',
          firstName: 'Ayşe',
          lastName: 'Yılmaz',
          phone: '05551234567',
          isActive: true,
          groupId: 'grp-vip',
          marketingConsent: false,
          emailVerifiedAt: new Date('2026-01-01T00:00:00.000Z'),
        },
      });

      const validated = await strategy.validate({
        sub: 'cust-1',
        typ: 'customer',
        sid: 'sess-1',
      });

      expect(prisma.customerSession.findUnique).toHaveBeenCalledWith({
        where: { id: 'sess-1' },
        select: {
          id: true,
          customerId: true,
          revokedAt: true,
          expiresAt: true,
          createdAt: true,
          customer: {
            select: CUSTOMER_AUTH_SELECT,
          },
        },
      });
      expect(prisma.customer.findUnique).not.toHaveBeenCalled();
      expect(validated).toEqual({
        id: 'cust-1',
        email: 'ayse@example.com',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        phone: '05551234567',
        isActive: true,
        groupId: 'grp-vip',
        marketingConsent: false,
        emailVerified: true,
        sessionId: 'sess-1',
      });
      expect(validated).not.toHaveProperty('password');

      // /store/auth/me must NEVER leak password, googleId, notes, groupId, totalSpent, loyaltyPoints
      const controller = new StorefrontAuthController(
        authService,
        {} as any,
        service,
      );
      const profile = await controller.getProfile({
        user: {
          ...validated,
          password: '$2a$12$hashedpassword',
          googleId: 'google-sub-123',
          notes: 'VIP internal note',
          totalSpent: 9999,
          loyaltyPoints: 500,
        },
      } as any);

      expect(profile).toEqual({
        id: 'cust-1',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        email: 'ayse@example.com',
        phone: '05551234567',
        emailVerified: true,
        hasPassword: true,
        marketingConsent: false,
      });
      expect(profile).not.toHaveProperty('password');
      expect(profile).not.toHaveProperty('googleId');
      expect(profile).not.toHaveProperty('notes');
      expect(profile).not.toHaveProperty('groupId');
      expect(profile).not.toHaveProperty('totalSpent');
      expect(profile).not.toHaveProperty('loyaltyPoints');

      // updateCustomerProfile also returns public customer shape only
      prisma.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-1',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        phone: '05551234567',
      });
      prisma.customer.update.mockResolvedValueOnce({
        id: 'cust-1',
        firstName: 'Fatma',
        lastName: 'Yılmaz',
        email: 'ayse@example.com',
        phone: '05551234567',
        password: '$2a$12$hashedpassword',
        emailVerifiedAt: null,
        googleId: 'google-sub-123',
        notes: 'secret',
        totalSpent: 500,
        groupId: 'grp-1',
        loyaltyPoints: 10,
      });

      const updated = await service.updateCustomerProfile('cust-1', {
        firstName: 'Fatma',
      });
      expect(updated).toEqual({
        id: 'cust-1',
        firstName: 'Fatma',
        lastName: 'Yılmaz',
        email: 'ayse@example.com',
        phone: '05551234567',
        emailVerified: false,
        hasPassword: true,
        marketingConsent: false,
      });
    });

    it('A2 - getProductBySlug uses explicit select and never leaks cost/barcode/viewCount/isFeatured', async () => {
      prisma.product.findFirst.mockResolvedValueOnce({
        id: 'prod-sec-1',
        name: 'İpek Elbise',
        slug: 'ipek-elbise',
        description: 'Şık elbise',
        sku: 'SKU-IPEK',
        brand: 'Peyker',
        basePrice: 1200,
        salePrice: 950,
        images: ['/img1.jpg'],
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-02T12:30:00.000Z'),
        category: { id: 'cat-1', name: 'Elbise', slug: 'elbise' },
        // Simulate accidental extra fields to ensure response mapper also strips them
        cost: 350,
        barcode: '8690000111222',
        viewCount: 420,
        isFeatured: true,
        variants: [
          {
            id: 'var-sec-1',
            sku: 'SKU-IPEK-M',
            size: 'M',
            color: 'Siyah',
            stock: 4,
            price: 1200,
            barcode: '8690000111223',
            cost: 350,
          },
        ],
      });
      prisma.product.findMany.mockResolvedValueOnce([]);

      const detail = await service.getProductBySlug('ipek-elbise');

      expect(prisma.product.findFirst).toHaveBeenCalledWith({
        where: { slug: 'ipek-elbise', isActive: true, deletedAt: null },
        select: STOREFRONT_PRODUCT_DETAIL_SELECT,
      });
      expect(STOREFRONT_PRODUCT_DETAIL_SELECT.variants.where).toEqual({
        isActive: true,
        stock: { gt: 0 },
      });

      expect(detail).not.toHaveProperty('cost');
      expect(detail).not.toHaveProperty('barcode');
      expect(detail).not.toHaveProperty('viewCount');
      expect(detail).not.toHaveProperty('isFeatured');
      expect(detail.variants[0]).not.toHaveProperty('barcode');
      expect(detail.variants[0]).not.toHaveProperty('cost');
      expect(STOREFRONT_PRODUCT_DETAIL_SELECT.updatedAt).toBe(true);
      expect(detail.updatedAt).toBe('2026-01-02T12:30:00.000Z');
      expect(detail.sku).toBe('SKU-IPEK');
      expect(detail.variants[0]).toMatchObject({
        id: 'var-sec-1',
        sku: 'SKU-IPEK-M',
        size: 'M',
        color: 'Siyah',
        stock: 4,
        price: 950,
        listPrice: 1200,
      });
    });

    it('A2 - calculateCart reports unavailable items in soft mode and checkout rejects inactive products/variants in strict mode', async () => {
      // Inactive product in soft mode (POST /store/cart/calculate) -> unavailableItems
      prisma.variant.findMany.mockResolvedValueOnce([
        {
          id: 'var-inactive-prod',
          size: 'M',
          color: 'Siyah',
          stock: 5,
          price: 500,
          isActive: true,
          product: {
            id: 'prod-off',
            name: 'Pasif Ürün',
            slug: 'pasif-urun',
            images: [],
            basePrice: 500,
            salePrice: null,
            categoryId: 'cat-1',
            isActive: false,
            deletedAt: null,
          },
        },
      ]);

      const softResult = await service.calculateCart([
        { variantId: 'var-inactive-prod', quantity: 1 },
      ]);
      expect(softResult.items).toEqual([]);
      expect(softResult.subtotal).toBe(0);
      expect(softResult.shippingCost).toBe(0);
      expect(softResult.total).toBe(0);
      expect(softResult.unavailableItems).toEqual([
        {
          variantId: 'var-inactive-prod',
          reason: 'INACTIVE',
          requestedQuantity: 1,
          availableStock: 0,
          productName: 'Pasif Ürün',
          message: 'Pasif Ürün şu an satışta değil.',
        },
      ]);

      // Inactive variant in strict mode (POST /store/checkout) -> 400 CART_ITEMS_UNAVAILABLE
      prisma.variant.findMany.mockResolvedValueOnce([
        {
          id: 'var-off',
          size: 'S',
          color: 'Kırmızı',
          stock: 5,
          price: 500,
          isActive: false,
          product: {
            id: 'prod-on',
            name: 'Aktif Ürün',
            slug: 'aktif-urun',
            images: [],
            basePrice: 500,
            salePrice: null,
            categoryId: 'cat-1',
            isActive: true,
            deletedAt: null,
          },
        },
      ]);

      try {
        await service.checkout({
          items: [{ variantId: 'var-off', quantity: 1 }],
          shippingAddress: {
            fullName: 'Ayşe Yılmaz',
            phone: '05551234567',
            address: 'Moda Cd.',
            city: 'İstanbul',
          },
          paymentMethod: PaymentMethod.CASH,
          legalConsent: VALID_LEGAL_CONSENT,
        });
        fail('Expected checkout to reject inactive variant');
      } catch (error) {
        expect(error).toBeInstanceOf(BadRequestException);
        expect((error as BadRequestException).getResponse()).toEqual({
          code: 'CART_ITEMS_UNAVAILABLE',
          message: 'Sepetinizdeki bazı ürünler artık satın alınamıyor.',
          unavailableItems: [
            {
              variantId: 'var-off',
              reason: 'INACTIVE',
              requestedQuantity: 1,
              availableStock: 0,
              productName: 'Aktif Ürün',
              message: 'Aktif Ürün şu an satışta değil.',
            },
          ],
        });
      }
      expect(prisma.$transaction).not.toHaveBeenCalled();

      // Atomic stock decrement inside checkout also enforces variant.isActive & product.isActive
      prisma.variant.findMany.mockResolvedValueOnce([
        {
          id: 'var-race',
          size: 'M',
          color: 'Mavi',
          stock: 5,
          price: 500,
          isActive: true,
          product: {
            id: 'prod-race',
            name: 'Yarış Ürünü',
            slug: 'yaris-urunu',
            images: [],
            basePrice: 500,
            salePrice: null,
            categoryId: 'cat-1',
            isActive: true,
            deletedAt: null,
          },
        },
      ]);
      tx.variant.updateMany.mockResolvedValueOnce({ count: 0 });

      await expect(
        service.checkout({
          items: [{ variantId: 'var-race', quantity: 1 }],
          shippingAddress: {
            fullName: 'Ayşe Yılmaz',
            phone: '05551234567',
            address: 'Moda Cd.',
            city: 'İstanbul',
          },
          paymentMethod: PaymentMethod.CASH,
          legalConsent: VALID_LEGAL_CONSENT,
        }),
      ).rejects.toThrow(
        new BadRequestException(
          'Yetersiz stok veya ürün satışta değil: var-race',
        ),
      );
      expect(tx.variant.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'var-race',
          isActive: true,
          stock: { gte: 1 },
          product: { deletedAt: null, isActive: true },
        },
        data: { stock: { decrement: 1 } },
      });
    });

    it('A3 - getCustomerOrders uses explicit select and strips internal order/payment fields', async () => {
      const createdAt = new Date('2026-02-01T10:00:00.000Z');
      prisma.order.findMany.mockResolvedValueOnce([
        {
          id: 'ord-1',
          orderNumber: 'PM-2026-100',
          status: OrderStatus.SHIPPED,
          paymentStatus: PaymentStatus.COMPLETED,
          subtotal: 500,
          discountAmount: 50,
          shippingCost: 0,
          totalAmount: 450,
          paidAmount: 450,
          shippingAddress: {
            address: 'Moda Cd.',
            district: 'Kadıköy',
            city: 'İstanbul',
          },
          cargoTrackingCode: 'TRK123',
          cargoProvider: 'YURTICI',
          reservationExpiresAt: null,
          createdAt,
          updatedAt: createdAt,
          // Internal fields that must NEVER leak
          userId: 'staff-user-99',
          notes: 'Dahili personel notu',
          barcodeValue: 'BC-SECRET-1',
          posSessionId: 'pos-sess-1',
          items: [
            {
              id: 'oi-1',
              variantId: 'var-1',
              quantity: 1,
              unitPrice: 500,
              total: 500,
              variant: {
                size: 'M',
                color: 'Siyah',
                barcode: 'VAR-BC',
                product: { name: 'Elbise', images: ['/img.jpg'] },
              },
            },
          ],
          payments: [
            {
              id: 'pay-1',
              method: PaymentMethod.CREDIT_CARD,
              status: PaymentStatus.COMPLETED,
              amount: 450,
              reference: 'iyzico-internal-ref',
              notes: 'payment internal note',
              posSessionId: 'pos-sess-1',
            },
          ],
        },
      ]);

      const orders = await service.getCustomerOrders('cust-1');

      expect(prisma.order.findMany).toHaveBeenCalledWith({
        where: { customerId: 'cust-1' },
        select: STOREFRONT_CUSTOMER_ORDER_SELECT,
        orderBy: { createdAt: 'desc' },
      });

      expect(orders).toHaveLength(1);
      expect(orders[0]).not.toHaveProperty('userId');
      expect(orders[0]).not.toHaveProperty('notes');
      expect(orders[0]).not.toHaveProperty('barcodeValue');
      expect(orders[0]).not.toHaveProperty('posSessionId');
      expect(orders[0].payments[0]).toEqual({
        method: PaymentMethod.CREDIT_CARD,
        status: PaymentStatus.COMPLETED,
        amount: 450,
      });
      expect(orders[0].payments[0]).not.toHaveProperty('reference');
      expect(orders[0].payments[0]).not.toHaveProperty('notes');
      expect(orders[0].items[0].variant).not.toHaveProperty('barcode');
      expect(orders[0]).toMatchObject({
        id: 'ord-1',
        orderNumber: 'PM-2026-100',
        cargoTrackingCode: 'TRK123',
        cargoProvider: 'YURTICI',
      });
    });

    it('A4 - loginGoogle rejects unverified Google emails and links only when email_verified === true', async () => {
      const verifySpy = jest.spyOn(OAuth2Client.prototype, 'verifyIdToken');

      try {
        verifySpy.mockImplementationOnce(
          async () =>
            ({
              getPayload: () => ({
                sub: 'google-1',
                email: 'victim@example.com',
                email_verified: false,
                given_name: 'Saldırgan',
                family_name: 'Test',
              }),
            }) as any,
        );

        await expect(
          authService.loginGoogle({ idToken: 'unverified-token' }),
        ).rejects.toThrow(
          new UnauthorizedException(
            'Google hesabınızın e-posta adresi doğrulanmamış.',
          ),
        );
        expect(tx.customer.findFirst).not.toHaveBeenCalled();

        // Missing email_verified also rejected
        verifySpy.mockImplementationOnce(
          async () =>
            ({
              getPayload: () => ({
                sub: 'google-2',
                email: 'victim@example.com',
              }),
            }) as any,
        );

        await expect(
          authService.loginGoogle({ idToken: 'missing-verified-token' }),
        ).rejects.toThrow(UnauthorizedException);
        expect(tx.customer.findFirst).not.toHaveBeenCalled();

        // Verified email succeeds and returns public customer projection
        verifySpy.mockImplementationOnce(
          async () =>
            ({
              getPayload: () => ({
                sub: 'google-3',
                email: 'verified@example.com',
                email_verified: true,
                given_name: 'Ayşe',
                family_name: 'Kaya',
              }),
            }) as any,
        );
        tx.customer.findUnique.mockResolvedValueOnce({
          id: 'cust-g-1',
          email: 'verified@example.com',
          googleId: 'google-3',
          firstName: 'Ayşe',
          lastName: 'Kaya',
          phone: null,
          isActive: true,
          password: 'hashed-password',
          emailVerifiedAt: new Date(),
          notes: 'secret',
          totalSpent: 1000,
        });

        const res = await authService.loginGoogle({
          idToken: 'verified-token',
        });
        expect(res.accessToken).toBe('mock-jwt-token');
        expect(res.customer).toEqual({
          id: 'cust-g-1',
          firstName: 'Ayşe',
          lastName: 'Kaya',
          email: 'verified@example.com',
          phone: null,
          emailVerified: true,
          hasPassword: true,
          marketingConsent: false,
        });
        expect(res.customer).not.toHaveProperty('password');
        expect(res.customer).not.toHaveProperty('notes');
      } finally {
        verifySpy.mockRestore();
      }
    });

    it('A6 - validates checkout/cart DTO bounds, allowed payment methods, and checkout throttle', async () => {
      const pipe = new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      });

      const validItem = {
        variantId: '11111111-1111-4111-8111-111111111111',
        quantity: 1,
      };
      const validAddress = {
        fullName: 'Ayşe Yılmaz',
        phone: '05551234567',
        email: 'ayse@example.com',
        address: 'Moda Cad. No:10',
        city: 'İstanbul',
        district: 'Kadıköy',
      };

      // Empty items rejected on UpdateCartDto & CheckoutDto
      await expect(
        pipe.transform(
          { items: [] },
          { type: 'body', metatype: UpdateCartDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        pipe.transform(
          {
            items: [],
            shippingAddress: validAddress,
            paymentMethod: PaymentMethod.CASH,
          },
          { type: 'body', metatype: CheckoutDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      // > 50 items rejected
      await expect(
        pipe.transform(
          {
            items: Array.from({ length: 51 }, () => validItem),
            shippingAddress: validAddress,
            paymentMethod: PaymentMethod.CASH,
          },
          { type: 'body', metatype: CheckoutDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      // quantity > 99 rejected
      await expect(
        pipe.transform(
          {
            items: [{ ...validItem, quantity: 100 }],
            shippingAddress: validAddress,
            paymentMethod: PaymentMethod.CASH,
          },
          { type: 'body', metatype: CheckoutDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      // Oversized strings rejected
      await expect(
        pipe.transform(
          {
            items: [validItem],
            shippingAddress: { ...validAddress, fullName: 'A'.repeat(101) },
            paymentMethod: PaymentMethod.CASH,
          },
          { type: 'body', metatype: CheckoutDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        pipe.transform(
          {
            items: [validItem],
            shippingAddress: { ...validAddress, address: 'B'.repeat(501) },
            paymentMethod: PaymentMethod.CASH,
          },
          { type: 'body', metatype: CheckoutDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        pipe.transform(
          {
            items: [validItem],
            shippingAddress: { ...validAddress, phone: '5'.repeat(21) },
            paymentMethod: PaymentMethod.CASH,
          },
          { type: 'body', metatype: CheckoutDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        pipe.transform(
          {
            items: [validItem],
            shippingAddress: validAddress,
            paymentMethod: PaymentMethod.CASH,
            notes: 'N'.repeat(1001),
          },
          { type: 'body', metatype: CheckoutDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      // Disallowed paymentMethod rejected
      await expect(
        pipe.transform(
          {
            items: [validItem],
            shippingAddress: validAddress,
            paymentMethod: PaymentMethod.DEBIT_CARD,
          },
          { type: 'body', metatype: CheckoutDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      // Valid payload passes
      const transformed = await pipe.transform(
        {
          items: [validItem],
          shippingAddress: validAddress,
          paymentMethod: PaymentMethod.BANK_TRANSFER,
          notes: 'Kapıya bırakın',
          legalConsent: VALID_LEGAL_CONSENT,
        },
        { type: 'body', metatype: CheckoutDto },
      );
      expect(transformed.paymentMethod).toBe(PaymentMethod.BANK_TRANSFER);

      // Checkout throttle metadata: 5/60s
      const checkoutHandler = StorefrontController.prototype.checkout;
      expect(
        Reflect.getMetadata('THROTTLER:LIMITdefault', checkoutHandler),
      ).toBe(5);
      expect(Reflect.getMetadata('THROTTLER:TTLdefault', checkoutHandler)).toBe(
        60000,
      );
    });

    it('A7 - streams customer invoice PDF with ownership/eligibility checks and sanitized filename', async () => {
      // Other customer's order -> 404
      prisma.order.findFirst.mockResolvedValueOnce(null);
      await expect(
        service.getOrderInvoicePdf('cust-other', 'ord-owned-by-someone-else'),
      ).rejects.toThrow(NotFoundException);

      // Eligible order without existing invoice -> creates invoice & returns sanitized filename
      prisma.order.findFirst.mockResolvedValueOnce({
        id: 'ord-pdf-1',
        orderNumber: 'PM-2026/001',
        status: OrderStatus.COMPLETED,
        paymentStatus: PaymentStatus.COMPLETED,
        invoice: null,
      });
      invoicesService.create.mockResolvedValueOnce({ id: 'inv-new-1' });
      invoicesService.getPdfPath.mockResolvedValueOnce(
        '/srv/uploads/invoices/invoice-1.pdf',
      );

      const pdfMeta = await service.getOrderInvoicePdf('cust-1', 'ord-pdf-1');
      expect(invoicesService.create).toHaveBeenCalledWith({
        orderId: 'ord-pdf-1',
      });
      expect(pdfMeta).toEqual({
        filePath: '/srv/uploads/invoices/invoice-1.pdf',
        filename: 'fatura-PM-2026001.pdf',
      });

      // Controller streams PDF with proper headers and raw PDF bytes
      const tmpPdfPath = path.join(
        os.tmpdir(),
        `peyker-test-invoice-${Date.now()}.pdf`,
      );
      fs.writeFileSync(tmpPdfPath, '%PDF-1.4\n%test-invoice-content');

      try {
        const headers: Record<string, string> = {};
        const output = new PassThrough();
        const chunks: Buffer[] = [];
        output.on('data', (chunk: Buffer) => chunks.push(chunk));
        const streamDone = new Promise<void>((resolve, reject) => {
          output.on('end', resolve);
          output.on('error', reject);
        });

        const res = Object.assign(output, {
          setHeader: jest.fn((name: string, value: string) => {
            headers[name] = value;
          }),
        }) as unknown as Response;

        const controller = new StorefrontController(
          {
            getOrderInvoicePdf: jest.fn().mockResolvedValue({
              filePath: tmpPdfPath,
              filename: pdfMeta.filename,
            }),
          } as unknown as StorefrontService,
          {} as any,
        );

        await controller.downloadOrderInvoicePdf(
          { user: { id: 'cust-1' } },
          'ord-pdf-1',
          res,
        );
        await streamDone;

        expect(headers['Content-Type']).toBe('application/pdf');
        expect(headers['Content-Disposition']).toBe(
          'attachment; filename="fatura-PM-2026001.pdf"',
        );
        expect(Buffer.concat(chunks).toString('utf8')).toBe(
          '%PDF-1.4\n%test-invoice-content',
        );

        // Missing file on disk throws NotFoundException (404 JSON via HttpExceptionFilter)
        const missingController = new StorefrontController(
          {
            getOrderInvoicePdf: jest.fn().mockResolvedValue({
              filePath: `${tmpPdfPath}.missing`,
              filename: pdfMeta.filename,
            }),
          } as unknown as StorefrontService,
          {} as any,
        );

        await expect(
          missingController.downloadOrderInvoicePdf(
            { user: { id: 'cust-1' } },
            'ord-pdf-1',
            res,
          ),
        ).rejects.toThrow(NotFoundException);
      } finally {
        if (fs.existsSync(tmpPdfPath)) {
          fs.unlinkSync(tmpPdfPath);
        }
      }
    });
  });

  describe('F1b - payment-status, canRetryPayment, expectedTotal, Idempotency-Key & card email gating', () => {
    const validShippingAddress = {
      fullName: 'Ayşe Demir',
      phone: '05321234567',
      email: 'ayse@example.com',
      address: 'Bağdat Cd. No:12',
      district: 'Kadıköy',
      city: 'İstanbul',
    };

    const createServiceWithMocks = (opts?: {
      emailService?: { sendOrderConfirmation: jest.Mock };
      redisService?: Partial<RedisService>;
      ordersService?: unknown;
    }) => {
      const emailMock = opts?.emailService ?? {
        sendOrderConfirmation: jest.fn().mockResolvedValue(true),
      };
      const completeCompanyInfo = buildCompanyInfo({
        legalName: 'Peyker Moda Tekstil Ltd. Şti.',
        tradeName: 'Peyker Moda',
        mersisNo: '0123456789012345',
        taxOffice: 'Kadıköy Vergi Dairesi',
        taxNumber: '1234567890',
        tradeRegistryNo: '123456-5',
        address: 'Bağdat Cad. No:123',
        city: 'İstanbul',
        district: 'Kadıköy',
        postalCode: '34710',
        phone: '+90 216 555 00 00',
        email: 'info@peykermoda.com',
        kepAddress: '',
        returnAddress: '',
        customerServiceHours: 'Hafta içi 09:00–18:00',
        websiteUrl: 'https://peykermoda.com',
        cargoCompany: 'Yurtiçi Kargo',
        returnShippingPolicy:
          'Anlaşmalı kargo firmamız ile iade gönderimi ücretsizdir.',
      });
      const svc = new StorefrontService(
        prisma as unknown as PrismaService,
        campaignsService as unknown as CampaignsService,
        emailMock as any,
        jwtService as any,
        configService as any,
        {} as any,
        {} as any,
        invoicesService as any,
        returnsService as any,
        priceListsService as unknown as PriceListsService,
        {} as any,
        {
          sign: jest.fn((orderId: string) => `signed-ps:${orderId}`),
        } as unknown as PaymentSessionTokenService,
        paymentService as unknown as PaymentService,
        taxSettingsService as unknown as TaxSettingsService,
        opts?.redisService as unknown as RedisService | undefined,
        undefined,
        {
          getCompanyInfo: jest.fn().mockResolvedValue(completeCompanyInfo),
          assertCompleteForOrders: jest.fn(),
        } as unknown as CompanyInfoService,
        undefined,
        opts?.ordersService as any,
      );
      return { svc, emailMock };
    };

    it('GET /store/orders/:id/payment-status returns PAID, PENDING, FAILED, CANCELLED and enforces ownership (404)', async () => {
      const futureRes = new Date(Date.now() + 60 * 60_000);

      // 1) PAID
      prisma.order.findFirst.mockResolvedValueOnce({
        id: 'ord-paid',
        orderNumber: 'PM-PAID-1',
        status: OrderStatus.CONFIRMED,
        paymentStatus: PaymentStatus.COMPLETED,
        totalAmount: 250,
        paidAmount: 250,
        reservationExpiresAt: null,
        payments: [
          {
            method: PaymentMethod.CREDIT_CARD,
            kind: PaymentKind.CHARGE,
            status: PaymentStatus.COMPLETED,
          },
        ],
        paymentAttempts: [
          {
            status: PaymentAttemptStatus.SUCCEEDED,
            expiresAt: futureRes,
            createdAt: new Date(),
          },
        ],
      });
      const paidRes = await service.getOrderPaymentStatus('cust-1', 'ord-paid');
      expect(prisma.order.findFirst).toHaveBeenCalledWith({
        where: {
          customerId: 'cust-1',
          OR: [{ id: 'ord-paid' }, { orderNumber: 'ord-paid' }],
        },
        select: STOREFRONT_ORDER_PAYMENT_STATUS_SELECT,
      });
      expect(paidRes).toEqual({
        orderId: 'ord-paid',
        orderNumber: 'PM-PAID-1',
        paymentMethod: PaymentMethod.CREDIT_CARD,
        totalAmount: 250,
        paymentState: 'PAID',
        canRetryPayment: false,
        reservationExpiresAt: null,
      });

      // 2) PENDING (unexpired INITIALIZED attempt -> canRetryPayment: false)
      prisma.order.findFirst.mockResolvedValueOnce({
        id: 'ord-pending-init',
        orderNumber: 'PM-PEND-1',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 300,
        paidAmount: 0,
        reservationExpiresAt: futureRes,
        payments: [
          {
            method: PaymentMethod.CREDIT_CARD,
            kind: PaymentKind.CHARGE,
            status: PaymentStatus.PENDING,
          },
        ],
        paymentAttempts: [
          {
            status: PaymentAttemptStatus.INITIALIZED,
            expiresAt: new Date(Date.now() + 20 * 60_000),
            createdAt: new Date(),
          },
        ],
      });
      const pendingInitRes = await service.getOrderPaymentStatus(
        'cust-1',
        'PM-PEND-1',
      );
      expect(pendingInitRes).toEqual({
        orderId: 'ord-pending-init',
        orderNumber: 'PM-PEND-1',
        paymentMethod: PaymentMethod.CREDIT_CARD,
        totalAmount: 300,
        paymentState: 'PENDING',
        canRetryPayment: false,
        reservationExpiresAt: futureRes.toISOString(),
      });

      // 3) PENDING (card order not started yet -> canRetryPayment: true)
      prisma.order.findFirst.mockResolvedValueOnce({
        id: 'ord-pending-new',
        orderNumber: 'PM-PEND-2',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 300,
        paidAmount: 0,
        reservationExpiresAt: futureRes,
        payments: [
          {
            method: PaymentMethod.CREDIT_CARD,
            kind: PaymentKind.CHARGE,
            status: PaymentStatus.PENDING,
          },
        ],
        paymentAttempts: [],
      });
      const pendingNewRes = await service.getOrderPaymentStatus(
        'cust-1',
        'ord-pending-new',
      );
      expect(pendingNewRes.paymentState).toBe('PENDING');
      expect(pendingNewRes.canRetryPayment).toBe(true);

      // 4) FAILED (latest attempt FAILED, no open attempt -> canRetryPayment: true)
      prisma.order.findFirst.mockResolvedValueOnce({
        id: 'ord-failed-1',
        orderNumber: 'PM-FAIL-1',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 300,
        paidAmount: 0,
        reservationExpiresAt: futureRes,
        payments: [
          {
            method: PaymentMethod.CREDIT_CARD,
            kind: PaymentKind.CHARGE,
            status: PaymentStatus.PENDING,
          },
        ],
        paymentAttempts: [
          {
            status: PaymentAttemptStatus.FAILED,
            expiresAt: new Date(Date.now() - 60_000),
            createdAt: new Date(),
          },
        ],
      });
      const failedRes = await service.getOrderPaymentStatus(
        'cust-1',
        'ord-failed-1',
      );
      expect(failedRes.paymentState).toBe('FAILED');
      expect(failedRes.canRetryPayment).toBe(true);

      // 5) FAILED (latest attempt EXPIRED, no open attempt)
      prisma.order.findFirst.mockResolvedValueOnce({
        id: 'ord-expired-1',
        orderNumber: 'PM-EXP-1',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 300,
        paidAmount: 0,
        reservationExpiresAt: futureRes,
        payments: [
          {
            method: PaymentMethod.CREDIT_CARD,
            kind: PaymentKind.CHARGE,
            status: PaymentStatus.PENDING,
          },
        ],
        paymentAttempts: [
          {
            status: PaymentAttemptStatus.EXPIRED,
            expiresAt: new Date(Date.now() - 60_000),
            createdAt: new Date(),
          },
        ],
      });
      const expiredRes = await service.getOrderPaymentStatus(
        'cust-1',
        'ord-expired-1',
      );
      expect(expiredRes.paymentState).toBe('FAILED');
      expect(expiredRes.canRetryPayment).toBe(true);

      // 6) CANCELLED
      prisma.order.findFirst.mockResolvedValueOnce({
        id: 'ord-cancelled-1',
        orderNumber: 'PM-CAN-1',
        status: OrderStatus.CANCELLED,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 300,
        paidAmount: 0,
        reservationExpiresAt: null,
        payments: [
          {
            method: PaymentMethod.CREDIT_CARD,
            kind: PaymentKind.CHARGE,
            status: PaymentStatus.PENDING,
          },
        ],
        paymentAttempts: [],
      });
      const cancelledRes = await service.getOrderPaymentStatus(
        'cust-1',
        'ord-cancelled-1',
      );
      expect(cancelledRes.paymentState).toBe('CANCELLED');
      expect(cancelledRes.canRetryPayment).toBe(false);

      // 7) Another customer's order -> 404 NotFoundException
      prisma.order.findFirst.mockResolvedValueOnce(null);
      await expect(
        service.getOrderPaymentStatus('cust-other', 'ord-paid'),
      ).rejects.toThrow(NotFoundException);
    });

    it('canRetryOrderPayment handles all edge cases and is exposed consistently on GET /store/orders', async () => {
      const now = new Date('2026-12-06T12:00:00.000Z');
      const base = {
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        paidAmount: 0,
        reservationExpiresAt: new Date(now.getTime() + 10 * 60_000),
        payments: [
          {
            method: PaymentMethod.CREDIT_CARD,
            kind: PaymentKind.CHARGE,
            status: PaymentStatus.PENDING,
          },
        ],
        paymentAttempts: [] as Array<{
          status: PaymentAttemptStatus;
          expiresAt: Date;
          createdAt: Date;
        }>,
      };

      expect(canRetryOrderPayment(base, now)).toBe(true);

      // CASH / BANK_TRANSFER -> false
      expect(
        canRetryOrderPayment(
          {
            ...base,
            payments: [
              {
                method: PaymentMethod.CASH,
                kind: PaymentKind.CHARGE,
                status: PaymentStatus.PENDING,
              },
            ],
          },
          now,
        ),
      ).toBe(false);
      expect(
        canRetryOrderPayment(
          {
            ...base,
            payments: [
              {
                method: PaymentMethod.BANK_TRANSFER,
                kind: PaymentKind.CHARGE,
                status: PaymentStatus.PENDING,
              },
            ],
          },
          now,
        ),
      ).toBe(false);

      // paidAmount > 0 -> false
      expect(canRetryOrderPayment({ ...base, paidAmount: 10 }, now)).toBe(
        false,
      );

      // reservationExpiresAt <= now + 5m or null -> false
      expect(
        canRetryOrderPayment(
          {
            ...base,
            reservationExpiresAt: new Date(now.getTime() + 5 * 60_000),
          },
          now,
        ),
      ).toBe(false);
      expect(
        canRetryOrderPayment({ ...base, reservationExpiresAt: null }, now),
      ).toBe(false);

      // Open unexpired INITIALIZED attempt -> false
      expect(
        canRetryOrderPayment(
          {
            ...base,
            paymentAttempts: [
              {
                status: PaymentAttemptStatus.INITIALIZED,
                expiresAt: new Date(now.getTime() + 60_000),
                createdAt: now,
              },
            ],
          },
          now,
        ),
      ).toBe(false);

      // Expired INITIALIZED attempt (token expired) -> true
      expect(
        canRetryOrderPayment(
          {
            ...base,
            paymentAttempts: [
              {
                status: PaymentAttemptStatus.INITIALIZED,
                expiresAt: new Date(now.getTime() - 1000),
                createdAt: new Date(now.getTime() - 40 * 60_000),
              },
            ],
          },
          now,
        ),
      ).toBe(true);

      // GET /store/orders includes canRetryPayment using same logic
      prisma.order.findMany.mockResolvedValueOnce([
        {
          id: 'ord-retry-ok',
          orderNumber: 'PM-RETRY-1',
          status: OrderStatus.PENDING,
          paymentStatus: PaymentStatus.PENDING,
          subtotal: 200,
          discountAmount: 0,
          shippingCost: 29.99,
          totalAmount: 229.99,
          paidAmount: 0,
          reservationExpiresAt: new Date(Date.now() + 30 * 60_000),
          createdAt: new Date(),
          updatedAt: new Date(),
          items: [],
          payments: [
            {
              method: PaymentMethod.CREDIT_CARD,
              kind: PaymentKind.CHARGE,
              status: PaymentStatus.PENDING,
              amount: 229.99,
            },
          ],
          paymentAttempts: [
            {
              status: PaymentAttemptStatus.FAILED,
              expiresAt: new Date(Date.now() - 60_000),
              createdAt: new Date(),
            },
          ],
        },
      ]);

      const customerOrders = await service.getCustomerOrders('cust-1');
      expect(customerOrders[0].canRetryPayment).toBe(true);
    });

    it('POST /store/checkout rejects expectedTotal mismatch (>0.009) with 409 PRICE_CHANGED and accepts within tolerance', async () => {
      setupProductMocks({
        id: 'prod-price-1',
        name: 'Tunik',
        slug: 'tunik',
        basePrice: 600,
        salePrice: null,
        categoryId: 'cat-1',
      });

      // Mismatch -> 409 ConflictException with code & currentTotal
      try {
        await service.checkout(
          {
            items: [{ variantId: 'var-1', quantity: 1 }],
            shippingAddress: validShippingAddress,
            paymentMethod: PaymentMethod.CASH,
            expectedTotal: 550,
            legalConsent: VALID_LEGAL_CONSENT,
          },
          'cust-1',
        );
        fail('Expected ConflictException');
      } catch (err) {
        expect(err).toBeInstanceOf(ConflictException);
        expect((err as ConflictException).getResponse()).toEqual({
          message: 'Sepet tutarı değişti. Lütfen güncel tutarı kontrol edin.',
          code: 'PRICE_CHANGED',
          currentTotal: 600,
        });
      }
      expect(tx.order.create).not.toHaveBeenCalled();

      // Within tolerance (0.005 <= 0.009) -> succeeds
      const okRes = await service.checkout(
        {
          items: [{ variantId: 'var-1', quantity: 1 }],
          shippingAddress: validShippingAddress,
          paymentMethod: PaymentMethod.CASH,
          expectedTotal: 600.005,
          legalConsent: VALID_LEGAL_CONSENT,
        },
        'cust-1',
      );
      expect(okRes.success).toBe(true);
      expect(tx.order.create).toHaveBeenCalledTimes(1);

      // DTO validation: negative expectedTotal rejected
      const pipe = new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      });
      await expect(
        pipe.transform(
          {
            items: [
              {
                variantId: '11111111-1111-4111-8111-111111111111',
                quantity: 1,
              },
            ],
            shippingAddress: validShippingAddress,
            paymentMethod: PaymentMethod.CASH,
            expectedTotal: -10,
          },
          { type: 'body', metatype: CheckoutDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('POST /store/checkout Idempotency-Key: returns cached response on repeat, 409 CHECKOUT_IN_PROGRESS on concurrent, and skips safely when Redis unavailable', async () => {
      const store = new Map<string, string>();
      const redisMock = {
        isAvailable: jest.fn().mockReturnValue(true),
        setIfNotExists: jest.fn(async (key: string, value: string) => {
          if (store.has(key)) return false;
          store.set(key, value);
          return true;
        }),
        get: jest.fn(async (key: string) => store.get(key) ?? null),
        set: jest.fn(async (key: string, value: string) => {
          store.set(key, value);
        }),
        del: jest.fn(async (key: string) => {
          store.delete(key);
        }),
      };

      const { svc } = createServiceWithMocks({ redisService: redisMock });
      setupProductMocks({
        id: 'prod-idem-1',
        name: 'Kaban',
        slug: 'kaban',
        basePrice: 600,
        salePrice: null,
        categoryId: 'cat-1',
      });

      const key1 = '11111111-2222-4333-8444-555555555555';
      const dto: CheckoutDto = {
        items: [{ variantId: 'var-1', quantity: 1 }],
        shippingAddress: validShippingAddress,
        paymentMethod: PaymentMethod.CASH,
        legalConsent: VALID_LEGAL_CONSENT,
      };

      // 1) İlk istek sipariş oluşturur ve yanıtı 24 saat (86400s) cache'ler
      const firstRes = await svc.checkout(dto, 'cust-1', null, key1);
      expect(tx.order.create).toHaveBeenCalledTimes(1);
      expect(redisMock.set).toHaveBeenCalledWith(
        `checkout:idempotency:customer:cust-1:${key1}`,
        expect.any(String),
        86400,
      );

      // 2) Aynı key ile ikinci istek yeni sipariş OLUŞTURMAZ, aynı yanıtı döner
      const secondRes = await svc.checkout(dto, 'cust-1', null, key1);
      expect(tx.order.create).toHaveBeenCalledTimes(1);
      expect(secondRes).toEqual(JSON.parse(JSON.stringify(firstRes)));

      // 3) Eşzamanlı aynı key (IN_PROGRESS) -> 409 CHECKOUT_IN_PROGRESS
      const keyConcurrent = '22222222-2222-4333-8444-555555555555';
      store.set(
        `checkout:idempotency:customer:cust-1:${keyConcurrent}`,
        JSON.stringify({ status: 'IN_PROGRESS' }),
      );
      try {
        await svc.checkout(dto, 'cust-1', null, keyConcurrent);
        fail('Expected ConflictException CHECKOUT_IN_PROGRESS');
      } catch (err) {
        expect(err).toBeInstanceOf(ConflictException);
        expect((err as ConflictException).getResponse()).toMatchObject({
          code: 'CHECKOUT_IN_PROGRESS',
        });
      }

      // 4) Geçersiz Idempotency-Key formatı -> 400 BadRequestException
      await expect(
        svc.checkout(dto, 'cust-1', null, 'not-a-uuid'),
      ).rejects.toBeInstanceOf(BadRequestException);

      // 5) Redis erişilemez (isAvailable=false) -> checkout engellenmez, normal çalışır
      redisMock.isAvailable.mockReturnValueOnce(false);
      const noRedisRes = await svc.checkout(
        dto,
        'cust-1',
        null,
        '33333333-2222-4333-8444-555555555555',
      );
      expect(noRedisRes.success).toBe(true);
      expect(tx.order.create).toHaveBeenCalledTimes(2);

      // 6) Redis servisi hiç yoksa (undefined) -> checkout engellenmez
      const { svc: svcNoRedis } = createServiceWithMocks();
      const withoutRedisRes = await svcNoRedis.checkout(
        dto,
        'cust-1',
        null,
        '44444444-2222-4333-8444-555555555555',
      );
      expect(withoutRedisRes.success).toBe(true);
      expect(tx.order.create).toHaveBeenCalledTimes(3);
    });

    it('POST /store/checkout skips confirmation email for CREDIT_CARD and sends it for CASH / BANK_TRANSFER', async () => {
      const { svc, emailMock } = createServiceWithMocks();
      setupProductMocks({
        id: 'prod-email-1',
        name: 'Etek',
        slug: 'etek',
        basePrice: 600,
        salePrice: null,
        categoryId: 'cat-1',
      });

      // CREDIT_CARD -> checkout'ta e-posta GİTMEZ
      await svc.checkout(
        {
          items: [{ variantId: 'var-1', quantity: 1 }],
          shippingAddress: validShippingAddress,
          paymentMethod: PaymentMethod.CREDIT_CARD,
          legalConsent: VALID_LEGAL_CONSENT,
        },
        'cust-1',
      );
      expect(emailMock.sendOrderConfirmation).not.toHaveBeenCalled();

      // CASH -> checkout'ta e-posta GİDER
      await svc.checkout(
        {
          items: [{ variantId: 'var-1', quantity: 1 }],
          shippingAddress: validShippingAddress,
          paymentMethod: PaymentMethod.CASH,
          legalConsent: VALID_LEGAL_CONSENT,
        },
        'cust-1',
      );
      expect(emailMock.sendOrderConfirmation).toHaveBeenCalledTimes(1);

      // BANK_TRANSFER -> checkout'ta e-posta GİDER
      await svc.checkout(
        {
          items: [{ variantId: 'var-1', quantity: 1 }],
          shippingAddress: validShippingAddress,
          paymentMethod: PaymentMethod.BANK_TRANSFER,
          legalConsent: VALID_LEGAL_CONSENT,
        },
        'cust-1',
      );
      expect(emailMock.sendOrderConfirmation).toHaveBeenCalledTimes(2);
    });

    it('POST /store/checkout validates Turkish mobile phone BEFORE creating order for CREDIT_CARD (Y3)', async () => {
      const { svc } = createServiceWithMocks();
      setupProductMocks({
        id: 'prod-phone-1',
        name: 'Ceket',
        slug: 'ceket',
        basePrice: 600,
        salePrice: null,
        categoryId: 'cat-1',
      });

      await expect(
        svc.checkout(
          {
            items: [{ variantId: 'var-1', quantity: 1 }],
            shippingAddress: {
              ...validShippingAddress,
              phone: '02121234567',
            },
            paymentMethod: PaymentMethod.CREDIT_CARD,
            legalConsent: VALID_LEGAL_CONSENT,
          },
          'cust-1',
        ),
      ).rejects.toThrow(
        new BadRequestException(
          'Kartla ödeme için geçerli bir cep telefonu numarası gerekli (05XX XXX XX XX)',
        ),
      );
      expect(tx.order.create).not.toHaveBeenCalled();

      // CASH ile sabit hat engellenmez
      const cashRes = await svc.checkout(
        {
          items: [{ variantId: 'var-1', quantity: 1 }],
          shippingAddress: {
            ...validShippingAddress,
            phone: '02121234567',
          },
          paymentMethod: PaymentMethod.CASH,
          legalConsent: VALID_LEGAL_CONSENT,
        },
        'cust-1',
      );
      expect(cashRes.success).toBe(true);
      expect(tx.order.create).toHaveBeenCalledTimes(1);
    });

    it('resolveOrderPaymentState and canRetryOrderPayment handle terminal/refund/succeeded attempts (O1)', () => {
      const now = new Date('2026-12-06T12:00:00.000Z');
      const base = {
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        paidAmount: 0,
        reservationExpiresAt: new Date(now.getTime() + 15 * 60_000),
        payments: [
          {
            method: PaymentMethod.CREDIT_CARD,
            kind: PaymentKind.CHARGE,
            status: PaymentStatus.PENDING,
          },
        ],
      };

      const failedAttemptStatuses = [
        PaymentAttemptStatus.FAILED,
        PaymentAttemptStatus.EXPIRED,
        PaymentAttemptStatus.CANCELLED,
        PaymentAttemptStatus.REFUNDED,
        PaymentAttemptStatus.REFUND_REQUIRED,
        PaymentAttemptStatus.REFUND_IN_PROGRESS,
      ];

      for (const status of failedAttemptStatuses) {
        expect(
          resolveOrderPaymentState(
            {
              ...base,
              paymentAttempts: [
                {
                  status,
                  expiresAt: new Date(now.getTime() - 60_000),
                  createdAt: now,
                },
              ],
            },
            now,
          ),
        ).toBe('FAILED');
      }

      const blockingStatuses = [
        PaymentAttemptStatus.REFUND_REQUIRED,
        PaymentAttemptStatus.REFUND_IN_PROGRESS,
        PaymentAttemptStatus.SUCCEEDED,
      ];

      for (const blockingStatus of blockingStatuses) {
        expect(
          canRetryOrderPayment(
            {
              ...base,
              paymentAttempts: [
                {
                  status: PaymentAttemptStatus.FAILED,
                  expiresAt: new Date(now.getTime() - 10_000),
                  createdAt: new Date(now.getTime() - 1_000),
                },
                {
                  status: blockingStatus,
                  expiresAt: new Date(now.getTime() - 60_000),
                  createdAt: new Date(now.getTime() - 60_000),
                },
              ],
            },
            now,
          ),
        ).toBe(false);
      }
    });

    it('POST /store/checkout retries Redis idempotency write once on failure and logs error if retry fails (D1)', async () => {
      const redisMock = {
        isAvailable: jest.fn().mockReturnValue(true),
        setIfNotExists: jest.fn().mockResolvedValue(true),
        get: jest.fn().mockResolvedValue(null),
        set: jest
          .fn()
          .mockRejectedValueOnce(new Error('transient redis timeout'))
          .mockResolvedValueOnce(undefined),
        del: jest.fn().mockResolvedValue(undefined),
      };

      const { svc } = createServiceWithMocks({ redisService: redisMock });
      const errorSpy = jest
        .spyOn((svc as any).logger, 'error')
        .mockImplementation(() => undefined);

      setupProductMocks({
        id: 'prod-idem-retry-1',
        name: 'Kazak',
        slug: 'kazak',
        basePrice: 600,
        salePrice: null,
        categoryId: 'cat-1',
      });

      const dto: CheckoutDto = {
        items: [{ variantId: 'var-1', quantity: 1 }],
        shippingAddress: validShippingAddress,
        paymentMethod: PaymentMethod.CASH,
        legalConsent: VALID_LEGAL_CONSENT,
      };

      // 1) İlk yazım hata verirse bir kez daha dener ve başarılı olursa error loglamaz
      const res1 = await svc.checkout(
        dto,
        'cust-1',
        null,
        '55555555-2222-4333-8444-555555555555',
      );
      expect(res1.success).toBe(true);
      expect(redisMock.set).toHaveBeenCalledTimes(2);
      expect(errorSpy).not.toHaveBeenCalled();

      // 2) İkinci deneme de başarısız olursa error loglar ama checkout sonucunu döner
      redisMock.set
        .mockRejectedValueOnce(new Error('redis down 1'))
        .mockRejectedValueOnce(new Error('redis down 2'));

      const res2 = await svc.checkout(
        dto,
        'cust-1',
        null,
        '66666666-2222-4333-8444-555555555555',
      );
      expect(res2.success).toBe(true);
      expect(redisMock.set).toHaveBeenCalledTimes(4);
      expect(errorSpy).toHaveBeenCalledTimes(1);
    });

    describe('F3e - idempotency request body signature', () => {
      const IDEM_KEY = '77777777-2222-4333-8444-555555555555';
      const buildRedisMock = () => {
        const store = new Map<string, string>();
        const redisMock = {
          isAvailable: jest.fn().mockReturnValue(true),
          setIfNotExists: jest.fn(async (key: string, value: string) => {
            if (store.has(key)) return false;
            store.set(key, value);
            return true;
          }),
          get: jest.fn(async (key: string) => store.get(key) ?? null),
          set: jest.fn(async (key: string, value: string) => {
            store.set(key, value);
          }),
          del: jest.fn(async (key: string) => {
            store.delete(key);
          }),
        };
        return { store, redisMock };
      };
      const baseDto = (): CheckoutDto => ({
        items: [{ variantId: 'var-1', quantity: 1 }],
        shippingAddress: validShippingAddress,
        paymentMethod: PaymentMethod.CASH,
        legalConsent: VALID_LEGAL_CONSENT,
      });
      const setupProduct = () =>
        setupProductMocks({
          id: 'prod-idem-hash-1',
          name: 'Kaban',
          slug: 'kaban-hash',
          basePrice: 600,
          salePrice: null,
          categoryId: 'cat-1',
        });

      it('stores a stable sha256 body hash in the record and replays the cached response for the same body regardless of key order', async () => {
        const { store, redisMock } = buildRedisMock();
        const { svc } = createServiceWithMocks({ redisService: redisMock });
        setupProduct();

        const dto = baseDto();
        const first = await svc.checkout(dto, 'cust-1', null, IDEM_KEY);
        expect(tx.order.create).toHaveBeenCalledTimes(1);

        const stored = JSON.parse(
          store.get(`checkout:idempotency:customer:cust-1:${IDEM_KEY}`)!,
        );
        expect(stored.status).toBe('COMPLETED');
        expect(stored.bodyHash).toMatch(/^[0-9a-f]{64}$/);

        // Aynı gövde, farklı anahtar sırası
        const reordered: CheckoutDto = {
          legalConsent: { ...VALID_LEGAL_CONSENT },
          paymentMethod: PaymentMethod.CASH,
          shippingAddress: { ...validShippingAddress },
          items: [{ quantity: 1, variantId: 'var-1' }],
        } as CheckoutDto;
        const replay = await svc.checkout(reordered, 'cust-1', null, IDEM_KEY);
        expect(tx.order.create).toHaveBeenCalledTimes(1);
        expect(replay).toEqual(JSON.parse(JSON.stringify(first)));
      });

      it('rejects same key + different body with 422 IDEMPOTENCY_KEY_REUSED (completed record)', async () => {
        const { redisMock } = buildRedisMock();
        const { svc } = createServiceWithMocks({ redisService: redisMock });
        setupProduct();

        await svc.checkout(baseDto(), 'cust-1', null, IDEM_KEY);
        const changed: CheckoutDto = {
          ...baseDto(),
          items: [{ variantId: 'var-1', quantity: 2 }],
        };

        try {
          await svc.checkout(changed, 'cust-1', null, IDEM_KEY);
          fail('Expected UnprocessableEntityException');
        } catch (err) {
          expect(err).toBeInstanceOf(UnprocessableEntityException);
          expect((err as UnprocessableEntityException).getStatus()).toBe(422);
          expect((err as UnprocessableEntityException).getResponse()).toEqual({
            code: 'IDEMPOTENCY_KEY_REUSED',
            message: 'Sipariş bilgileri değişti, lütfen tekrar deneyin.',
          });
        }
        expect(tx.order.create).toHaveBeenCalledTimes(1);
      });

      it('rejects same key + different body with 422 while the first request is IN_PROGRESS', async () => {
        const { store, redisMock } = buildRedisMock();
        const { svc } = createServiceWithMocks({ redisService: redisMock });
        setupProduct();
        store.set(
          `checkout:idempotency:customer:cust-1:${IDEM_KEY}`,
          JSON.stringify({
            status: 'IN_PROGRESS',
            bodyHash: 'a'.repeat(64),
          }),
        );

        await expect(
          svc.checkout(baseDto(), 'cust-1', null, IDEM_KEY),
        ).rejects.toBeInstanceOf(UnprocessableEntityException);
        expect(tx.order.create).not.toHaveBeenCalled();
      });

      it('keeps legacy behavior for records without a body hash (cached replay / in-progress 409)', async () => {
        const { store, redisMock } = buildRedisMock();
        const { svc } = createServiceWithMocks({ redisService: redisMock });
        setupProduct();

        const legacyResponse = {
          success: true,
          order: { id: 'ord-legacy', orderNumber: 'PM-LEGACY' },
          message: 'ok',
        };
        store.set(
          `checkout:idempotency:customer:cust-1:${IDEM_KEY}`,
          JSON.stringify({ status: 'COMPLETED', response: legacyResponse }),
        );
        await expect(
          svc.checkout(baseDto(), 'cust-1', null, IDEM_KEY),
        ).resolves.toEqual(legacyResponse);

        const legacyKey2 = '88888888-2222-4333-8444-555555555555';
        store.set(
          `checkout:idempotency:customer:cust-1:${legacyKey2}`,
          JSON.stringify({ status: 'IN_PROGRESS' }),
        );
        await expect(
          svc.checkout(baseDto(), 'cust-1', null, legacyKey2),
        ).rejects.toBeInstanceOf(ConflictException);
        expect(tx.order.create).not.toHaveBeenCalled();
      });
    });

    describe('F3e - POST /store/orders/:id/cancel-pending', () => {
      const buildOrdersService = (
        outcome: string = 'CANCELLED',
      ): { cancelUnpaidPendingOrder: jest.Mock } => ({
        cancelUnpaidPendingOrder: jest.fn().mockResolvedValue({ outcome }),
      });
      const setupReconcile = (orderConfirmed = false) => {
        const reconcileOrder = jest.fn().mockResolvedValue({
          orderConfirmed,
          hasPendingAttempt: !orderConfirmed,
          reconciledCount: 1,
        });
        (paymentService as any).reconcileOrder = reconcileOrder;
        return reconcileOrder;
      };
      const PAYMENT_PROCESSING_MESSAGE =
        'Siparişin ödemesi işleniyor veya tamamlandı; iptal edilemez.';

      it('cancels an unpaid PENDING order through the shared OrdersService method and returns { id, status }', async () => {
        const ordersService = buildOrdersService('CANCELLED');
        const reconcileOrder = setupReconcile(false);
        const { svc } = createServiceWithMocks({ ordersService });
        prisma.order.findFirst.mockResolvedValueOnce({
          id: 'ord-1',
          status: OrderStatus.PENDING,
        });

        await expect(
          svc.cancelPendingOrder('cust-1', 'ord-1'),
        ).resolves.toEqual({ id: 'ord-1', status: 'CANCELLED' });

        expect(prisma.order.findFirst).toHaveBeenCalledWith(
          expect.objectContaining({
            where: {
              customerId: 'cust-1',
              OR: [{ id: 'ord-1' }, { orderNumber: 'ord-1' }],
            },
          }),
        );
        expect(reconcileOrder).toHaveBeenCalledWith('ord-1');
        expect(ordersService.cancelUnpaidPendingOrder).toHaveBeenCalledWith(
          'ord-1',
          { trigger: 'CUSTOMER_REQUEST', customerId: 'cust-1' },
        );
      });

      it("returns 404 for another customer's (or unknown) order without cancelling", async () => {
        const ordersService = buildOrdersService();
        const { svc } = createServiceWithMocks({ ordersService });
        prisma.order.findFirst.mockResolvedValueOnce(null);

        await expect(
          svc.cancelPendingOrder('cust-1', 'ord-other'),
        ).rejects.toBeInstanceOf(NotFoundException);
        expect(ordersService.cancelUnpaidPendingOrder).not.toHaveBeenCalled();
      });

      it('is idempotent (200) when the order is already CANCELLED', async () => {
        const ordersService = buildOrdersService();
        const reconcileOrder = setupReconcile();
        const { svc } = createServiceWithMocks({ ordersService });
        prisma.order.findFirst.mockResolvedValueOnce({
          id: 'ord-1',
          status: OrderStatus.CANCELLED,
        });

        await expect(
          svc.cancelPendingOrder('cust-1', 'ord-1'),
        ).resolves.toEqual({ id: 'ord-1', status: 'CANCELLED' });
        expect(reconcileOrder).not.toHaveBeenCalled();
        expect(ordersService.cancelUnpaidPendingOrder).not.toHaveBeenCalled();
      });

      it('returns 409 with the Turkish message when reconcile confirms the payment (webhook delayed)', async () => {
        const ordersService = buildOrdersService();
        setupReconcile(true);
        const { svc } = createServiceWithMocks({ ordersService });
        prisma.order.findFirst.mockResolvedValueOnce({
          id: 'ord-1',
          status: OrderStatus.PENDING,
        });

        await expect(svc.cancelPendingOrder('cust-1', 'ord-1')).rejects.toThrow(
          new ConflictException(PAYMENT_PROCESSING_MESSAGE),
        );
        expect(ordersService.cancelUnpaidPendingOrder).not.toHaveBeenCalled();
      });

      it('returns 409 when the locked re-read finds payment completed/in progress (webhook race)', async () => {
        const ordersService = buildOrdersService('PAYMENT_IN_PROGRESS');
        setupReconcile(false);
        const { svc } = createServiceWithMocks({ ordersService });
        prisma.order.findFirst.mockResolvedValueOnce({
          id: 'ord-1',
          status: OrderStatus.PENDING,
        });

        await expect(svc.cancelPendingOrder('cust-1', 'ord-1')).rejects.toThrow(
          new ConflictException(PAYMENT_PROCESSING_MESSAGE),
        );
      });

      it('maps NOT_CANCELLABLE to 409 and a late ALREADY_CANCELLED to idempotent success; reconcile errors do not block cancellation', async () => {
        const ordersService = buildOrdersService('NOT_CANCELLABLE');
        const reconcileOrder = setupReconcile();
        reconcileOrder.mockRejectedValueOnce(new Error('iyzico timeout'));
        const { svc } = createServiceWithMocks({ ordersService });
        prisma.order.findFirst.mockResolvedValue({
          id: 'ord-1',
          status: OrderStatus.PENDING,
        });

        await expect(
          svc.cancelPendingOrder('cust-1', 'ord-1'),
        ).rejects.toBeInstanceOf(ConflictException);
        expect(ordersService.cancelUnpaidPendingOrder).toHaveBeenCalledTimes(1);

        ordersService.cancelUnpaidPendingOrder.mockResolvedValueOnce({
          outcome: 'ALREADY_CANCELLED',
        });
        await expect(
          svc.cancelPendingOrder('cust-1', 'ord-1'),
        ).resolves.toEqual({ id: 'ord-1', status: 'CANCELLED' });
      });

      it('is exposed as POST orders/:id/cancel-pending with CustomerJwt guard, 10/min throttle and 200 status', () => {
        const handler = StorefrontController.prototype.cancelPendingOrder;
        expect(Reflect.getMetadata('path', handler)).toBe(
          'orders/:id/cancel-pending',
        );
        expect(Reflect.getMetadata('method', handler)).toBe(1); // RequestMethod.POST
        expect(Reflect.getMetadata('__httpCode__', handler)).toBe(200);
        expect(Reflect.getMetadata('THROTTLER:LIMITdefault', handler)).toBe(10);
        expect(Reflect.getMetadata('THROTTLER:TTLdefault', handler)).toBe(
          60000,
        );
        const guards = Reflect.getMetadata('__guards__', handler) as Array<{
          name: string;
        }>;
        expect(guards.map((guard) => guard.name)).toContain(
          'CustomerJwtAuthGuard',
        );
      });
    });
  });

  describe('Faz 3 - Broken flows, DTO bounds & storefront contract compliance', () => {
    it('Item 1: calculateCart fetches all variants in one findMany (no N+1), returns unavailableItems & availableStock in soft mode, and throws 400 CART_ITEMS_UNAVAILABLE in strict mode', async () => {
      prisma.variant.findMany.mockResolvedValueOnce([
        {
          id: 'var-ok-big',
          size: 'M',
          color: 'Siyah',
          stock: 50,
          price: null,
          isActive: true,
          product: {
            id: 'prod-1',
            name: 'İpek Bluz',
            slug: 'ipek-bluz',
            images: ['/bluz.jpg'],
            basePrice: 400,
            salePrice: 300,
            categoryId: 'cat-1',
            isActive: true,
            deletedAt: null,
          },
        },
        {
          id: 'var-inactive',
          size: 'S',
          color: 'Beyaz',
          stock: 10,
          price: null,
          isActive: false,
          product: {
            id: 'prod-2',
            name: 'Pasif Etek',
            slug: 'pasif-etek',
            images: [],
            basePrice: 250,
            salePrice: null,
            categoryId: 'cat-1',
            isActive: true,
            deletedAt: null,
          },
        },
        {
          id: 'var-deleted',
          size: 'L',
          color: 'Kırmızı',
          stock: 5,
          price: null,
          isActive: true,
          product: {
            id: 'prod-3',
            name: 'Silinmiş Ceket',
            slug: 'silinmis-ceket',
            images: [],
            basePrice: 500,
            salePrice: null,
            categoryId: 'cat-1',
            isActive: true,
            deletedAt: new Date('2026-01-01T00:00:00.000Z'),
          },
        },
        {
          id: 'var-oos',
          size: 'M',
          color: 'Bej',
          stock: 0,
          price: null,
          isActive: true,
          product: {
            id: 'prod-4',
            name: 'Tükenen Pantolon',
            slug: 'tukenen-pantolon',
            images: [],
            basePrice: 350,
            salePrice: null,
            categoryId: 'cat-1',
            isActive: true,
            deletedAt: null,
          },
        },
        {
          id: 'var-low',
          size: 'S',
          color: 'Lacivert',
          stock: 2,
          price: null,
          isActive: true,
          product: {
            id: 'prod-5',
            name: 'Az Stoklu Elbise',
            slug: 'az-stoklu-elbise',
            images: [],
            basePrice: 600,
            salePrice: null,
            categoryId: 'cat-1',
            isActive: true,
            deletedAt: null,
          },
        },
      ]);

      const cartInput = [
        { variantId: 'var-ok-big', quantity: 2 },
        { variantId: 'var-missing', quantity: 1 },
        { variantId: 'var-inactive', quantity: 1 },
        { variantId: 'var-deleted', quantity: 1 },
        { variantId: 'var-oos', quantity: 1 },
        { variantId: 'var-low', quantity: 5 },
      ];

      const soft = await service.calculateCart(cartInput);

      expect(prisma.variant.findMany).toHaveBeenCalledTimes(1);
      expect(prisma.variant.findFirst).not.toHaveBeenCalled();

      // Only valid line enters items & totals, with availableStock capped at MAX_CART_LINE_QUANTITY
      expect(soft.items).toHaveLength(1);
      expect(soft.items[0]).toMatchObject({
        variantId: 'var-ok-big',
        quantity: 2,
        unitPrice: 300,
        total: 600,
        availableStock: MAX_CART_LINE_QUANTITY,
      });
      expect(soft.subtotal).toBe(600);
      expect(soft.unavailableItems).toEqual([
        expect.objectContaining({
          variantId: 'var-missing',
          reason: 'NOT_FOUND',
          requestedQuantity: 1,
          availableStock: 0,
          productName: null,
        }),
        expect.objectContaining({
          variantId: 'var-inactive',
          reason: 'INACTIVE',
          requestedQuantity: 1,
          availableStock: 0,
          productName: 'Pasif Etek',
        }),
        expect.objectContaining({
          variantId: 'var-deleted',
          reason: 'INACTIVE',
          requestedQuantity: 1,
          availableStock: 0,
          productName: 'Silinmiş Ceket',
        }),
        expect.objectContaining({
          variantId: 'var-oos',
          reason: 'OUT_OF_STOCK',
          requestedQuantity: 1,
          availableStock: 0,
          productName: 'Tükenen Pantolon',
        }),
        expect.objectContaining({
          variantId: 'var-low',
          reason: 'INSUFFICIENT_STOCK',
          requestedQuantity: 5,
          availableStock: 2,
          productName: 'Az Stoklu Elbise',
        }),
      ]);

      // Strict mode (used by checkout & legal checkout-preview) rejects with 400 CART_ITEMS_UNAVAILABLE
      prisma.variant.findMany.mockResolvedValueOnce([]);
      try {
        await service.calculateCheckoutPricing({
          items: [{ variantId: 'var-missing', quantity: 1 }],
        });
        fail('Expected strict availability error');
      } catch (error) {
        expect(error).toBeInstanceOf(BadRequestException);
        expect((error as BadRequestException).getResponse()).toEqual({
          code: 'CART_ITEMS_UNAVAILABLE',
          message: 'Sepetinizdeki bazı ürünler artık satın alınamıyor.',
          unavailableItems: [
            expect.objectContaining({
              variantId: 'var-missing',
              reason: 'NOT_FOUND',
              requestedQuantity: 1,
              availableStock: 0,
              productName: null,
            }),
          ],
        });
      }
    });

    it('Item 2 & 3: validates MAX_CART_LINE_QUANTITY=20, MAX_CART_LINES=50, address MaxLength bounds, blank profile names, and register password MinLength(8)', async () => {
      const pipe = new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      });
      const validUuid = '11111111-1111-4111-8111-111111111111';

      // Cart quantity: 20 OK, 21 rejected
      await expect(
        pipe.transform(
          {
            items: [{ variantId: validUuid, quantity: MAX_CART_LINE_QUANTITY }],
          },
          { type: 'body', metatype: UpdateCartDto },
        ),
      ).resolves.toBeDefined();

      await expect(
        pipe.transform(
          {
            items: [
              { variantId: validUuid, quantity: MAX_CART_LINE_QUANTITY + 1 },
            ],
          },
          { type: 'body', metatype: UpdateCartDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      // Cart lines: 51 rejected
      await expect(
        pipe.transform(
          {
            items: Array.from({ length: MAX_CART_LINES + 1 }, () => ({
              variantId: validUuid,
              quantity: 1,
            })),
          },
          { type: 'body', metatype: UpdateCartDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      // Address MaxLength bounds (title 50, fullName 60, address 300, city 60, district 60, phone 20)
      const validAddr = {
        title: 'Ev',
        fullName: 'Ayşe Yılmaz',
        phone: '05551234567',
        address: 'Moda Cad. No:1',
        city: 'İstanbul',
        district: 'Kadıköy',
      };
      await expect(
        pipe.transform(
          { ...validAddr, title: 'T'.repeat(51) },
          { type: 'body', metatype: CreateCustomerAddressDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        pipe.transform(
          { ...validAddr, fullName: 'A'.repeat(61) },
          { type: 'body', metatype: CreateCustomerAddressDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        pipe.transform(
          { ...validAddr, address: 'X'.repeat(301) },
          { type: 'body', metatype: CreateCustomerAddressDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        pipe.transform(
          { ...validAddr, city: 'C'.repeat(61) },
          { type: 'body', metatype: CreateCustomerAddressDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        pipe.transform(
          { ...validAddr, district: 'D'.repeat(61) },
          { type: 'body', metatype: CreateCustomerAddressDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      // UpdateCustomerProfileDto rejects blank/whitespace firstName & lastName
      await expect(
        pipe.transform(
          { firstName: '   ' },
          { type: 'body', metatype: UpdateCustomerProfileDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        pipe.transform(
          { lastName: '' },
          { type: 'body', metatype: UpdateCustomerProfileDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      // CustomerRegisterDto requires password MinLength(8)
      await expect(
        pipe.transform(
          {
            firstName: 'Ayşe',
            lastName: 'Yılmaz',
            email: 'ayse@example.com',
            password: '1234567',
            kvkkAcknowledged: true,
          },
          { type: 'body', metatype: CustomerRegisterDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        pipe.transform(
          {
            firstName: 'Ayşe',
            lastName: 'Yılmaz',
            email: '  Ayse@Example.COM  ',
            password: 'Password1!',
            kvkkAcknowledged: true,
          },
          { type: 'body', metatype: CustomerRegisterDto },
        ),
      ).resolves.toBeDefined();
    });

    it('Item 4: getProducts filters minPrice/maxPrice against final (discounted) price and returns pre-filter priceRange in meta', async () => {
      prisma.product.findMany.mockResolvedValueOnce([
        {
          id: 'prod-disc',
          name: 'İndirimli Elbise',
          slug: 'indirimli-elbise',
          basePrice: 1000,
          salePrice: 400, // finalPrice = 400
          categoryId: 'cat-1',
          images: [],
          createdAt: new Date('2026-02-01T00:00:00.000Z'),
          category: { id: 'cat-1', name: 'Elbise', slug: 'elbise' },
          variants: [
            { id: 'v1', size: 'M', color: 'Siyah', stock: 5, price: 1000 },
          ],
        },
        {
          id: 'prod-mid',
          name: 'Orta Elbise',
          slug: 'orta-elbise',
          basePrice: 700,
          salePrice: null, // finalPrice = 700
          categoryId: 'cat-1',
          images: [],
          createdAt: new Date('2026-02-02T00:00:00.000Z'),
          category: { id: 'cat-1', name: 'Elbise', slug: 'elbise' },
          variants: [
            { id: 'v2', size: 'L', color: 'Mavi', stock: 5, price: 700 },
          ],
        },
        {
          id: 'prod-high',
          name: 'Pahalı Elbise',
          slug: 'pahali-elbise',
          basePrice: 1500,
          salePrice: null, // finalPrice = 1500
          categoryId: 'cat-1',
          images: [],
          createdAt: new Date('2026-02-03T00:00:00.000Z'),
          category: { id: 'cat-1', name: 'Elbise', slug: 'elbise' },
          variants: [
            { id: 'v3', size: 'S', color: 'Kırmızı', stock: 5, price: 1500 },
          ],
        },
      ]);

      const res = await service.getProducts({
        categorySlug: 'elbise',
        minPrice: 350,
        maxPrice: 500,
        page: 1,
        limit: 12,
      });

      // Only prod-disc (finalPrice=400, even though basePrice=1000) matches 350..500
      expect(res.data.map((p: any) => p.id)).toEqual(['prod-disc']);
      expect(res.meta.total).toBe(1);
      // priceRange reflects ALL products in the category scope BEFORE minPrice/maxPrice filter
      expect(res.meta.priceRange).toEqual({ min: 400, max: 1500 });

      // Empty scope returns { min: 0, max: 0 }
      prisma.product.findMany.mockResolvedValueOnce([]);
      const emptyRes = await service.getProducts({ categorySlug: 'bos' });
      expect(emptyRes.meta.priceRange).toEqual({ min: 0, max: 0 });
    });

    it('Item 5: sort=bestseller orders by non-cancelled/non-returned sold quantity with createdAt desc tie-breaker; GET detail does not increment viewCount and POST :slug/view increments with 30/min throttle & 204', async () => {
      prisma.product.findMany.mockResolvedValueOnce([
        {
          id: 'prod-old-tie',
          name: 'Eski Eşit',
          slug: 'eski-esit',
          basePrice: 200,
          salePrice: null,
          categoryId: 'cat-1',
          images: [],
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
          category: { id: 'cat-1', name: 'Elbise', slug: 'elbise' },
          variants: [],
        },
        {
          id: 'prod-new-tie',
          name: 'Yeni Eşit',
          slug: 'yeni-esit',
          basePrice: 200,
          salePrice: null,
          categoryId: 'cat-1',
          images: [],
          createdAt: new Date('2026-03-01T00:00:00.000Z'),
          category: { id: 'cat-1', name: 'Elbise', slug: 'elbise' },
          variants: [],
        },
        {
          id: 'prod-top',
          name: 'Çok Satan',
          slug: 'cok-satan',
          basePrice: 200,
          salePrice: null,
          categoryId: 'cat-1',
          images: [],
          createdAt: new Date('2025-12-01T00:00:00.000Z'),
          category: { id: 'cat-1', name: 'Elbise', slug: 'elbise' },
          variants: [],
        },
      ]);
      prisma.orderItem.groupBy.mockResolvedValueOnce([
        { variantId: 'v-top-1', _sum: { quantity: 7 } },
        { variantId: 'v-top-2', _sum: { quantity: 5 } },
        { variantId: 'v-tie-1', _sum: { quantity: 4 } },
        { variantId: 'v-tie-2', _sum: { quantity: 4 } },
      ]);
      prisma.variant.findMany.mockResolvedValueOnce([
        { id: 'v-top-1', productId: 'prod-top' },
        { id: 'v-top-2', productId: 'prod-top' },
        { id: 'v-tie-1', productId: 'prod-old-tie' },
        { id: 'v-tie-2', productId: 'prod-new-tie' },
      ]);

      const bestsellers = await service.getProducts({ sort: 'bestseller' });
      expect(prisma.orderItem.groupBy).toHaveBeenCalledWith(
        expect.objectContaining({
          by: ['variantId'],
          where: expect.objectContaining({
            order: {
              status: {
                notIn: [OrderStatus.CANCELLED, OrderStatus.RETURNED],
              },
            },
          }),
        }),
      );
      expect(bestsellers.data.map((p: any) => p.id)).toEqual([
        'prod-top', // 12 sold
        'prod-new-tie', // 4 sold, newer createdAt
        'prod-old-tie', // 4 sold, older createdAt
      ]);

      // GET /store/products/:slug does NOT increment viewCount
      prisma.product.update.mockClear();
      prisma.product.findFirst.mockResolvedValueOnce({
        id: 'prod-v',
        name: 'Tunik',
        slug: 'tunik',
        basePrice: 300,
        salePrice: null,
        images: [],
        createdAt: new Date(),
        category: { id: 'cat-1', name: 'Giyim', slug: 'giyim' },
        variants: [],
      });
      prisma.product.findMany.mockResolvedValueOnce([]);
      await service.getProductBySlug('tunik');
      expect(prisma.product.update).not.toHaveBeenCalled();

      // POST /store/products/:slug/view increments viewCount, returns 404 if missing
      prisma.product.updateMany.mockResolvedValueOnce({ count: 1 });
      await expect(service.recordProductView('tunik')).resolves.toBeUndefined();
      expect(prisma.product.updateMany).toHaveBeenCalledWith({
        where: { slug: 'tunik', isActive: true, deletedAt: null },
        data: { viewCount: { increment: 1 } },
      });

      prisma.product.updateMany.mockResolvedValueOnce({ count: 0 });
      await expect(service.recordProductView('yok-urun')).rejects.toThrow(
        new NotFoundException('Ürün bulunamadı'),
      );

      // Controller throttle (30/min) & HTTP 204 metadata + TransformInterceptor pass-through
      const viewHandler = StorefrontController.prototype.recordProductView;
      expect(Reflect.getMetadata('THROTTLER:LIMITdefault', viewHandler)).toBe(
        30,
      );
      expect(Reflect.getMetadata('THROTTLER:TTLdefault', viewHandler)).toBe(
        60000,
      );
      expect(Reflect.getMetadata('__httpCode__', viewHandler)).toBe(
        HttpStatus.NO_CONTENT,
      );

      const interceptor = new TransformInterceptor();
      const intercepted = await firstValueFrom(
        interceptor.intercept(
          {
            switchToHttp: () => ({
              getResponse: () => ({ statusCode: HttpStatus.NO_CONTENT }),
            }),
          } as any,
          { handle: () => of(undefined) },
        ),
      );
      expect(intercepted).toBeUndefined();
    });

    it('Item 7: register, login, and loginGoogle normalize emails with trim().toLowerCase() and query case-insensitively', async () => {
      // register
      tx.customer.findFirst.mockResolvedValueOnce(null); // registered email check
      tx.customer.findFirst.mockResolvedValueOnce(null); // guest email check
      tx.customer.create.mockResolvedValueOnce({
        id: 'cust-reg-1',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        email: 'ayse.yilmaz@example.com',
        phone: null,
        password: 'hash',
        emailVerifiedAt: null,
        marketingConsent: false,
      });
      await authService.register({
        firstName: ' Ayşe ',
        lastName: ' Yılmaz ',
        email: '  Ayse.Yilmaz@Example.COM  ',
        password: 'Password123!',
        kvkkAcknowledged: true,
      });

      expect(tx.customer.findFirst).toHaveBeenCalledWith({
        where: {
          email: { equals: 'ayse.yilmaz@example.com', mode: 'insensitive' },
          OR: [{ password: { not: null } }, { googleId: { not: null } }],
        },
        select: { id: true },
      });
      expect(tx.customer.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            firstName: 'Ayşe',
            lastName: 'Yılmaz',
            email: 'ayse.yilmaz@example.com',
          }),
        }),
      );

      // login queries case-insensitively
      prisma.customer.findFirst.mockResolvedValueOnce(null);
      prisma.customer.findFirst.mockResolvedValueOnce(null);
      await expect(
        authService.login({
          email: '  AYSE.YILMAZ@EXAMPLE.COM ',
          password: 'Password123!',
        } as CustomerLoginDto),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      expect(prisma.customer.findFirst).toHaveBeenCalledWith({
        where: {
          email: { equals: 'ayse.yilmaz@example.com', mode: 'insensitive' },
          password: { not: null },
        },
        orderBy: { createdAt: 'asc' },
      });

      // loginGoogle normalizes email & searches by googleId first, then case-insensitively by email
      const verifySpy = jest.spyOn(OAuth2Client.prototype, 'verifyIdToken');
      try {
        verifySpy.mockImplementationOnce(
          async () =>
            ({
              getPayload: () => ({
                sub: 'google-norm-1',
                email: '  Google.User@Example.COM  ',
                email_verified: true,
                given_name: 'Deniz',
                family_name: 'Arslan',
              }),
            }) as any,
        );
        tx.customer.findUnique.mockResolvedValueOnce(null);
        tx.customer.findFirst.mockResolvedValueOnce(null);
        tx.customer.findFirst.mockResolvedValueOnce(null);
        tx.customer.findFirst.mockResolvedValueOnce(null);
        tx.customer.create.mockResolvedValueOnce({
          id: 'cust-g-norm',
          email: 'google.user@example.com',
          googleId: 'google-norm-1',
          firstName: 'Deniz',
          lastName: 'Arslan',
          phone: null,
          isActive: true,
          emailVerifiedAt: new Date(),
          marketingConsent: false,
        });

        await authService.loginGoogle({ idToken: 'valid-token' });
        expect(tx.customer.findUnique).toHaveBeenCalledWith({
          where: { googleId: 'google-norm-1' },
        });
        expect(tx.customer.findFirst).toHaveBeenCalledWith({
          where: {
            email: {
              equals: 'google.user@example.com',
              mode: 'insensitive',
            },
            password: { not: null },
            googleId: null,
          },
          orderBy: { createdAt: 'asc' },
        });
        expect(tx.customer.create).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              email: 'google.user@example.com',
            }),
          }),
        );
      } finally {
        verifySpy.mockRestore();
      }
    });

    it('Item 8: updateCustomerProfile returns generic message when phone is already taken and rejects blank names', async () => {
      prisma.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-1',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        phone: '05550000001',
      });
      prisma.customer.findFirst.mockResolvedValueOnce({ id: 'cust-other' });

      await expect(
        service.updateCustomerProfile('cust-1', { phone: '05559999999' }),
      ).rejects.toThrow(
        new BadRequestException(PROFILE_PHONE_UPDATE_ERROR_MESSAGE),
      );
      expect(prisma.customer.findFirst).toHaveBeenCalledWith({
        where: {
          id: { not: 'cust-1' },
          phone: {
            in: expect.arrayContaining([
              '+905559999999',
              '05559999999',
              '5559999999',
            ]),
          },
          OR: [{ password: { not: null } }, { googleId: { not: null } }],
        },
        select: { id: true },
      });

      prisma.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-1',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        phone: '05550000001',
      });
      await expect(
        service.updateCustomerProfile('cust-1', { firstName: '   ' }),
      ).rejects.toThrow(new BadRequestException('Ad boş bırakılamaz'));
    });

    it('Item 9: addFavorite throws 404 for missing/inactive/deleted products, is idempotent, and getFavorites computes real inStock from active variants', async () => {
      // Missing / inactive / deleted -> 404
      prisma.product.findFirst.mockResolvedValueOnce(null);
      await expect(
        service.addFavorite('cust-1', 'prod-missing'),
      ).rejects.toThrow(new NotFoundException('Ürün bulunamadı'));
      expect(prisma.product.findFirst).toHaveBeenCalledWith({
        where: { id: 'prod-missing', isActive: true, deletedAt: null },
        select: { id: true },
      });

      // Already favorited -> idempotent return
      prisma.product.findFirst.mockResolvedValueOnce({ id: 'prod-1' });
      const existingFav = {
        id: 'fav-1',
        customerId: 'cust-1',
        productId: 'prod-1',
      };
      prisma.favorite.findUnique.mockResolvedValueOnce(existingFav);
      await expect(service.addFavorite('cust-1', 'prod-1')).resolves.toEqual(
        existingFav,
      );
      expect(prisma.favorite.create).not.toHaveBeenCalled();

      // Concurrent P2002 race -> idempotent return
      prisma.product.findFirst.mockResolvedValueOnce({ id: 'prod-2' });
      prisma.favorite.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          id: 'fav-2',
          customerId: 'cust-1',
          productId: 'prod-2',
        });
      prisma.favorite.create.mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: '5.0.0',
        }),
      );
      await expect(service.addFavorite('cust-1', 'prod-2')).resolves.toEqual({
        id: 'fav-2',
        customerId: 'cust-1',
        productId: 'prod-2',
      });

      // getFavorites computes real inStock from sum of active variant stocks
      prisma.favorite.findMany.mockResolvedValueOnce([
        {
          product: {
            id: 'prod-in-stock',
            name: 'Stokta Ürün',
            slug: 'stokta-urun',
            basePrice: 300,
            salePrice: null,
            images: ['/a.jpg'],
            category: { id: 'cat-1', name: 'Elbise', slug: 'elbise' },
            variants: [
              { price: 300, stock: 0 },
              { price: 300, stock: 3 },
            ],
          },
        },
        {
          product: {
            id: 'prod-out-of-stock',
            name: 'Tükenen Ürün',
            slug: 'tukenen-urun',
            basePrice: 300,
            salePrice: null,
            images: ['/b.jpg'],
            category: { id: 'cat-1', name: 'Elbise', slug: 'elbise' },
            variants: [{ price: 300, stock: 0 }],
          },
        },
      ]);

      const favList = await service.getFavorites('cust-1');
      expect(favList).toEqual([
        expect.objectContaining({ id: 'prod-in-stock', inStock: true }),
        expect.objectContaining({ id: 'prod-out-of-stock', inStock: false }),
      ]);
    });

    it('Item 10 & 11: getCustomerOrders exposes canReturn & returnDeadline without leaking shipments/internal fields, and createReturn returns safe customer projection', async () => {
      const recentDeliveredAt = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
      const expiredDeliveredAt = new Date(
        Date.now() - 20 * 24 * 60 * 60 * 1000,
      );

      prisma.order.findMany.mockResolvedValueOnce([
        {
          id: 'ord-ret-ok',
          orderNumber: 'PM-20260824-00001',
          status: OrderStatus.DELIVERED,
          paymentStatus: PaymentStatus.COMPLETED,
          subtotal: 400,
          discountAmount: 0,
          shippingCost: 0,
          totalAmount: 400,
          paidAmount: 400,
          createdAt: recentDeliveredAt,
          updatedAt: recentDeliveredAt,
          shipments: [{ deliveredAt: recentDeliveredAt }],
          items: [],
          payments: [],
        },
        {
          id: 'ord-ret-expired',
          orderNumber: 'PM-20260801-00002',
          status: OrderStatus.DELIVERED,
          paymentStatus: PaymentStatus.COMPLETED,
          subtotal: 400,
          discountAmount: 0,
          shippingCost: 0,
          totalAmount: 400,
          paidAmount: 400,
          createdAt: expiredDeliveredAt,
          updatedAt: expiredDeliveredAt,
          shipments: [{ deliveredAt: expiredDeliveredAt }],
          items: [],
          payments: [],
        },
        {
          id: 'ord-ret-shipped',
          orderNumber: 'PM-20260824-00003',
          status: OrderStatus.SHIPPED,
          paymentStatus: PaymentStatus.COMPLETED,
          subtotal: 400,
          discountAmount: 0,
          shippingCost: 0,
          totalAmount: 400,
          paidAmount: 400,
          createdAt: recentDeliveredAt,
          updatedAt: recentDeliveredAt,
          shipments: [],
          items: [],
          payments: [],
        },
      ]);

      const orders = await service.getCustomerOrders('cust-1');
      expect(orders[0].canReturn).toBe(true);
      expect(orders[0].returnDeadline).toBe(
        new Date(
          recentDeliveredAt.getTime() + 14 * 24 * 60 * 60 * 1000,
        ).toISOString(),
      );
      expect(orders[0]).not.toHaveProperty('shipments');

      expect(orders[1].canReturn).toBe(false);
      expect(orders[1].returnDeadline).toBe(
        new Date(
          expiredDeliveredAt.getTime() + 14 * 24 * 60 * 60 * 1000,
        ).toISOString(),
      );

      expect(orders[2].canReturn).toBe(false);
      expect(orders[2].returnDeadline).toBeNull();

      // createReturn strips internal order/payments/staff metadata
      returnsService.createCustomerReturn.mockResolvedValueOnce({
        id: 'ret-1',
        orderId: 'ord-ret-ok',
        status: 'PENDING',
        reason: 'Beden uymadı',
        refundAmount: 200,
        notes: 'Created by system',
        createdAt: recentDeliveredAt,
        updatedAt: recentDeliveredAt,
        order: {
          notes: 'Secret staff note',
          userId: 'staff-1',
          barcodeValue: 'BC-1',
          payments: [{ reference: 'iyz-ref', posSessionId: 'sess-1' }],
        },
        items: [
          {
            id: 'ri-1',
            variantId: 'var-1',
            quantity: 1,
            reason: 'Küçük geldi',
            refundAmount: 200,
          },
        ],
      });

      const createdReturn = await service.createReturn('cust-1', 'ord-ret-ok', {
        reason: 'Beden uymadı',
        items: [{ variantId: 'var-1', quantity: 1 }],
      });
      expect(createdReturn).toEqual({
        id: 'ret-1',
        orderId: 'ord-ret-ok',
        status: 'PENDING',
        reason: 'Beden uymadı',
        refundAmount: 200,
        createdAt: recentDeliveredAt,
        updatedAt: recentDeliveredAt,
        items: [
          {
            id: 'ri-1',
            variantId: 'var-1',
            quantity: 1,
            reason: 'Küçük geldi',
            refundAmount: 200,
          },
        ],
      });
      expect(createdReturn).not.toHaveProperty('order');
      expect(createdReturn).not.toHaveProperty('notes');
    });
  });

  describe('Faz 3b - QA Fixes (O1, O2, L1, L3, L4, L5, L11)', () => {
    it('QA O1: STOREFRONT_CUSTOMER_ORDER_SELECT includes deliveredAt and getCustomerOrders prioritizes order.deliveredAt and allows return with returnDeadline=null when timestamps are absent', async () => {
      expect(STOREFRONT_CUSTOMER_ORDER_SELECT.deliveredAt).toBe(true);

      const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
      const twentyDaysAgo = new Date(Date.now() - 20 * 24 * 60 * 60 * 1000);

      prisma.order.findMany.mockResolvedValueOnce([
        {
          id: 'ord-delivered-at-priority',
          orderNumber: 'PM-20261204-00001',
          status: OrderStatus.DELIVERED,
          paymentStatus: PaymentStatus.COMPLETED,
          subtotal: 300,
          discountAmount: 0,
          shippingCost: 0,
          totalAmount: 300,
          paidAmount: 300,
          deliveredAt: threeDaysAgo,
          createdAt: twentyDaysAgo,
          updatedAt: twentyDaysAgo,
          shipments: [{ deliveredAt: twentyDaysAgo }],
          items: [],
          payments: [],
        },
        {
          id: 'ord-missing-delivery-ts',
          orderNumber: 'PM-20261110-00002',
          status: OrderStatus.DELIVERED,
          paymentStatus: PaymentStatus.COMPLETED,
          subtotal: 300,
          discountAmount: 0,
          shippingCost: 0,
          totalAmount: 300,
          paidAmount: 300,
          deliveredAt: null,
          createdAt: twentyDaysAgo,
          updatedAt: twentyDaysAgo,
          shipments: [],
          items: [],
          payments: [],
        },
      ]);

      const orders = await service.getCustomerOrders('cust-1');
      expect(orders[0].canReturn).toBe(true);
      expect(orders[0].returnDeadline).toBe(
        new Date(
          threeDaysAgo.getTime() + 14 * 24 * 60 * 60 * 1000,
        ).toISOString(),
      );
      expect(orders[1].canReturn).toBe(true);
      expect(orders[1].returnDeadline).toBeNull();
    });

    it('QA O2: loginGoogle checks googleId first (avoiding guest duplicate conflict), prioritizes password+no-googleId by createdAt asc, blocks other googleId with 409, and maps P2002 to 409', async () => {
      const verifySpy = jest.spyOn(OAuth2Client.prototype, 'verifyIdToken');
      try {
        // 1) Existing googleId record found directly even if an older guest record shares the same email
        verifySpy.mockImplementationOnce(
          async () =>
            ({
              getPayload: () => ({
                sub: 'google-sub-existing',
                email: 'ayse@example.com',
                email_verified: true,
                given_name: 'Ayşe',
                family_name: 'Yılmaz',
              }),
            }) as any,
        );
        tx.customer.findUnique.mockResolvedValueOnce({
          id: 'cust-google-real',
          email: 'ayse@example.com',
          googleId: 'google-sub-existing',
          firstName: 'Ayşe',
          lastName: 'Yılmaz',
          phone: null,
          isActive: true,
          emailVerifiedAt: new Date(),
          marketingConsent: false,
        });

        const directRes = await authService.loginGoogle({ idToken: 'tok-1' });
        expect(directRes.customer.id).toBe('cust-google-real');
        expect(tx.customer.findUnique).toHaveBeenCalledWith({
          where: { googleId: 'google-sub-existing' },
        });
        expect(tx.customer.findFirst).not.toHaveBeenCalled();
        expect(tx.customer.update).not.toHaveBeenCalled();

        // 2) No googleId match -> prioritizes password!=null & googleId=null ordered by createdAt asc
        verifySpy.mockImplementationOnce(
          async () =>
            ({
              getPayload: () => ({
                sub: 'google-sub-new',
                email: 'ayse@example.com',
                email_verified: true,
                given_name: 'Ayşe',
                family_name: 'Yılmaz',
              }),
            }) as any,
        );
        tx.customer.findUnique.mockResolvedValueOnce(null);
        tx.customer.findFirst.mockResolvedValueOnce({
          id: 'cust-password-account',
          email: 'ayse@example.com',
          password: 'hashed-password',
          googleId: null,
          firstName: 'Ayşe',
          lastName: 'Yılmaz',
          phone: null,
          isActive: true,
          kvkkAcknowledgedAt: new Date(),
          marketingConsent: false,
        });
        tx.customer.update.mockResolvedValueOnce({
          id: 'cust-password-account',
          email: 'ayse@example.com',
          googleId: 'google-sub-new',
          firstName: 'Ayşe',
          lastName: 'Yılmaz',
          phone: null,
          isActive: true,
          emailVerifiedAt: new Date(),
          marketingConsent: false,
        });

        const linkedRes = await authService.loginGoogle({ idToken: 'tok-2' });
        expect(linkedRes.customer.id).toBe('cust-password-account');
        expect(tx.customer.findFirst).toHaveBeenCalledWith({
          where: {
            email: { equals: 'ayse@example.com', mode: 'insensitive' },
            password: { not: null },
            googleId: null,
          },
          orderBy: { createdAt: 'asc' },
        });

        // 3) Matched email record already has a DIFFERENT googleId -> 409 ConflictException, no update
        tx.customer.update.mockClear();
        verifySpy.mockImplementationOnce(
          async () =>
            ({
              getPayload: () => ({
                sub: 'google-sub-attacker',
                email: 'ayse@example.com',
                email_verified: true,
                given_name: 'Ayşe',
                family_name: 'Yılmaz',
              }),
            }) as any,
        );
        tx.customer.findUnique.mockResolvedValueOnce(null);
        tx.customer.findFirst
          .mockResolvedValueOnce(null) // no password+null-googleId record
          .mockResolvedValueOnce(null) // no passwordless+null-googleId record
          .mockResolvedValueOnce({
            id: 'cust-other-google',
            email: 'ayse@example.com',
            googleId: 'google-sub-owner',
            firstName: 'Ayşe',
            lastName: 'Yılmaz',
            isActive: true,
          });

        await expect(
          authService.loginGoogle({ idToken: 'tok-3' }),
        ).rejects.toThrow(
          new ConflictException(GOOGLE_EMAIL_LINKED_TO_OTHER_ACCOUNT_MESSAGE),
        );
        expect(tx.customer.update).not.toHaveBeenCalled();

        // 4) Race condition P2002 while linking googleId -> 409 ConflictException (not 500)
        verifySpy.mockImplementationOnce(
          async () =>
            ({
              getPayload: () => ({
                sub: 'google-sub-race',
                email: 'race@example.com',
                email_verified: true,
                given_name: 'Ece',
                family_name: 'Demir',
              }),
            }) as any,
        );
        tx.customer.findUnique.mockResolvedValueOnce(null);
        tx.customer.findFirst.mockResolvedValueOnce({
          id: 'cust-race',
          email: 'race@example.com',
          password: 'hash',
          googleId: null,
          kvkkAcknowledgedAt: new Date(),
          isActive: true,
        });
        tx.customer.update.mockRejectedValueOnce(
          new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
            code: 'P2002',
            clientVersion: '5.22.0',
          }),
        );

        await expect(
          authService.loginGoogle({ idToken: 'tok-4' }),
        ).rejects.toThrow(
          new ConflictException(GOOGLE_ACCOUNT_ALREADY_LINKED_MESSAGE),
        );
      } finally {
        verifySpy.mockRestore();
      }
    });

    it('QA L3: login uses deterministic createdAt asc ordering, prioritizes password-bearing accounts, and returns uniform error message for passwordless accounts', async () => {
      prisma.customer.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          id: 'cust-guest-oldest',
          email: 'guest@example.com',
          password: null,
          isActive: true,
        });

      await expect(
        authService.login({
          email: 'GUEST@Example.com',
          password: 'Password123!',
        }),
      ).rejects.toThrow(
        new UnauthorizedException(CUSTOMER_LOGIN_INVALID_MESSAGE),
      );

      expect(prisma.customer.findFirst).toHaveBeenNthCalledWith(1, {
        where: {
          email: { equals: 'guest@example.com', mode: 'insensitive' },
          password: { not: null },
        },
        orderBy: { createdAt: 'asc' },
      });
      expect(prisma.customer.findFirst).toHaveBeenNthCalledWith(2, {
        where: {
          email: { equals: 'guest@example.com', mode: 'insensitive' },
        },
        orderBy: { createdAt: 'asc' },
      });
    });

    it('QA L4: updateCustomerProfile detects phone conflicts across Turkish formats, normalizes persisted phone to E.164, avoids self-conflict, and rejects invalid phones', async () => {
      // 1) Conflict across formats: user submits "+90 (555) 999-99-99" while another customer has "05559999999"
      prisma.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-1',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        phone: '+905550000001',
      });
      prisma.customer.findFirst.mockResolvedValueOnce({ id: 'cust-2' });

      await expect(
        service.updateCustomerProfile('cust-1', {
          phone: '+90 (555) 999-99-99',
        }),
      ).rejects.toThrow(
        new BadRequestException(PROFILE_PHONE_UPDATE_ERROR_MESSAGE),
      );
      expect(prisma.customer.findFirst).toHaveBeenCalledWith({
        where: {
          id: { not: 'cust-1' },
          phone: {
            in: expect.arrayContaining([
              '+905559999999',
              '05559999999',
              '5559999999',
              '0555 999 99 99',
              '+90 (555) 999-99-99',
            ]),
          },
          OR: [{ password: { not: null } }, { googleId: { not: null } }],
        },
        select: { id: true },
      });

      // 2) No conflict -> saves normalized canonical E.164 (+905551234567)
      prisma.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-1',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        phone: null,
      });
      prisma.customer.findFirst.mockResolvedValueOnce(null);
      prisma.customer.update.mockResolvedValueOnce({
        id: 'cust-1',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        email: 'ayse@example.com',
        phone: '+905551234567',
        marketingConsent: false,
      });

      const saved = await service.updateCustomerProfile('cust-1', {
        phone: '0555 123 45 67',
      });
      expect(prisma.customer.update).toHaveBeenCalledWith({
        where: { id: 'cust-1' },
        data: expect.objectContaining({ phone: '+905551234567' }),
      });
      expect(saved.phone).toBe('+905551234567');

      // 3) Re-saving own phone in another format skips conflict query and normalizes stored value
      prisma.customer.findFirst.mockClear();
      prisma.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-1',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        phone: '05551234567',
      });
      prisma.customer.update.mockResolvedValueOnce({
        id: 'cust-1',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        email: 'ayse@example.com',
        phone: '+905551234567',
        marketingConsent: false,
      });

      await service.updateCustomerProfile('cust-1', {
        phone: '+90 555 123 45 67',
      });
      expect(prisma.customer.findFirst).not.toHaveBeenCalled();
      expect(prisma.customer.update).toHaveBeenLastCalledWith({
        where: { id: 'cust-1' },
        data: expect.objectContaining({ phone: '+905551234567' }),
      });

      // 4) Invalid phone format rejected with 400
      prisma.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-1',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        phone: null,
      });
      await expect(
        service.updateCustomerProfile('cust-1', { phone: '12345' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('QA L1 & L5: getProducts uses DB skip/take + count when no price/onSale/bestseller filters, caches scope priceRange for 60s across pages, and scopes priceRange to onSale when onSale=true', async () => {
      const page1Items = [
        {
          id: 'p1',
          name: 'Ürün 1',
          slug: 'urun-1',
          basePrice: 500,
          salePrice: null,
          categoryId: 'cat-1',
          images: [],
          createdAt: new Date('2026-02-01T00:00:00.000Z'),
          category: { id: 'cat-1', name: 'Elbise', slug: 'elbise' },
          variants: [
            { id: 'v1', size: 'M', color: 'Siyah', stock: 5, price: 500 },
          ],
        },
        {
          id: 'p2',
          name: 'Ürün 2',
          slug: 'urun-2',
          basePrice: 800,
          salePrice: 600,
          categoryId: 'cat-1',
          images: [],
          createdAt: new Date('2026-02-02T00:00:00.000Z'),
          category: { id: 'cat-1', name: 'Elbise', slug: 'elbise' },
          variants: [
            { id: 'v2', size: 'L', color: 'Mavi', stock: 5, price: 800 },
          ],
        },
      ];
      const scopePriceRows = [
        {
          id: 'p1',
          basePrice: 500,
          salePrice: null,
          categoryId: 'cat-1',
          variants: [{ price: 500 }],
        },
        {
          id: 'p2',
          basePrice: 800,
          salePrice: 600,
          categoryId: 'cat-1',
          variants: [{ price: 800 }],
        },
        {
          id: 'p3',
          basePrice: 1200,
          salePrice: null,
          categoryId: 'cat-1',
          variants: [{ price: 1200 }],
        },
      ];

      // Page 1 (limit=2, total=3) -> DB skip/take + count + lightweight priceRange query
      prisma.product.findMany
        .mockResolvedValueOnce(page1Items)
        .mockResolvedValueOnce(scopePriceRows);
      prisma.product.count.mockResolvedValueOnce(3);

      const page1 = await service.getProducts({ page: 1, limit: 2 });
      expect(page1.data).toHaveLength(2);
      expect(page1.meta.total).toBe(3);
      expect(page1.meta.priceRange).toEqual({ min: 500, max: 1200 });
      expect(prisma.product.findMany).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({ skip: 0, take: 2 }),
      );
      expect(prisma.product.findMany).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          select: STOREFRONT_PRODUCT_PRICE_RANGE_SELECT,
        }),
      );
      expect(prisma.product.count).toHaveBeenCalledTimes(1);

      // Page 2 within 60s (e.g. sitemap pagination) -> hits priceRange cache, ONLY 1 findMany + 1 count
      prisma.product.findMany.mockClear();
      prisma.product.count.mockClear();
      prisma.product.findMany.mockResolvedValueOnce([
        {
          id: 'p3',
          name: 'Ürün 3',
          slug: 'urun-3',
          basePrice: 1200,
          salePrice: null,
          categoryId: 'cat-1',
          images: [],
          createdAt: new Date('2026-02-03T00:00:00.000Z'),
          category: { id: 'cat-1', name: 'Elbise', slug: 'elbise' },
          variants: [
            { id: 'v3', size: 'S', color: 'Kırmızı', stock: 5, price: 1200 },
          ],
        },
      ]);
      prisma.product.count.mockResolvedValueOnce(3);

      const page2 = await service.getProducts({ page: 2, limit: 2 });
      expect(page2.meta.priceRange).toEqual({ min: 500, max: 1200 });
      expect(prisma.product.findMany).toHaveBeenCalledTimes(1);
      expect(prisma.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 2, take: 2 }),
      );
      expect(prisma.product.count).toHaveBeenCalledTimes(1);

      // Size/color filter without price/onSale/bestseller stays on DB skip/take path & reuses scope priceRange cache
      prisma.product.findMany.mockClear();
      prisma.product.count.mockClear();
      prisma.product.findMany.mockResolvedValueOnce([page1Items[0]]);
      prisma.product.count.mockResolvedValueOnce(1);

      const sizeFiltered = await service.getProducts({
        sizes: 'M',
        page: 1,
        limit: 12,
      });
      expect(sizeFiltered.meta.priceRange).toEqual({ min: 500, max: 1200 });
      expect(prisma.product.findMany).toHaveBeenCalledTimes(1);
      expect(prisma.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 0,
          take: 12,
          where: expect.objectContaining({
            variants: {
              some: expect.objectContaining({
                isActive: true,
                stock: { gt: 0 },
                size: { in: ['M'] },
              }),
            },
          }),
        }),
      );

      // Cache expiry after 60s triggers fresh priceRange calculation
      const nowSpy = jest
        .spyOn(Date, 'now')
        .mockReturnValue(Date.now() + PRODUCT_PRICE_RANGE_CACHE_TTL_MS + 1000);
      try {
        prisma.product.findMany.mockClear();
        prisma.product.findMany
          .mockResolvedValueOnce([page1Items[0]])
          .mockResolvedValueOnce([
            {
              id: 'p1',
              basePrice: 450,
              salePrice: null,
              categoryId: 'cat-1',
              variants: [{ price: 450 }],
            },
            {
              id: 'p3',
              basePrice: 950,
              salePrice: null,
              categoryId: 'cat-1',
              variants: [{ price: 950 }],
            },
          ]);
        prisma.product.count.mockResolvedValueOnce(2);

        const afterExpiry = await service.getProducts({ page: 2, limit: 1 });
        expect(afterExpiry.meta.priceRange).toEqual({ min: 450, max: 950 });
        expect(prisma.product.findMany).toHaveBeenCalledTimes(2);
      } finally {
        nowSpy.mockRestore();
      }

      // QA L5: onSale=true scopes priceRange ONLY to discounted products (excluding full-price items)
      prisma.product.findMany.mockResolvedValueOnce([
        {
          id: 'p-sale-low',
          name: 'İndirim 1',
          slug: 'indirim-1',
          basePrice: 1000,
          salePrice: 350,
          categoryId: 'cat-1',
          images: [],
          createdAt: new Date('2026-02-01T00:00:00.000Z'),
          category: { id: 'cat-1', name: 'Elbise', slug: 'elbise' },
          variants: [
            { id: 'vs1', size: 'M', color: 'Siyah', stock: 3, price: 1000 },
          ],
        },
        {
          id: 'p-sale-high',
          name: 'İndirim 2',
          slug: 'indirim-2',
          basePrice: 900,
          salePrice: 650,
          categoryId: 'cat-1',
          images: [],
          createdAt: new Date('2026-02-02T00:00:00.000Z'),
          category: { id: 'cat-1', name: 'Elbise', slug: 'elbise' },
          variants: [
            { id: 'vs2', size: 'L', color: 'Mavi', stock: 3, price: 900 },
          ],
        },
        {
          id: 'p-full-price',
          name: 'Tam Fiyat',
          slug: 'tam-fiyat',
          basePrice: 2500,
          salePrice: null,
          categoryId: 'cat-1',
          images: [],
          createdAt: new Date('2026-02-03T00:00:00.000Z'),
          category: { id: 'cat-1', name: 'Elbise', slug: 'elbise' },
          variants: [
            { id: 'vs3', size: 'S', color: 'Beyaz', stock: 3, price: 2500 },
          ],
        },
      ]);

      const onSaleRes = await service.getProducts({
        categorySlug: 'elbise',
        onSale: 'true',
        minPrice: 300,
        maxPrice: 400,
      });
      expect(onSaleRes.data.map((p: any) => p.id)).toEqual(['p-sale-low']);
      expect(onSaleRes.meta.priceRange).toEqual({ min: 350, max: 650 });
    });

    it('QA L11: checkout & legal preview DTOs preserve legacy shipping address bounds (fullName 100, address 500) while saved address DTOs keep tighter bounds (title 50, fullName 60, address 300)', async () => {
      const pipe = new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      });
      const validUuid = '11111111-1111-4111-8111-111111111111';

      // Legacy long shipping address (fullName=100, address=500, city=100, district=100) succeeds in CheckoutDto & LegalPreviewDto
      const legacyLongShipping = {
        fullName: 'A'.repeat(CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.fullName),
        phone: '05551234567',
        email: 'ayse@example.com',
        address: 'B'.repeat(CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.address),
        city: 'C'.repeat(CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.city),
        district: 'D'.repeat(CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.district),
      };

      await expect(
        pipe.transform(
          {
            items: [{ variantId: validUuid, quantity: 1 }],
            shippingAddress: legacyLongShipping,
            paymentMethod: PaymentMethod.CASH,
            legalConsent: VALID_LEGAL_CONSENT,
          },
          { type: 'body', metatype: CheckoutDto },
        ),
      ).resolves.toBeDefined();

      await expect(
        pipe.transform(
          {
            items: [{ variantId: validUuid, quantity: 1 }],
            shippingAddress: legacyLongShipping,
          },
          { type: 'body', metatype: LegalPreviewDto },
        ),
      ).resolves.toBeDefined();

      // Exceeding 100 / 500 still rejected in CheckoutDto & LegalPreviewDto
      await expect(
        pipe.transform(
          {
            items: [{ variantId: validUuid, quantity: 1 }],
            shippingAddress: {
              ...legacyLongShipping,
              fullName: 'A'.repeat(
                CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.fullName + 1,
              ),
            },
            paymentMethod: PaymentMethod.CASH,
            legalConsent: VALID_LEGAL_CONSENT,
          },
          { type: 'body', metatype: CheckoutDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        pipe.transform(
          {
            items: [{ variantId: validUuid, quantity: 1 }],
            shippingAddress: {
              ...legacyLongShipping,
              address: 'B'.repeat(
                CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.address + 1,
              ),
            },
          },
          { type: 'body', metatype: LegalPreviewDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      // Saved address DTOs keep tighter bounds: title=50, fullName=60, address=300, city=60, district=60, phone=20
      const maxSavedAddress = {
        title: 'T'.repeat(CUSTOMER_ADDRESS_MAX_LENGTHS.title),
        fullName: 'A'.repeat(CUSTOMER_ADDRESS_MAX_LENGTHS.fullName),
        phone: '05551234567',
        address: 'B'.repeat(CUSTOMER_ADDRESS_MAX_LENGTHS.address),
        city: 'C'.repeat(CUSTOMER_ADDRESS_MAX_LENGTHS.city),
        district: 'D'.repeat(CUSTOMER_ADDRESS_MAX_LENGTHS.district),
      };
      await expect(
        pipe.transform(maxSavedAddress, {
          type: 'body',
          metatype: CreateCustomerAddressDto,
        }),
      ).resolves.toBeDefined();

      await expect(
        pipe.transform(
          { address: 'B'.repeat(CUSTOMER_ADDRESS_MAX_LENGTHS.address + 1) },
          { type: 'body', metatype: UpdateCustomerAddressDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('Faz 3d - QA Tur 2 Fixes', () => {
    it('QA F3d-2: updateCustomerProfile allows updating phone when only a guest record (password=null, googleId=null) uses that number', async () => {
      prisma.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-registered-1',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        email: 'ayse@example.com',
        phone: '+905550000001',
        marketingConsent: false,
      });
      // Registered-only conflict lookup returns null (guest with same phone is ignored by OR filter)
      prisma.customer.findFirst.mockResolvedValueOnce(null);
      prisma.customer.update.mockResolvedValueOnce({
        id: 'cust-registered-1',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        email: 'ayse@example.com',
        phone: '+905321234567',
        marketingConsent: false,
      });

      const updated = await service.updateCustomerProfile('cust-registered-1', {
        phone: '0532 123 45 67',
      });

      expect(prisma.customer.findFirst).toHaveBeenCalledWith({
        where: {
          id: { not: 'cust-registered-1' },
          phone: {
            in: expect.arrayContaining([
              '+905321234567',
              '05321234567',
              '5321234567',
            ]),
          },
          OR: [{ password: { not: null } }, { googleId: { not: null } }],
        },
        select: { id: true },
      });
      expect(prisma.customer.update).toHaveBeenCalledWith({
        where: { id: 'cust-registered-1' },
        data: expect.objectContaining({
          phone: '+905321234567',
        }),
      });
      expect(updated.phone).toBe('+905321234567');
    });

    it('QA F3d-3: register normalizes phone to E.164, rejects invalid phone with 400 Turkish message, and checks phone conflicts only among registered accounts with candidate variants', async () => {
      // 1) Invalid phone -> 400 Turkish BadRequestException
      await expect(
        authService.register({
          firstName: 'Elif',
          lastName: 'Demir',
          email: 'elif@example.com',
          phone: '12345',
          password: 'Password123!',
          kvkkAcknowledged: true,
        }),
      ).rejects.toThrow(
        new BadRequestException(
          'Geçerli bir telefon numarası giriniz (ör. 05XX XXX XX XX)',
        ),
      );
      expect(tx.customer.create).not.toHaveBeenCalled();

      // 2) Conflict with an existing registered account -> generic 400 (numaranın kayıtlı olduğu ele verilmez)
      tx.customer.findFirst
        .mockResolvedValueOnce(null) // registered email check
        .mockResolvedValueOnce({ id: 'cust-reg-owner' }); // phone conflict check
      await expect(
        authService.register({
          firstName: 'Elif',
          lastName: 'Demir',
          email: 'elif@example.com',
          phone: '0532 987 65 43',
          password: 'Password123!',
          kvkkAcknowledged: true,
        }),
      ).rejects.toThrow(new BadRequestException(REGISTER_FAILED_MESSAGE));
      expect(tx.customer.findFirst).toHaveBeenLastCalledWith({
        where: {
          phone: {
            in: expect.arrayContaining([
              '+905329876543',
              '05329876543',
              '5329876543',
            ]),
          },
          OR: [{ password: { not: null } }, { googleId: { not: null } }],
        },
        select: { id: true },
      });

      // 3) Valid phone with no registered conflict (guest record ignored by OR filter) -> stores canonical E.164
      tx.customer.findFirst
        .mockResolvedValueOnce(null) // registered email check
        .mockResolvedValueOnce(null); // phone conflict check
      tx.customer.create.mockResolvedValueOnce({
        id: 'cust-reg-new',
        firstName: 'Elif',
        lastName: 'Demir',
        email: 'elif@example.com',
        phone: '+905329876543',
        password: 'hash',
        emailVerifiedAt: null,
        marketingConsent: false,
      });

      const res = await authService.register({
        firstName: 'Elif',
        lastName: 'Demir',
        email: 'elif@example.com',
        phone: '0 (532) 987-65-43',
        password: 'Password123!',
        kvkkAcknowledged: true,
      });

      expect(res.accessToken).toBe('mock-jwt-token');
      expect(res.customer.phone).toBe('+905329876543');
      expect(tx.customer.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            email: 'elif@example.com',
            phone: '+905329876543',
          }),
        }),
      );
    });

    it('QA F3d-4: loginGoogle prioritizes unlinked (googleId: null) records before falling back to other-googleId 409 conflict', async () => {
      const verifySpy = jest.spyOn(OAuth2Client.prototype, 'verifyIdToken');
      try {
        // 1) Passwordless unlinked record (googleId: null) exists -> linked instead of throwing 409
        verifySpy.mockImplementationOnce(
          async () =>
            ({
              getPayload: () => ({
                sub: 'google-sub-fresh',
                email: 'shared@example.com',
                email_verified: true,
                given_name: 'Zeynep',
                family_name: 'Kaya',
              }),
            }) as any,
        );
        tx.customer.findUnique.mockResolvedValueOnce(null);
        tx.customer.findFirst
          .mockResolvedValueOnce(null) // no password + googleId:null
          .mockResolvedValueOnce({
            id: 'cust-unlinked-guest',
            email: 'shared@example.com',
            password: null,
            googleId: null,
            firstName: 'Zeynep',
            lastName: 'Kaya',
            phone: null,
            isActive: true,
            kvkkAcknowledgedAt: null,
            marketingConsent: false,
          });
        tx.customer.update.mockResolvedValueOnce({
          id: 'cust-unlinked-guest',
          email: 'shared@example.com',
          password: null,
          googleId: 'google-sub-fresh',
          firstName: 'Zeynep',
          lastName: 'Kaya',
          phone: null,
          isActive: true,
          kvkkAcknowledgedAt: new Date(),
          emailVerifiedAt: new Date(),
          marketingConsent: false,
        });

        const linked = await authService.loginGoogle({
          idToken: 'tok-unlinked',
        });
        expect(linked.customer.id).toBe('cust-unlinked-guest');
        expect(tx.customer.findFirst).toHaveBeenNthCalledWith(2, {
          where: {
            email: { equals: 'shared@example.com', mode: 'insensitive' },
            googleId: null,
          },
          orderBy: { createdAt: 'asc' },
        });
        expect(tx.customer.update).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { id: 'cust-unlinked-guest' },
            data: expect.objectContaining({ googleId: 'google-sub-fresh' }),
          }),
        );

        // 2) No googleId: null record at all, only another googleId -> still 409 ConflictException
        tx.customer.findFirst.mockClear();
        tx.customer.update.mockClear();
        verifySpy.mockImplementationOnce(
          async () =>
            ({
              getPayload: () => ({
                sub: 'google-sub-other-user',
                email: 'taken@example.com',
                email_verified: true,
                given_name: 'Zeynep',
                family_name: 'Kaya',
              }),
            }) as any,
        );
        tx.customer.findUnique.mockResolvedValueOnce(null);
        tx.customer.findFirst
          .mockResolvedValueOnce(null) // password + googleId:null
          .mockResolvedValueOnce(null) // googleId:null
          .mockResolvedValueOnce({
            id: 'cust-linked-other',
            email: 'taken@example.com',
            password: null,
            googleId: 'google-sub-existing-owner',
            firstName: 'Zeynep',
            lastName: 'Kaya',
            isActive: true,
          });

        await expect(
          authService.loginGoogle({ idToken: 'tok-conflict' }),
        ).rejects.toThrow(
          new ConflictException(GOOGLE_EMAIL_LINKED_TO_OTHER_ACCOUNT_MESSAGE),
        );
        expect(tx.customer.findFirst).toHaveBeenNthCalledWith(3, {
          where: {
            email: { equals: 'taken@example.com', mode: 'insensitive' },
            googleId: { not: null },
          },
          orderBy: { createdAt: 'asc' },
        });
        expect(tx.customer.update).not.toHaveBeenCalled();
      } finally {
        verifySpy.mockRestore();
      }
    });
  });

  describe('Faz 4b - guest checkout security, accountExists, paymentSessionToken, Turnstile & guest payment-status', () => {
    const validGuestAddress = {
      fullName: 'Misafir Kullanıcı',
      phone: '05551234567',
      email: 'Registered@Example.COM',
      address: 'Bağdat Cad. No:10',
      city: 'İstanbul',
      district: 'Kadıköy',
    };

    const createCheckoutServiceWithExtras = (opts?: {
      redis?: Partial<RedisService>;
      paymentSessionTokenService?: Partial<PaymentSessionTokenService>;
    }) =>
      new StorefrontService(
        prisma as unknown as PrismaService,
        campaignsService as unknown as CampaignsService,
        {
          sendOrderConfirmation: jest.fn().mockResolvedValue(undefined),
        } as any,
        jwtService as any,
        configService as any,
        {} as any,
        {} as any,
        invoicesService as any,
        returnsService as any,
        priceListsService as unknown as PriceListsService,
        {} as any,
        (opts?.paymentSessionTokenService ?? {
          sign: jest.fn((orderId: string) => `signed-ps:${orderId}`),
        }) as unknown as PaymentSessionTokenService,
        paymentService as unknown as PaymentService,
        taxSettingsService as unknown as TaxSettingsService,
        opts?.redis as unknown as RedisService,
        shippingSettingsService as unknown as ShippingSettingsService,
        {
          getCompanyInfo: jest.fn().mockResolvedValue(
            buildCompanyInfo({
              legalName: 'Peyker Moda Tekstil Ltd. Şti.',
              tradeName: 'Peyker Moda',
              mersisNo: '0123456789012345',
              taxOffice: 'Kadıköy',
              taxNumber: '1234567890',
              tradeRegistryNo: '123456-5',
              address: 'Bağdat Cad. No:123',
              city: 'İstanbul',
              district: 'Kadıköy',
              postalCode: '34710',
              phone: '+90 216 555 00 00',
              email: 'info@peykermoda.com',
              kepAddress: '',
              returnAddress: '',
              customerServiceHours: '09:00-18:00',
              websiteUrl: 'https://peykermoda.com',
              cargoCompany: 'Yurtiçi Kargo',
              returnShippingPolicy: 'Ücretsiz iade',
            }),
          ),
          assertCompleteForOrders: jest.fn(),
        } as unknown as CompanyInfoService,
        undefined,
        undefined,
      );

    beforeEach(() => {
      prisma.variant.findMany.mockResolvedValue([
        {
          id: 'var-4b-1',
          sku: 'SKU-4B-1',
          size: 'M',
          color: 'Siyah',
          stock: 10,
          price: 300,
          isActive: true,
          product: {
            id: 'prod-4b-1',
            name: 'Elbise',
            slug: 'elbise',
            basePrice: 300,
            salePrice: null,
            images: [],
            categoryId: 'cat-1',
            isActive: true,
            deletedAt: null,
          },
        },
      ]);
      tx.order.create.mockResolvedValue({
        id: 'ord-4b-1',
        orderNumber: 'PM-20261208-10001',
        totalAmount: 329.99,
        status: OrderStatus.PENDING,
        reservationExpiresAt: new Date('2026-12-09T12:00:00.000Z'),
        items: [],
        customer: {
          firstName: 'Misafir',
          lastName: 'Kullanıcı',
          phone: '05551234567',
        },
      });
    });

    it('returns accountExists: true ONLY for guest checkout whose email matches a credentialed account, while isolating the order to a separate guest row', async () => {
      const tokenSvc = {
        sign: jest.fn().mockReturnValue('signed-payment-session-jwt'),
      };
      const checkoutSvc = createCheckoutServiceWithExtras({
        paymentSessionTokenService: tokenSvc,
      });

      // 1) Guest with email belonging to a credentialed account:
      // pre-cart guest lookup -> null; post-tx credentialed lookup -> { id: 'reg-1' }
      prisma.customer.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: 'reg-1' });
      tx.customer.findFirst.mockResolvedValue(null);
      tx.customer.create.mockResolvedValueOnce({ id: 'guest-separate-1' });

      const guestCardRes = await checkoutSvc.checkout({
        items: [{ variantId: 'var-4b-1', quantity: 1 }],
        paymentMethod: PaymentMethod.CREDIT_CARD,
        shippingAddress: validGuestAddress,
        legalConsent: VALID_LEGAL_CONSENT,
      });

      expect(tx.order.create.mock.calls[0][0].data.customerId).toBe(
        'guest-separate-1',
      );
      expect(guestCardRes.accountExists).toBe(true);
      expect(guestCardRes.paymentSessionToken).toBe(
        'signed-payment-session-jwt',
      );
      expect(tokenSvc.sign).toHaveBeenCalledWith('ord-4b-1');
      expect(prisma.customer.findFirst).toHaveBeenLastCalledWith({
        where: {
          email: { equals: 'registered@example.com', mode: 'insensitive' },
          OR: [{ password: { not: null } }, { googleId: { not: null } }],
        },
        select: { id: true },
      });

      // 2) Guest with email NOT belonging to any credentialed account + CASH -> no accountExists, no paymentSessionToken
      tokenSvc.sign.mockClear();
      prisma.customer.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null);
      tx.customer.create.mockResolvedValueOnce({ id: 'guest-separate-2' });

      const guestCashRes = await checkoutSvc.checkout({
        items: [{ variantId: 'var-4b-1', quantity: 1 }],
        paymentMethod: PaymentMethod.CASH,
        shippingAddress: {
          ...validGuestAddress,
          email: 'newguest@example.com',
        },
        legalConsent: VALID_LEGAL_CONSENT,
      });

      expect(guestCashRes.accountExists).toBeUndefined();
      expect(guestCashRes.paymentSessionToken).toBeUndefined();
      expect(tokenSvc.sign).not.toHaveBeenCalled();

      // 3) Authenticated customer card checkout -> NEVER returns accountExists or paymentSessionToken
      prisma.customer.findFirst.mockClear();
      tx.customer.findUnique.mockResolvedValueOnce({
        id: 'reg-1',
        email: 'registered@example.com',
      });

      const authCardRes = await checkoutSvc.checkout(
        {
          items: [{ variantId: 'var-4b-1', quantity: 1 }],
          paymentMethod: PaymentMethod.CREDIT_CARD,
          shippingAddress: validGuestAddress,
          legalConsent: VALID_LEGAL_CONSENT,
        },
        'reg-1',
      );

      expect(authCardRes.accountExists).toBeUndefined();
      expect(authCardRes.paymentSessionToken).toBeUndefined();
      expect(tokenSvc.sign).not.toHaveBeenCalled();
      expect(prisma.customer.findFirst).not.toHaveBeenCalled();
    });

    it('excludes turnstileToken from checkout idempotency request body hash', async () => {
      const store = new Map<string, string>();
      const redisMock = {
        isAvailable: jest.fn().mockReturnValue(true),
        setIfNotExists: jest.fn(async (k: string, v: string) => {
          if (store.has(k)) return false;
          store.set(k, v);
          return true;
        }),
        get: jest.fn(async (k: string) => store.get(k) ?? null),
        set: jest.fn(async (k: string, v: string) => {
          store.set(k, v);
        }),
        del: jest.fn(async (k: string) => {
          store.delete(k);
        }),
      };

      const checkoutSvc = createCheckoutServiceWithExtras({ redis: redisMock });
      prisma.customer.findFirst.mockResolvedValue(null);
      tx.customer.findFirst.mockResolvedValue(null);
      tx.customer.create.mockResolvedValue({ id: 'guest-idem-1' });

      const idemKey = '11111111-2222-4333-8444-555555555555';
      const first = await checkoutSvc.checkout(
        {
          items: [{ variantId: 'var-4b-1', quantity: 1 }],
          paymentMethod: PaymentMethod.CASH,
          shippingAddress: validGuestAddress,
          legalConsent: VALID_LEGAL_CONSENT,
          turnstileToken: 'first-turnstile-token',
        },
        undefined,
        null,
        idemKey,
      );

      // Retry with a different fresh turnstileToken and the SAME Idempotency-Key returns cached response
      const second = await checkoutSvc.checkout(
        {
          items: [{ variantId: 'var-4b-1', quantity: 1 }],
          paymentMethod: PaymentMethod.CASH,
          shippingAddress: validGuestAddress,
          legalConsent: VALID_LEGAL_CONSENT,
          turnstileToken: 'second-fresh-turnstile-token',
        },
        undefined,
        null,
        idemKey,
      );

      expect(second).toEqual(JSON.parse(JSON.stringify(first)));
      expect(tx.order.create).toHaveBeenCalledTimes(1);
    });

    it('never caches paymentSessionToken in Redis and re-signs a fresh token on guest card idempotent replay', async () => {
      const store = new Map<string, string>();
      const redisMock = {
        isAvailable: jest.fn().mockReturnValue(true),
        setIfNotExists: jest.fn(async (k: string, v: string) => {
          if (store.has(k)) return false;
          store.set(k, v);
          return true;
        }),
        get: jest.fn(async (k: string) => store.get(k) ?? null),
        set: jest.fn(async (k: string, v: string) => {
          store.set(k, v);
        }),
        del: jest.fn(async (k: string) => {
          store.delete(k);
        }),
      };

      let signCounter = 0;
      const tokenSvc = {
        sign: jest.fn((orderId: string) => {
          signCounter += 1;
          return `fresh-token-${signCounter}:${orderId}`;
        }),
      };

      const checkoutSvc = createCheckoutServiceWithExtras({
        redis: redisMock,
        paymentSessionTokenService: tokenSvc,
      });
      prisma.customer.findFirst.mockResolvedValue(null);
      tx.customer.findFirst.mockResolvedValue(null);
      tx.customer.create.mockResolvedValue({ id: 'guest-idem-card-1' });

      const idemKey = '22222222-3333-4444-8555-666666666666';
      const cardDto = {
        items: [{ variantId: 'var-4b-1', quantity: 1 }],
        paymentMethod: PaymentMethod.CREDIT_CARD,
        shippingAddress: validGuestAddress,
        legalConsent: VALID_LEGAL_CONSENT,
      };

      const first = await checkoutSvc.checkout(
        cardDto,
        undefined,
        null,
        idemKey,
      );
      expect(first.paymentSessionToken).toBe('fresh-token-1:ord-4b-1');

      // Cached Redis payload must NOT persist paymentSessionToken
      const [cachedKey, cachedValue] = Array.from(store.entries())[0];
      expect(cachedValue).not.toContain('fresh-token-1');
      expect(
        JSON.parse(cachedValue).response.paymentSessionToken,
      ).toBeUndefined();

      // Replay must re-sign a fresh paymentSessionToken
      const second = await checkoutSvc.checkout(
        cardDto,
        undefined,
        null,
        idemKey,
      );
      expect(second.paymentSessionToken).toBe('fresh-token-2:ord-4b-1');
      expect(second.order.id).toBe('ord-4b-1');
      expect(tokenSvc.sign).toHaveBeenCalledTimes(2);
      expect(tx.order.create).toHaveBeenCalledTimes(1);

      // Even if a legacy cached Redis payload contained an expired token, replay must never return it
      const legacyParsed = JSON.parse(cachedValue);
      legacyParsed.response.paymentSessionToken = 'stale-expired-token';
      store.set(cachedKey, JSON.stringify(legacyParsed));

      const third = await checkoutSvc.checkout(
        cardDto,
        undefined,
        null,
        idemKey,
      );
      expect(third.paymentSessionToken).toBe('fresh-token-3:ord-4b-1');
      expect(third.paymentSessionToken).not.toBe('stale-expired-token');
    });

    it('validates CheckoutDto item bounds (ArrayNotEmpty, ArrayMaxSize 50, quantity Max 20) and controller guard/throttle metadata', async () => {
      const pipe = new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      });
      const validUuid = '11111111-1111-4111-8111-111111111111';
      const base = {
        paymentMethod: PaymentMethod.CASH,
        shippingAddress: validGuestAddress,
        legalConsent: VALID_LEGAL_CONSENT,
        turnstileToken: 'cf-tok',
      };

      await expect(
        pipe.transform(
          { ...base, items: [] },
          { type: 'body', metatype: CheckoutDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        pipe.transform(
          {
            ...base,
            items: Array.from({ length: MAX_CART_LINES + 1 }, () => ({
              variantId: validUuid,
              quantity: 1,
            })),
          },
          { type: 'body', metatype: CheckoutDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        pipe.transform(
          {
            ...base,
            items: [
              { variantId: validUuid, quantity: MAX_CART_LINE_QUANTITY + 1 },
            ],
          },
          { type: 'body', metatype: CheckoutDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      const checkoutHandler = StorefrontController.prototype.checkout;
      expect(Reflect.getMetadata('__guards__', checkoutHandler)).toEqual([
        OptionalCustomerJwtAuthGuard,
        TurnstileGuard,
      ]);
      expect(
        Reflect.getMetadata(TURNSTILE_OPTIONS_KEY, checkoutHandler),
      ).toEqual({
        skipAuthenticated: true,
        action: TURNSTILE_ACTION_CHECKOUT,
      });
      expect(
        Reflect.getMetadata('THROTTLER:LIMITdefault', checkoutHandler),
      ).toBe(5);
      expect(Reflect.getMetadata('THROTTLER:TTLdefault', checkoutHandler)).toBe(
        60000,
      );

      const paymentStatusHandler =
        StorefrontController.prototype.getOrderPaymentStatus;
      expect(Reflect.getMetadata('__guards__', paymentStatusHandler)).toEqual([
        CustomerOrPaymentSessionGuard,
      ]);
    });

    it('allows guest payment-status lookup via PaymentSessionActor scoped strictly to matching guest order', async () => {
      prisma.order.findFirst.mockResolvedValueOnce({
        id: 'ord-guest-ps-1',
        orderNumber: 'PM-20261208-20001',
        status: OrderStatus.CONFIRMED,
        paymentStatus: PaymentStatus.COMPLETED,
        totalAmount: 499.9,
        paidAmount: 499.9,
        reservationExpiresAt: null,
        payments: [
          {
            method: PaymentMethod.CREDIT_CARD,
            kind: PaymentKind.CHARGE,
            status: PaymentStatus.COMPLETED,
          },
        ],
        paymentAttempts: [],
      });

      const status = await service.getOrderPaymentStatus(
        { kind: 'payment-session', orderId: 'ord-guest-ps-1' },
        'ord-guest-ps-1',
      );

      expect(prisma.order.findFirst).toHaveBeenCalledWith({
        where: {
          id: 'ord-guest-ps-1',
          OR: [{ id: 'ord-guest-ps-1' }, { orderNumber: 'ord-guest-ps-1' }],
          customer: {
            password: null,
            googleId: null,
          },
        },
        select: STOREFRONT_ORDER_PAYMENT_STATUS_SELECT,
      });
      expect(status.paymentState).toBe('PAID');

      // Mismatched order or credentialed customer -> 404
      prisma.order.findFirst.mockResolvedValueOnce(null);
      await expect(
        service.getOrderPaymentStatus(
          { kind: 'payment-session', orderId: 'ord-guest-ps-1' },
          'ord-other-999',
        ),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
