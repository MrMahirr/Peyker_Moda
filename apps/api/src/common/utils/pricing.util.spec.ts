import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  calculateStorefrontPrice,
  calculateStorefrontProductHeadlinePrice,
  resolveCatalogUnitPrice,
} from './pricing.util';

describe('resolveCatalogUnitPrice (D6 & Round 4 #1)', () => {
  it('falls back to product.salePrice when variant.price is 0, negative, null, undefined, or equals basePrice', () => {
    expect(
      resolveCatalogUnitPrice({
        price: 0,
        product: { salePrice: 150, basePrice: 200 },
      }),
    ).toBe(150);

    expect(
      resolveCatalogUnitPrice({
        price: new Prisma.Decimal('0.00'),
        product: {
          salePrice: new Prisma.Decimal('149.90'),
          basePrice: new Prisma.Decimal('199.90'),
        },
      }),
    ).toBe(149.9);

    expect(
      resolveCatalogUnitPrice({
        price: -10,
        product: { salePrice: 120, basePrice: 200 },
      }),
    ).toBe(120);

    expect(
      resolveCatalogUnitPrice({
        price: null,
        product: { salePrice: 175, basePrice: 220 },
      }),
    ).toBe(175);

    // variant.price === basePrice (copied on product creation) is NOT an override -> salePrice applies
    expect(
      resolveCatalogUnitPrice({
        price: 100,
        product: { salePrice: 80, basePrice: 100 },
      }),
    ).toBe(80);

    expect(
      resolveCatalogUnitPrice({
        price: new Prisma.Decimal('100.00'),
        product: {
          salePrice: new Prisma.Decimal('80.00'),
          basePrice: new Prisma.Decimal('100.00'),
        },
      }),
    ).toBe(80);
  });

  it('falls back to product.basePrice when salePrice is unset, <= 0, or >= basePrice', () => {
    expect(
      resolveCatalogUnitPrice({
        price: 0,
        product: { salePrice: 0, basePrice: 250 },
      }),
    ).toBe(250);

    expect(
      resolveCatalogUnitPrice({
        price: null,
        product: { salePrice: -5, basePrice: 250 },
      }),
    ).toBe(250);

    expect(
      resolveCatalogUnitPrice({
        price: 100,
        product: { salePrice: 0, basePrice: 100 },
      }),
    ).toBe(100);

    expect(
      resolveCatalogUnitPrice({
        price: 100,
        product: { salePrice: 120, basePrice: 100 },
      }),
    ).toBe(100);
  });

  it('prefers variant price override (variant.price > 0 and !== basePrice) over product.salePrice', () => {
    expect(
      resolveCatalogUnitPrice({
        price: 185.5,
        product: { salePrice: 150, basePrice: 200 },
      }),
    ).toBe(185.5);

    expect(
      resolveCatalogUnitPrice({
        price: 120,
        product: { salePrice: 80, basePrice: 100 },
      }),
    ).toBe(120);
  });

  it('throws BadRequestException when basePrice is negative or non-numeric', () => {
    expect(() =>
      resolveCatalogUnitPrice({
        price: 0,
        product: { salePrice: 0, basePrice: -1 },
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      resolveCatalogUnitPrice({
        price: 'not-a-number',
        product: { salePrice: null, basePrice: 100 },
      }),
    ).toThrow(BadRequestException);
  });
});

describe('calculateStorefrontPrice & headline price (non-stacking, <=0 unset, Round 4 #1)', () => {
  it('applies salePrice when variant.price == basePrice and never stacks 15% campaign: min(80, 85) = 80', () => {
    const res = calculateStorefrontPrice(
      { id: 'p-1', basePrice: 100, salePrice: 80, categoryId: 'c-1' },
      [
        {
          discountType: 'PERCENTAGE',
          discountValue: 15,
          productIds: ['p-1'],
          categoryIds: [],
        },
      ],
      [],
      100,
    );

    expect(res.basePrice).toBe(100);
    expect(res.finalPrice).toBe(80);
    expect(res.effectiveSalePrice).toBe(80);
    expect(res.discountAmount).toBe(20);
  });

  it('picks campaign price when campaign beats salePrice', () => {
    const res = calculateStorefrontPrice(
      { id: 'p-1', basePrice: 100, salePrice: 80, categoryId: 'c-1' },
      [
        {
          discountType: 'PERCENTAGE',
          discountValue: 30,
          productIds: ['p-1'],
          categoryIds: [],
        },
      ],
      [],
      100,
    );

    expect(res.finalPrice).toBe(70);
    expect(res.effectiveSalePrice).toBe(70);
    expect(res.discountAmount).toBe(30);
  });

  it('treats salePrice <= 0 as unset and returns effectiveSalePrice = null when no discount applies', () => {
    const zeroSale = calculateStorefrontPrice(
      { id: 'p-2', basePrice: 100, salePrice: 0 },
      [],
      [],
      100,
    );
    expect(zeroSale.finalPrice).toBe(100);
    expect(zeroSale.effectiveSalePrice).toBeNull();
    expect(zeroSale.discountAmount).toBe(0);

    const negSale = calculateStorefrontPrice({
      id: 'p-2',
      basePrice: 100,
      salePrice: -10,
    });
    expect(negSale.finalPrice).toBe(100);
    expect(negSale.effectiveSalePrice).toBeNull();
  });

  it('applies active price lists against variantListPrice (non-stacking) and ignores FIXED_PRICE <= 0', () => {
    const res = calculateStorefrontPrice(
      { id: 'p-3', basePrice: 100, salePrice: 80, categoryId: 'cat-1' },
      [],
      [
        {
          scopeType: 'CATEGORY',
          categoryId: 'cat-1',
          adjustmentType: 'PERCENTAGE_DISCOUNT',
          amount: 25,
        },
        {
          scopeType: 'ALL_PRODUCTS',
          adjustmentType: 'FIXED_PRICE',
          amount: 0,
        },
      ],
      100,
    );

    expect(res.finalPrice).toBe(75);
    expect(res.effectiveSalePrice).toBe(75);
  });

  it('does NOT apply salePrice to variant with its own price override (120 !== 100), but still applies campaign to override price', () => {
    const overrideOnly = calculateStorefrontPrice(
      { id: 'p-4', basePrice: 100, salePrice: 80 },
      [],
      [],
      120,
    );
    expect(overrideOnly.basePrice).toBe(120);
    expect(overrideOnly.finalPrice).toBe(120);
    expect(overrideOnly.effectiveSalePrice).toBeNull();

    const overrideWithCampaign = calculateStorefrontPrice(
      { id: 'p-4', basePrice: 100, salePrice: 80 },
      [
        {
          discountType: 'PERCENTAGE',
          discountValue: 10,
          productIds: ['p-4'],
        },
      ],
      [],
      150,
    );
    expect(overrideWithCampaign.basePrice).toBe(150);
    expect(overrideWithCampaign.finalPrice).toBe(135);
    expect(overrideWithCampaign.effectiveSalePrice).toBe(135);
  });

  it('ignores variantPrice <= 0 and applies salePrice when variantPrice is 0', () => {
    const zeroVariant = calculateStorefrontPrice(
      { id: 'p-4', basePrice: 100, salePrice: 80 },
      [],
      [],
      0,
    );
    expect(zeroVariant.finalPrice).toBe(80);
  });

  it('calculateStorefrontProductHeadlinePrice picks the cheapest variant pricing', () => {
    const mixed = calculateStorefrontProductHeadlinePrice({
      id: 'p-5',
      basePrice: 100,
      salePrice: 80,
      variants: [{ price: 120 }, { price: 100 }],
    });
    expect(mixed.basePrice).toBe(100);
    expect(mixed.finalPrice).toBe(80);
    expect(mixed.effectiveSalePrice).toBe(80);

    const allOverrides = calculateStorefrontProductHeadlinePrice({
      id: 'p-6',
      basePrice: 100,
      salePrice: 80,
      variants: [{ price: 150 }, { price: 120 }],
    });
    expect(allOverrides.basePrice).toBe(120);
    expect(allOverrides.finalPrice).toBe(120);
    expect(allOverrides.effectiveSalePrice).toBeNull();
  });

  it('excludes coded campaigns (code != null) from automatic storefront pricing (M3)', () => {
    const res = calculateStorefrontPrice(
      { id: 'p-coded', basePrice: 100, salePrice: null, categoryId: 'c-1' },
      [
        {
          code: 'YAZ50',
          discountType: 'PERCENTAGE',
          discountValue: 50,
          productIds: ['p-coded'],
          categoryIds: [],
        },
        {
          code: null,
          discountType: 'PERCENTAGE',
          discountValue: 10,
          productIds: ['p-coded'],
          categoryIds: [],
        },
      ],
    );

    expect(res.finalPrice).toBe(90);
    expect(res.discountAmount).toBe(10);
  });
});
