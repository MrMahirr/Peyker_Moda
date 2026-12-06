import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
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
import { CustomerJwtStrategy } from './strategies/customer-jwt.strategy';
import {
  CUSTOMER_AUTH_SELECT,
  STOREFRONT_CUSTOMER_ORDER_SELECT,
  STOREFRONT_ORDER_PAYMENT_STATUS_SELECT,
  STOREFRONT_PRODUCT_DETAIL_SELECT,
  STOREFRONT_TRACK_ORDER_SELECT,
  canRetryOrderPayment,
  resolveOrderPaymentState,
} from './storefront.mappers';
import {
  CheckoutDto,
  CreateCustomerAddressDto,
  UpdateCartDto,
  UpdateCustomerAddressDto,
} from './dto';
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
  let tx: {
    order: { findUnique: jest.Mock; create: jest.Mock };
    customer: {
      findUnique: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
    };
    variant: { updateMany: jest.Mock };
    $executeRaw: jest.Mock;
  };
  let prisma: {
    variant: { findFirst: jest.Mock };
    product: {
      findMany: jest.Mock;
      count: jest.Mock;
      findFirst: jest.Mock;
      update: jest.Mock;
    };
    customer: {
      findUnique: jest.Mock;
      findFirst: jest.Mock;
      update: jest.Mock;
      create: jest.Mock;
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
      },
      variant: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      $executeRaw: jest.fn().mockResolvedValue(1),
    };

    prisma = {
      variant: {
        findFirst: jest.fn(),
      },
      product: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(1),
        findFirst: jest.fn(),
        update: jest.fn().mockResolvedValue({}),
      },
      customer: {
        findUnique: jest.fn().mockResolvedValue(null),
        findFirst: jest.fn().mockResolvedValue(null),
        update: jest.fn(),
        create: jest.fn(),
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
      paymentService as unknown as PaymentService,
      taxSettingsService as unknown as TaxSettingsService,
      undefined,
      shippingSettingsService as unknown as ShippingSettingsService,
      companyInfoService as unknown as CompanyInfoService,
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

    prisma.variant.findFirst.mockImplementation(({ where }: any) => {
      const matched = variantsList.find((v) => v.id === where.id);
      if (!matched) return Promise.resolve(null);
      return Promise.resolve({
        id: matched.id,
        price: matched.price,
        stock: matched.stock,
        size: matched.size,
        color: matched.color,
        product: {
          id: product.id,
          name: product.name,
          slug: product.slug,
          images: [],
          basePrice: product.basePrice,
          salePrice: product.salePrice,
          categoryId: product.categoryId,
        },
      });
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

      // Pre-cart lookup only matches guest-only customers
      expect(prisma.customer.findFirst).toHaveBeenCalledWith({
        where: {
          password: null,
          googleId: null,
          OR: [{ phone: '05559998877' }, { email: 'registered@example.com' }],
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
          email: 'registered@example.com',
          password: null,
          googleId: null,
        },
      });
      expect(tx.customer.create).toHaveBeenCalled();
      expect(tx.order.create.mock.calls[0][0].data.customerId).toBe(
        'guest-cust-new',
      );
    });

    it('applies strict 10/min throttle metadata on POST /store/orders/track', () => {
      const handler = StorefrontController.prototype.trackOrder;
      const limit = Reflect.getMetadata('THROTTLER:LIMITdefault', handler);
      const ttl = Reflect.getMetadata('THROTTLER:TTLdefault', handler);
      expect(limit).toBe(10);
      expect(ttl).toBe(60000);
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
        lockKey: 'ayse.yilmaz@example.com|905551112233',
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
      const [sqlStrings, lockKeyArg] = tx.$executeRaw.mock.calls[0];
      expect(sqlStrings.join('?')).toContain('pg_advisory_xact_lock(hashtext(');
      expect(lockKeyArg).toBe('ayse@example.com|05551112233');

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
          OR: [{ phone: '05551112233' }, { email: 'ayse@example.com' }],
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
          get: jest.fn().mockReturnValue('test-secret'),
        } as unknown as ConfigService,
        prisma as unknown as PrismaService,
      );

      prisma.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-1',
        email: 'ayse@example.com',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        phone: '05551234567',
        isActive: true,
        groupId: 'grp-vip',
      });

      const validated = await strategy.validate({
        sub: 'cust-1',
        email: 'ayse@example.com',
        type: 'CUSTOMER',
      });

      expect(prisma.customer.findUnique).toHaveBeenCalledWith({
        where: { id: 'cust-1' },
        select: CUSTOMER_AUTH_SELECT,
      });
      expect(validated).toEqual({
        id: 'cust-1',
        email: 'ayse@example.com',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        phone: '05551234567',
        isActive: true,
        groupId: 'grp-vip',
      });

      // /store/auth/me must NEVER leak password, googleId, notes, groupId, totalSpent, loyaltyPoints
      const controller = new StorefrontController(service);
      const profile = await controller.getProfile({
        user: {
          ...validated,
          password: '$2a$12$hashedpassword',
          googleId: 'google-sub-123',
          notes: 'VIP internal note',
          totalSpent: 9999,
          loyaltyPoints: 500,
        },
      });

      expect(profile).toEqual({
        id: 'cust-1',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        email: 'ayse@example.com',
        phone: '05551234567',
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

    it('A2 - calculateCart and checkout reject inactive products and inactive variants', async () => {
      // Inactive product
      prisma.variant.findFirst.mockResolvedValueOnce({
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
        },
      });

      await expect(
        service.calculateCart([
          { variantId: 'var-inactive-prod', quantity: 1 },
        ]),
      ).rejects.toThrow(
        new BadRequestException('Ürün şu an satışta değil: Pasif Ürün'),
      );

      // Inactive variant
      prisma.variant.findFirst.mockResolvedValueOnce({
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
        },
      });

      await expect(
        service.checkout({
          items: [{ variantId: 'var-off', quantity: 1 }],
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
        new BadRequestException('Ürün şu an satışta değil: Aktif Ürün'),
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();

      // Atomic stock decrement inside checkout also enforces variant.isActive & product.isActive
      prisma.variant.findFirst.mockResolvedValueOnce({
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
        },
      });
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

    it('A3 - getCustomerOrders and trackOrder use explicit select and strip internal order/payment fields', async () => {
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

      // trackOrder explicit select & safe output
      prisma.order.findFirst.mockResolvedValueOnce({
        id: 'ord-1',
        orderNumber: 'PM-2026-100',
        status: OrderStatus.SHIPPED,
        paymentStatus: PaymentStatus.COMPLETED,
        totalAmount: 450,
        reservationExpiresAt: null,
        cargoTrackingCode: 'TRK123',
        cargoProvider: 'YURTICI',
        createdAt,
        userId: 'staff-user-99',
        notes: 'internal',
        barcodeValue: 'BC-1',
        posSessionId: 'pos-1',
        items: [
          {
            variantId: 'var-1',
            quantity: 1,
            total: 450,
            variant: {
              size: 'M',
              color: 'Siyah',
              product: { name: 'Elbise', images: ['/img.jpg'] },
            },
          },
        ],
      });

      const tracked = await service.trackOrder('PM-2026-100', '05551234567');
      expect(prisma.order.findFirst).toHaveBeenCalledWith({
        where: {
          orderNumber: 'PM-2026-100',
          customer: { phone: '05551234567' },
        },
        select: STOREFRONT_TRACK_ORDER_SELECT,
      });
      expect(tracked).not.toHaveProperty('userId');
      expect(tracked).not.toHaveProperty('notes');
      expect(tracked).not.toHaveProperty('barcodeValue');
      expect(tracked).not.toHaveProperty('posSessionId');
      expect(tracked.trackingNumber).toBe('TRK123');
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
          service.loginGoogle({ idToken: 'unverified-token' }),
        ).rejects.toThrow(
          new UnauthorizedException(
            'Google hesabınızın e-posta adresi doğrulanmamış.',
          ),
        );
        expect(prisma.customer.findFirst).not.toHaveBeenCalled();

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
          service.loginGoogle({ idToken: 'missing-verified-token' }),
        ).rejects.toThrow(UnauthorizedException);
        expect(prisma.customer.findFirst).not.toHaveBeenCalled();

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
        prisma.customer.findFirst.mockResolvedValueOnce({
          id: 'cust-g-1',
          email: 'verified@example.com',
          googleId: 'google-3',
          firstName: 'Ayşe',
          lastName: 'Kaya',
          phone: null,
          isActive: true,
          password: 'hashed-password',
          notes: 'secret',
          totalSpent: 1000,
        });

        const res = await service.loginGoogle({ idToken: 'verified-token' });
        expect(res.accessToken).toBe('mock-jwt-token');
        expect(res.user).toEqual({
          id: 'cust-g-1',
          firstName: 'Ayşe',
          lastName: 'Kaya',
          email: 'verified@example.com',
          phone: null,
          marketingConsent: false,
        });
        expect(res.user).not.toHaveProperty('password');
        expect(res.user).not.toHaveProperty('notes');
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

        const controller = new StorefrontController({
          getOrderInvoicePdf: jest.fn().mockResolvedValue({
            filePath: tmpPdfPath,
            filename: pdfMeta.filename,
          }),
        } as unknown as StorefrontService);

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
        const missingController = new StorefrontController({
          getOrderInvoicePdf: jest.fn().mockResolvedValue({
            filePath: `${tmpPdfPath}.missing`,
            filename: pdfMeta.filename,
          }),
        } as unknown as StorefrontService);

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
        paymentService as unknown as PaymentService,
        taxSettingsService as unknown as TaxSettingsService,
        opts?.redisService as unknown as RedisService | undefined,
        undefined,
        {
          getCompanyInfo: jest.fn().mockResolvedValue(completeCompanyInfo),
          assertCompleteForOrders: jest.fn(),
        } as unknown as CompanyInfoService,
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
  });
});
