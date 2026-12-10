import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

export type DecimalLike = Prisma.Decimal | number | string | null | undefined;

export interface CatalogVariantPricingInput {
  price?: DecimalLike;
  product: {
    salePrice?: DecimalLike;
    basePrice: DecimalLike;
  };
}

export interface StorefrontCampaignPricingInput {
  code?: string | null;
  discountType: string;
  discountValue: DecimalLike;
  productIds?: unknown;
  categoryIds?: unknown;
}

export interface StorefrontPriceListPricingInput {
  scopeType: string;
  productId?: string | null;
  categoryId?: string | null;
  adjustmentType: string;
  amount: DecimalLike;
}

export interface StorefrontProductPricingInput {
  id: string;
  basePrice: DecimalLike;
  salePrice?: DecimalLike;
  categoryId?: string | null;
  category?: { id?: string | null } | null;
}

export interface StorefrontPriceResult {
  /** Karşılaştırma / liste birim fiyatı (pozitif varyant fiyatı varsa o, yoksa ürün basePrice) */
  basePrice: number;
  /** Müşteriye gösterilen ve sepette/ödemede tahsil edilen nihai birim fiyat */
  finalPrice: number;
  /** İndirim varsa geçerli indirimli fiyat, yoksa null (<= 0 salePrice asla geçirilmez) */
  effectiveSalePrice: number | null;
  /** basePrice - finalPrice (>= 0) */
  discountAmount: number;
  /** Yüzde indirim oranı (0..100) */
  discountPercent: number;
}

export interface ValidatedOrderLineResult {
  unitPrice: number;
  discount: number;
  total: number;
  totalCents: number;
}

export interface ValidatedOrderTotalResult {
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  totalCents: number;
}

const DISCOUNT_ALLOWED_ROLES = new Set(['admin', 'manager']);

export function toCents(amount: number): number {
  return Math.round(Number((amount * 100).toFixed(6)));
}

export function fromCents(cents: number): number {
  return Number((cents / 100).toFixed(2));
}

function parsePositivePrice(value: DecimalLike): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    throw new BadRequestException('Ürün birim fiyatı geçersiz');
  }

  return toCents(numeric) > 0 ? numeric : null;
}

interface ResolvedCatalogVariantCents {
  productBaseCents: number;
  variantListCents: number;
  hasVariantPriceOverride: boolean;
  catalogUnitCents: number;
}

function resolveCatalogVariantPricingCents(
  rawProductBasePrice: DecimalLike,
  rawProductSalePrice?: DecimalLike,
  rawVariantPrice?: DecimalLike,
): ResolvedCatalogVariantCents {
  const rawBasePrice = Number(rawProductBasePrice ?? 0);
  if (!Number.isFinite(rawBasePrice) || rawBasePrice < 0) {
    throw new BadRequestException('Ürün birim fiyatı geçersiz');
  }
  const productBaseCents = toCents(rawBasePrice);

  const positiveVariantPrice = parsePositivePrice(rawVariantPrice);
  const positiveVariantCents =
    positiveVariantPrice !== null ? toCents(positiveVariantPrice) : null;

  const variantListCents =
    positiveVariantCents !== null ? positiveVariantCents : productBaseCents;

  // Varyant yalnızca pozitif ve ürünün basePrice değerinden farklı bir fiyata sahipse
  // kendine özel fiyat (override) tanımlı sayılır. Ürün oluştururken basePrice varyanta
  // kopyalandığından variant.price === product.basePrice bir override değildir.
  const hasVariantPriceOverride =
    positiveVariantCents !== null && positiveVariantCents !== productBaseCents;

  let catalogUnitCents = variantListCents;
  if (!hasVariantPriceOverride) {
    const positiveSalePrice = parsePositivePrice(rawProductSalePrice);
    if (positiveSalePrice !== null) {
      const saleCents = toCents(positiveSalePrice);
      if (saleCents < productBaseCents) {
        catalogUnitCents = saleCents;
      }
    }
  }

  return {
    productBaseCents,
    variantListCents,
    hasVariantPriceOverride,
    catalogUnitCents,
  };
}

/**
 * POS ve admin manuel siparişleri için katalog birim fiyatını hesaplar.
 * Mağaza vitrini (`calculateStorefrontPrice`) ile birebir aynı varyant override /
 * `salePrice` kuralını uygular:
 * - `variantListPrice = variant.price > 0 ? variant.price : product.basePrice`
 * - Varyant kendi fiyat override'ına yalnızca `variant.price > 0` VE
 *   `variant.price !== product.basePrice` (kuruş bazında) olduğunda sahiptir.
 * - `salePrice` (> 0 ve < `product.basePrice`) yalnızca override'ı olmayan varyantlara uygulanır.
 *
 * Not: POS satışları ve admin manuel siparişleri kasıtlı olarak mağaza vitrini
 * kampanyalarını ve fiyat listelerini uygulamaz; yalnızca katalog fiyatlarını kullanır.
 */
