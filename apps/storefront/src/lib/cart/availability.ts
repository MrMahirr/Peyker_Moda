import type { ProductVariant } from "@/lib/api";

export const MAX_CART_LINE_QUANTITY = 20;
export const MAX_CART_LINES = 50;

export const UNAVAILABLE_COMBINATION_MESSAGE = "Bu kombinasyon stokta yok";
export const NO_VARIANTS_MESSAGE = "Bu ürün şu anda satın alınamıyor";

export type ProductAvailabilityReason =
  | "NO_VARIANTS"
  | "COMBINATION_NOT_FOUND"
  | "OUT_OF_STOCK"
  | null;

export interface ProductAvailability {
  hasVariants: boolean;
  hasAnyStock: boolean;
  availableSizes: string[];
  availableColors: string[];
  selectedVariant: ProductVariant | undefined;
  canAddToCart: boolean;
  availableStock: number;
  maxOrderableQuantity: number;
  unavailableReason: ProductAvailabilityReason;
  statusMessage: string | null;
}

export const getVariantSize = (variant: ProductVariant): string =>
  (
    variant.attributes?.size ||
    variant.attributes?.beden ||
    variant.attributes?.Beden ||
    variant.attributes?.Size ||
    (variant as unknown as { size?: string }).size ||
    ""
  ).trim();

export const getVariantColor = (variant: ProductVariant): string =>
  (
    variant.attributes?.color ||
    variant.attributes?.renk ||
    variant.attributes?.Renk ||
    variant.attributes?.Color ||
    (variant as unknown as { color?: string }).color ||
    ""
  ).trim();

export const uniqueValues = (values: string[]): string[] =>
  Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));

export const buildVariantDescription = (size: string, color: string): string =>
  [size.trim(), color.trim()].filter(Boolean).join(" / ");

export const getNormalizedVariantStock = (variant?: ProductVariant): number => {
  if (!variant) return 0;
  const parsed = Math.floor(Number(variant.stock ?? 0));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};

export const clampCartQuantity = (
  quantity: number,
  maxStock?: number,
): number => {
  const normalizedMax =
    typeof maxStock === "number" && Number.isFinite(maxStock) && maxStock >= 1
      ? Math.min(Math.floor(maxStock), MAX_CART_LINE_QUANTITY)
      : MAX_CART_LINE_QUANTITY;
  const parsedQty = Number.isFinite(quantity) ? Math.floor(quantity) : 1;
  return Math.max(1, Math.min(parsedQty, normalizedMax));
};

export const pickDefaultVariant = (
  variants?: ProductVariant[],
): ProductVariant | undefined => {
  if (!variants || variants.length === 0) return undefined;
  const inStock = variants.filter((variant) => getNormalizedVariantStock(variant) > 0);
  const pool = inStock.length > 0 ? inStock : variants;
  return pool.reduce((cheapest, current) => {
    const cheapestPrice = Number(cheapest.price);
    const currentPrice = Number(current.price);
    if (!Number.isFinite(cheapestPrice)) return current;
    if (!Number.isFinite(currentPrice)) return cheapest;
    return currentPrice < cheapestPrice ? current : cheapest;
  });
};

export const hasPurchasableVariant = (
  variants?: ProductVariant[],
): boolean => {
  if (!variants || variants.length === 0) return false;
  return variants.some(
    (variant) => Boolean(variant.id) && getNormalizedVariantStock(variant) > 0,
  );
};

export const resolveProductAvailability = (
  variants: ProductVariant[] | undefined,
  selectedSize: string,
  selectedColor: string,
): ProductAvailability => {
  const list = Array.isArray(variants) ? variants : [];
  const availableSizes = uniqueValues(list.map(getVariantSize));
  const availableColors = uniqueValues(list.map(getVariantColor));
  const hasAnyStock = hasPurchasableVariant(list);

  if (list.length === 0) {
    return {
      hasVariants: false,
      hasAnyStock: false,
      availableSizes: [],
      availableColors: [],
      selectedVariant: undefined,
      canAddToCart: false,
      availableStock: 0,
      maxOrderableQuantity: 0,
      unavailableReason: "NO_VARIANTS",
      statusMessage: NO_VARIANTS_MESSAGE,
    };
  }

  const normalizedSize = selectedSize.trim();
  const normalizedColor = selectedColor.trim();

  const matchingVariants = list.filter((variant) => {
    const size = getVariantSize(variant);
    const color = getVariantColor(variant);
    const sizeMatches = availableSizes.length === 0 || size === normalizedSize;
    const colorMatches =
      availableColors.length === 0 || color === normalizedColor;
    return sizeMatches && colorMatches;
  });

  const selectedVariant =
    matchingVariants.find((variant) => getNormalizedVariantStock(variant) > 0) ??
    matchingVariants[0];

  if (!selectedVariant || !selectedVariant.id) {
    return {
      hasVariants: true,
      hasAnyStock,
      availableSizes,
      availableColors,
      selectedVariant: undefined,
      canAddToCart: false,
      availableStock: 0,
      maxOrderableQuantity: 0,
      unavailableReason: "COMBINATION_NOT_FOUND",
      statusMessage: UNAVAILABLE_COMBINATION_MESSAGE,
    };
  }

  const availableStock = getNormalizedVariantStock(selectedVariant);
  if (availableStock <= 0) {
    return {
      hasVariants: true,
      hasAnyStock,
      availableSizes,
      availableColors,
      selectedVariant,
      canAddToCart: false,
      availableStock: 0,
      maxOrderableQuantity: 0,
      unavailableReason: "OUT_OF_STOCK",
      statusMessage: UNAVAILABLE_COMBINATION_MESSAGE,
    };
  }

  return {
    hasVariants: true,
    hasAnyStock,
    availableSizes,
    availableColors,
    selectedVariant,
    canAddToCart: true,
    availableStock,
    maxOrderableQuantity: Math.min(availableStock, MAX_CART_LINE_QUANTITY),
    unavailableReason: null,
    statusMessage: null,
  };
};
