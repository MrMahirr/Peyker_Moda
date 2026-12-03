import { BadRequestException } from '@nestjs/common';
import { PaymentMethod } from '@prisma/client';
import {
  FREE_SHIPPING_THRESHOLD,
  STANDARD_SHIPPING_COST,
  StorefrontService,
} from './storefront.service';
import { PrismaService } from '../../prisma/prisma.service';
import { CampaignsService } from '../campaigns/campaigns.service';
import { PriceListsService } from '../price-lists/price-lists.service';
import {
  PriceListAdjustmentType,
  PriceListEffectiveStatus,
  PriceListScopeType,
} from '../price-lists/price-lists.types';
import { PaymentService } from '../payment/payment.service';

describe('StorefrontService - listing/detail/cart/checkout pricing, group price lists & card guard', () => {
  let service: StorefrontService;
  let tx: {
    order: { findUnique: jest.Mock; create: jest.Mock };
    customer: { findUnique: jest.Mock; findFirst: jest.Mock; create: jest.Mock };
    variant: { updateMany: jest.Mock };
  };
  let prisma: {
    variant: { findFirst: jest.Mock };
    product: {
      findMany: jest.Mock;
      count: jest.Mock;
      findFirst: jest.Mock;
      update: jest.Mock;
    };
    customer: { findUnique: jest.Mock };
    $transaction: jest.Mock;
  };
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
      },
      $transaction: jest.fn((cb: (client: typeof tx) => Promise<unknown>) =>
        cb(tx),
      ),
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

    service = new StorefrontService(
      prisma as unknown as PrismaService,
      campaignsService as unknown as CampaignsService,
      { sendOrderConfirmation: jest.fn().mockResolvedValue(undefined) } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      priceListsService as unknown as PriceListsService,
      {} as any,
      paymentService as unknown as PaymentService,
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
    const cart = await service.calculateCart([{ variantId: 'var-1', quantity: 1 }]);
    const checkoutRes = await service.checkout({
      items: [{ variantId: 'var-1', quantity: 1 }],
      shippingAddress: {
        fullName: 'Ayşe Yılmaz',
        phone: '05551234567',
        address: 'Moda Cd.',
        city: 'İstanbul',
      },
      paymentMethod: PaymentMethod.CASH,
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
    const cart = await service.calculateCart([{ variantId: 'var-1', quantity: 1 }]);

    const listingDisplayed =
      listing.data[0].salePrice ?? Number(listing.data[0].basePrice);
    const detailDisplayed =
      detail.salePrice !== null ? Number(detail.salePrice) : Number(detail.basePrice);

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
    const cartStd = await service.calculateCart([{ variantId: 'var-std', quantity: 1 }]);
    const cartOvr = await service.calculateCart([{ variantId: 'var-ovr', quantity: 1 }]);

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
    const cart = await service.calculateCart([{ variantId: 'var-1', quantity: 1 }]);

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
    const cart = await service.calculateCart([{ variantId: 'var-1', quantity: 2 }]);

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
    const cart = await service.calculateCart([{ variantId: 'var-1', quantity: 1 }]);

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
    const cart = await service.calculateCart([{ variantId: 'var-1', quantity: 1 }]);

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
      const cart = await service.calculateCart([{ variantId: 'var-1', quantity: 1 }]);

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
    };

    it('rejects CREDIT_CARD checkout with 400 "Kartla ödeme şu an kullanılamıyor" when provider is not configured', async () => {
      paymentService.getPaymentConfig.mockReturnValue({
        cardPaymentEnabled: false,
      });

      await expect(
        service.checkout({
          ...baseCheckoutDto,
          paymentMethod: PaymentMethod.CREDIT_CARD,
        }),
      ).rejects.toThrow(
        new BadRequestException('Kartla ödeme şu an kullanılamıyor'),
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
      paymentService.getPaymentConfig.mockReturnValue({
        cardPaymentEnabled: false,
      });

      for (const method of [PaymentMethod.DEBIT_CARD, PaymentMethod.OTHER]) {
        await expect(
          service.checkout({
            ...baseCheckoutDto,
            paymentMethod: method,
          }),
        ).rejects.toThrow(
          new BadRequestException('Kartla ödeme şu an kullanılamıyor'),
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

    it('exposes shipping info from single constant source matching calculateCart (D3)', async () => {
      setupProductMocks({
        id: 'prod-ship',
        name: 'Eşarp',
        slug: 'esarp',
        basePrice: 100,
        salePrice: null,
        categoryId: 'cat-1',
      });

      const shippingInfo = service.getShippingInfo();
      const cart = await service.calculateCart([
        { variantId: 'var-1', quantity: 1 },
      ]);

      expect(shippingInfo).toEqual({
        freeShippingThreshold: FREE_SHIPPING_THRESHOLD,
        shippingCost: STANDARD_SHIPPING_COST,
      });
      expect(cart.freeShippingThreshold).toBe(
        shippingInfo.freeShippingThreshold,
      );
      expect(cart.shippingCost).toBe(shippingInfo.shippingCost);
    });
  });
});