export function resolveCatalogUnitPrice(
  variant: CatalogVariantPricingInput,
): number {
  const { catalogUnitCents } = resolveCatalogVariantPricingCents(
    variant.product.basePrice,
    variant.product.salePrice,
    variant.price,
  );
  return fromCents(catalogUnitCents);
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === 'string');
}

/**
 * Mağaza vitrini (ürün listeleme, ürün detayı, koleksiyon, favoriler), sepet ve
 * ödeme (checkout) akışlarının tamamı tarafından kullanılan tek fiyat hesaplama
 * fonksiyonu.
 *
 * Fiyatlandırma kuralları (`resolveCatalogUnitPrice` ile ortak temel kural):
 * 1. `<= 0`, `null` veya `undefined` değerler "tanımsız" kabul edilir (ör. salePrice = 0
 *    veya variant.price = 0 gerçek fiyat değildir).
 * 2. Liste fiyatı (`variantListPrice`): pozitif bir `variantPrice` varsa odur; aksi halde
 *    `product.basePrice`.
 * 3. Varyant kendi fiyat override'ına yalnızca `variantPrice > 0` VE kuruş bazında
 *    `variantPrice !== product.basePrice` olduğunda sahiptir.
 * 4. `salePrice` (> 0 ve < `product.basePrice`) yalnızca kendi override'ı OLMAYAN varyantlara
 *    uygulanır; override'ı olan varyantlarda `salePrice` uygulanmaz (override kazanır).
 * 5. İndirimler ASLA üst üste binmez (non-stacking):
 *    - Aktif kampanyalar ve aktif fiyat listeleri her zaman `variantListPrice` üzerinden
 *      hesaplanır (asla `salePrice` üzerine uygulanmaz).
 *    - Nihai fiyat = `min(variantListPrice-veya-salePrice, kampanya(variantListPrice), fiyatListesi(variantListPrice))`.
 * 6. Tüm hesaplamalar kuruş (integer cents) üzerinden yapılır; gösterilen fiyat ile
 *    tahsil edilen fiyat birebir aynıdır.
 */
export function calculateStorefrontPrice(
  product: StorefrontProductPricingInput,
  campaigns: readonly StorefrontCampaignPricingInput[] = [],
  priceLists: readonly StorefrontPriceListPricingInput[] = [],
  variantPrice?: DecimalLike,
): StorefrontPriceResult {
  const { variantListCents, catalogUnitCents } =
    resolveCatalogVariantPricingCents(
      product.basePrice,
      product.salePrice,
      variantPrice,
    );

  const referenceBaseCents = variantListCents;
  let bestCents = catalogUnitCents;

  const categoryId = product.categoryId ?? product.category?.id ?? '';

  // Aktif otomatik kampanyalar: kodlu kampanyalar hariç tutulur (çift indirimi önlemek için)
  // ve her zaman referans baz fiyat üzerinden hesaplanır (üst üste binmez)
  for (const campaign of campaigns) {
    if (typeof campaign.code === 'string' && campaign.code.trim().length > 0) {
      continue;
    }

    const productIds = toStringArray(campaign.productIds);
    const categoryIds = toStringArray(campaign.categoryIds);
    const applies =
      productIds.includes(product.id) ||
      (Boolean(categoryId) && categoryIds.includes(categoryId));

    if (!applies) {
      continue;
    }

    const discountValue = Number(campaign.discountValue ?? 0);
    if (!Number.isFinite(discountValue) || discountValue <= 0) {
      continue;
    }

    let campaignCents = referenceBaseCents;
    if (campaign.discountType === 'PERCENTAGE') {
      const discountCents = Math.round(
        Number(((referenceBaseCents * discountValue) / 100).toFixed(6)),
      );
      campaignCents = Math.max(0, referenceBaseCents - discountCents);
    } else if (campaign.discountType === 'FIXED_AMOUNT') {
      campaignCents = Math.max(0, referenceBaseCents - toCents(discountValue));
    }

    if (campaignCents < bestCents) {
      bestCents = campaignCents;
    }
  }

  // Aktif fiyat listeleri: her zaman referans baz fiyat üzerinden hesaplanır (üst üste binmez)
  for (const pl of priceLists) {
    const applies =
      pl.scopeType === 'ALL_PRODUCTS' ||
      (pl.scopeType === 'PRODUCT' && pl.productId === product.id) ||
      (pl.scopeType === 'CATEGORY' &&
        Boolean(categoryId) &&
        pl.categoryId === categoryId);

    if (!applies) {
      continue;
    }

    const amount = Number(pl.amount ?? 0);
    if (!Number.isFinite(amount) || amount <= 0) {
      continue;
    }

    let plCents = referenceBaseCents;
    if (pl.adjustmentType === 'PERCENTAGE_DISCOUNT') {
      const discountCents = Math.round(
        Number(((referenceBaseCents * amount) / 100).toFixed(6)),
      );
      plCents = Math.max(0, referenceBaseCents - discountCents);
    } else if (pl.adjustmentType === 'FIXED_DISCOUNT') {
      plCents = Math.max(0, referenceBaseCents - toCents(amount));
    } else if (pl.adjustmentType === 'FIXED_PRICE') {
      const positiveFixed = parsePositivePrice(pl.amount);
      if (positiveFixed !== null) {
        plCents = toCents(positiveFixed);
      }
    }

    if (plCents < bestCents) {
      bestCents = plCents;
    }
  }

  const basePrice = fromCents(referenceBaseCents);
  const finalPrice = fromCents(bestCents);
  const discountCents = Math.max(0, referenceBaseCents - bestCents);
  const discountAmount = fromCents(discountCents);
  const discountPercent =
    referenceBaseCents > 0 ? (discountCents / referenceBaseCents) * 100 : 0;

  return {
    basePrice,
    finalPrice,
    effectiveSalePrice: bestCents < referenceBaseCents ? finalPrice : null,
    discountAmount,
    discountPercent,
  };
}

