import type { ProductCardProduct } from "@/components/shared/product-card/types";
import type { Product } from "@/lib/api";
import { calculateDiscount, resolveProductImages } from "@/lib/utils";

import type { CatalogSortOption } from "./types";

export const CLOTHING_SORT_OPTIONS: CatalogSortOption[] = [
  { value: "newest", label: "En Yeniler" },
  { value: "bestseller", label: "Çok Satanlar" },
  { value: "price_asc", label: "Fiyat: Artan" },
  { value: "price_desc", label: "Fiyat: Azalan" },
  { value: "popular", label: "Popüler" },
];

export const ACCESSORIES_SORT_OPTIONS: CatalogSortOption[] = [
  { value: "newest", label: "En Yeniler" },
  { value: "bestseller", label: "Çok Satanlar" },
  { value: "price_asc", label: "Fiyat: Artan" },
  { value: "price_desc", label: "Fiyat: Azalan" },
];

export const SALE_SORT_OPTIONS: CatalogSortOption[] = [
  { value: "discount", label: "En Yüksek İndirim" },
  { value: "bestseller", label: "Çok Satanlar" },
  { value: "price_asc", label: "Fiyat: Artan" },
  { value: "price_desc", label: "Fiyat: Azalan" },
  { value: "newest", label: "En Yeniler" },
];

export const SEARCH_SORT_OPTIONS: CatalogSortOption[] = [
  { value: "newest", label: "En Yeni" },
  { value: "bestseller", label: "Çok Satanlar" },
  { value: "price_asc", label: "Fiyat: Düşükten Yükseğe" },
  { value: "price_desc", label: "Fiyat: Yüksekten Düşüğe" },
];

export function mapCatalogProductToCard(product: Product): ProductCardProduct {
  return {
    id: product.id,
    name: product.name,
    price: product.price,
    oldPrice: product.compareAtPrice || null,
    image: resolveProductImages(product.images)[0] || "/placeholder.svg",
    tag: product.tags?.[0] || "",
    slug: product.slug,
    stock: product.stock,
    variants: product.variants,
  };
}

export function mapSaleProductToCard(product: Product): ProductCardProduct {
  const compareAtPrice = product.compareAtPrice;
  const hasDiscount =
    typeof compareAtPrice === "number" && compareAtPrice > product.price;

  return {
    ...mapCatalogProductToCard(product),
    tag: hasDiscount
      ? `%${calculateDiscount(product.price, compareAtPrice)} İndirim`
      : "",
  };
}

export function mapBestSellerProductToCard(
  product: Product,
  index: number,
): ProductCardProduct {
  return {
    ...mapCatalogProductToCard(product),
    tag:
      index === 0
        ? "#1 En Çok Satan"
        : index < 3
          ? `#${index + 1} Popüler`
          : product.tags?.[0] || "",
  };
}

export function mapNewArrivalProductToCard(
  product: Product,
): ProductCardProduct {
  return {
    ...mapCatalogProductToCard(product),
    tag: product.tags?.[0] || "Yeni",
  };
}
