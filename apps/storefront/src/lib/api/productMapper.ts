import { CollectionData, Product } from "./types";

type BackendProduct = Omit<
  Product,
  "price" | "compareAtPrice" | "stock" | "updatedAt"
> & {
  price?: string | number;
  compareAtPrice?: string | number | null;
  basePrice?: string | number;
  salePrice?: string | number | null;
  stock?: string | number;
  updatedAt?: string | Date | null;
};

const toNumber = (value: string | number | null | undefined): number => {
  if (value === undefined || value === null || value === "") return 0;
  const parsed = typeof value === "string" ? parseFloat(value) : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const mapProduct = (product: unknown): Product => {
  const source = product as BackendProduct | null | undefined;
  if (!source) {
    return source as unknown as Product;
  }

  // Final price comes exclusively from API (no client-side campaign calculation).
  const apiPrice =
    source.price !== undefined
      ? toNumber(source.price)
      : source.salePrice !== undefined && source.salePrice !== null
        ? toNumber(source.salePrice)
        : toNumber(source.basePrice);

  const apiCompareAtPrice =
    source.compareAtPrice !== undefined && source.compareAtPrice !== null
      ? toNumber(source.compareAtPrice)
      : source.basePrice !== undefined && toNumber(source.basePrice) > apiPrice
        ? toNumber(source.basePrice)
        : undefined;

  const mappedVariants = Array.isArray(source.variants)
    ? source.variants.map((variant) => ({
        ...variant,
        price: toNumber(variant.price),
        stock: Math.max(0, Math.floor(toNumber(variant.stock))),
        ...(variant.listPrice !== undefined && variant.listPrice !== null
          ? { listPrice: toNumber(variant.listPrice) }
          : {}),
      }))
    : source.variants;

  const updatedAt =
    typeof source.updatedAt === "string"
      ? source.updatedAt
      : source.updatedAt instanceof Date
        ? source.updatedAt.toISOString()
        : undefined;

  return {
    ...source,
    price: apiPrice,
    compareAtPrice:
      apiCompareAtPrice !== undefined && apiCompareAtPrice > apiPrice
        ? apiCompareAtPrice
        : undefined,
    stock: Math.max(0, Math.floor(toNumber(source.stock))),
    updatedAt,
    ...(mappedVariants !== undefined ? { variants: mappedVariants } : {}),
  };
};

export const mapCollection = (collection: CollectionData): CollectionData => ({
  ...collection,
  products: Array.isArray(collection.products)
    ? collection.products.map(mapProduct)
    : [],
});
