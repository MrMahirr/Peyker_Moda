import type { Product } from "@/lib/api/types";
import { getNormalizedVariantStock } from "@/lib/cart/availability";
import { BRAND_CONFIG } from "@/lib/site/siteConfig";
import { resolveProductImages } from "@/lib/utils";
import { stripHtmlAndNormalizeWhitespace, toAbsoluteUrl } from "./url";

const SCHEMA_IN_STOCK = "https://schema.org/InStock";
const SCHEMA_OUT_OF_STOCK = "https://schema.org/OutOfStock";
const SCHEMA_NEW_CONDITION = "https://schema.org/NewCondition";

function toValidPrice(value: unknown): number | null {
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric) || numeric < 0) {
    return null;
  }
  return numeric;
}

function buildProductOffers(
  product: Product,
  productUrl: string,
): Record<string, unknown> | undefined {
  const variants = Array.isArray(product.variants) ? product.variants : [];

  const seller = {
    "@type": "Organization",
    name: BRAND_CONFIG.name,
  };

  if (variants.length > 0) {
    const totalStock = variants.reduce(
      (sum, variant) => sum + getNormalizedVariantStock(variant),
      0,
    );
    const availability =
      totalStock > 0 ? SCHEMA_IN_STOCK : SCHEMA_OUT_OF_STOCK;

    const variantPrices = variants
      .map((variant) => toValidPrice(variant.price))
      .filter((price): price is number => price !== null);

    const fallbackPrice = toValidPrice(product.price);
    const prices =
      variantPrices.length > 0
        ? variantPrices
        : fallbackPrice !== null
          ? [fallbackPrice]
          : [];

    if (prices.length === 0) {
      return undefined;
    }

    const lowPrice = Math.min(...prices);
    const highPrice = Math.max(...prices);

    if (lowPrice === highPrice) {
      return {
        "@type": "Offer",
        url: productUrl,
        priceCurrency: "TRY",
        price: lowPrice,
        availability,
        itemCondition: SCHEMA_NEW_CONDITION,
        seller,
      };
    }

    return {
      "@type": "AggregateOffer",
      url: productUrl,
      priceCurrency: "TRY",
      lowPrice,
      highPrice,
      offerCount: variantPrices.length,
      availability,
      itemCondition: SCHEMA_NEW_CONDITION,
      seller,
    };
  }

  const productPrice = toValidPrice(product.price);
  if (productPrice === null) {
    return undefined;
  }

  const availability =
    Math.max(0, Number(product.stock) || 0) > 0
      ? SCHEMA_IN_STOCK
      : SCHEMA_OUT_OF_STOCK;

  return {
    "@type": "Offer",
    url: productUrl,
    priceCurrency: "TRY",
    price: productPrice,
    availability,
    itemCondition: SCHEMA_NEW_CONDITION,
    seller,
  };
}

export function buildProductFallbackDescription(productName: string): string {
  return `${BRAND_CONFIG.name}'nın yeni sezon koleksiyonundan ${productName} ürününü keşfedin.`;
}

export function buildProductJsonLd(product: Product): Record<string, unknown> {
  const productUrl = toAbsoluteUrl(
    `/urun/${encodeURIComponent(product.slug)}`,
  );
  const resolvedImages = resolveProductImages(product.images).map(
    toAbsoluteUrl,
  );
  const images =
    resolvedImages.length > 0
      ? resolvedImages
      : [toAbsoluteUrl(BRAND_CONFIG.ogImagePath)];

  const description =
    stripHtmlAndNormalizeWhitespace(product.description) ||
    buildProductFallbackDescription(product.name);

  const jsonLd: Record<string, unknown> = {
    "@type": "Product",
    name: product.name,
    description,
    image: images,
    url: productUrl,
    brand: {
      "@type": "Brand",
      name: BRAND_CONFIG.name,
    },
  };

  if (product.sku?.trim()) {
    jsonLd.sku = product.sku.trim();
  }

  if (product.category?.name?.trim()) {
    jsonLd.category = product.category.name.trim();
  }

  const offers = buildProductOffers(product, productUrl);
  if (offers) {
    jsonLd.offers = offers;
  }

  return jsonLd;
}