/**
 * Listeleme / detay / koleksiyon / favoriler başlık fiyatını hesaplar:
 * Ürünün varyantları varsa tüm varyantlar üzerinden `calculateStorefrontPrice` ile
 * en düşük nihai fiyatı (en ucuz varyant) seçer; varyant yoksa ürün seviyesinde hesaplar.
 * Böylece başlık fiyatı en az en ucuz varyantın sepet birim fiyatıyla daima birebir eşleşir.
 */
export function calculateStorefrontProductHeadlinePrice(
  product: StorefrontProductPricingInput & {
    variants?: ReadonlyArray<{ price?: DecimalLike }>;
  },
  campaigns: readonly StorefrontCampaignPricingInput[] = [],
  priceLists: readonly StorefrontPriceListPricingInput[] = [],
): StorefrontPriceResult {
  const variants = product.variants;
  if (!variants || variants.length === 0) {
    return calculateStorefrontPrice(product, campaigns, priceLists);
  }

  let bestPricing: StorefrontPriceResult | null = null;
  let bestFinalCents = Infinity;

  for (const variant of variants) {
    const pricing = calculateStorefrontPrice(
      product,
      campaigns,
      priceLists,
      variant.price,
    );
    const finalCents = toCents(pricing.finalPrice);
    if (bestPricing === null || finalCents < bestFinalCents) {
      bestPricing = pricing;
      bestFinalCents = finalCents;
    }
  }

  return bestPricing!;
}

export function assertDiscountPermission(
  roleName: string | undefined,
  lineDiscounts: number[],
  orderDiscount: number,
): void {
  const hasLineDiscount = lineDiscounts.some(
    (discount) => toCents(discount || 0) > 0,
  );
  const hasOrderDiscount = toCents(orderDiscount || 0) > 0;

  if (!hasLineDiscount && !hasOrderDiscount) {
    return;
  }

  if (!roleName || !DISCOUNT_ALLOWED_ROLES.has(roleName.toLowerCase())) {
    throw new ForbiddenException(
      'İndirim uygulama yetkiniz bulunmamaktadır. Yalnızca yönetici veya mağaza müdürü indirim uygulayabilir.',
    );
  }
}

export function calculateValidatedOrderLine(
  unitPrice: number,
  quantity: number,
  rawDiscount = 0,
): ValidatedOrderLineResult {
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new BadRequestException('Ürün miktarı en az 1 olmalıdır');
  }

  if (!Number.isFinite(rawDiscount) || rawDiscount < 0) {
    throw new BadRequestException('Satır indirimi negatif olamaz');
  }

  const unitPriceCents = toCents(unitPrice);
  const grossCents = unitPriceCents * quantity;
  const discountCents = toCents(rawDiscount);

  if (discountCents > grossCents) {
    throw new BadRequestException(
      'Satır indirimi ürün satır tutarından büyük olamaz',
    );
  }

  const totalCents = grossCents - discountCents;
  return {
    unitPrice: fromCents(unitPriceCents),
    discount: fromCents(discountCents),
    total: fromCents(totalCents),
    totalCents,
  };
}

export function calculateValidatedOrderTotal(
  subtotalCents: number,
  rawOrderDiscount = 0,
): ValidatedOrderTotalResult {
  if (!Number.isFinite(rawOrderDiscount) || rawOrderDiscount < 0) {
    throw new BadRequestException('Genel indirim tutarı negatif olamaz');
  }

  const discountCents = toCents(rawOrderDiscount);
  if (discountCents > subtotalCents) {
    throw new BadRequestException(
      'Genel indirim tutarı ara toplamdan büyük olamaz',
    );
  }

  const totalCents = subtotalCents - discountCents;
  if (totalCents <= 0) {
    throw new BadRequestException(
      'Sipariş toplam tutarı 0 TL’den büyük olmalıdır',
    );
  }

  return {
    subtotal: fromCents(subtotalCents),
    discountAmount: fromCents(discountCents),
    totalAmount: fromCents(totalCents),
    totalCents,
  };
}
