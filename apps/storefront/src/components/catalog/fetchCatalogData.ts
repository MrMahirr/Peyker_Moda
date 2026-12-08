import { storeApi, type Product, type ProductPriceRange } from "@/lib/api";

import type { CatalogDataSource, CatalogFilterValues } from "./types";

export interface CatalogFetchResult {
  products: Product[];
  total: number;
  totalPages: number;
  priceRange: ProductPriceRange | null;
}

export function mergeUniqueProducts(
  existing: Product[],
  incoming: Product[],
): Product[] {
  const seen = new Set(existing.map((item) => item.id));
  const merged = [...existing];
  for (const product of incoming) {
    if (!seen.has(product.id)) {
      seen.add(product.id);
      merged.push(product);
    }
  }
  return merged;
}

export interface FetchCatalogParams {
  dataSourceType: CatalogDataSource["type"];
  categorySlug?: string;
  onSale: boolean;
  search?: string;
  page: number;
  limit: number;
  sortBy: string;
  filters: CatalogFilterValues;
  signal: AbortSignal;
}

export async function fetchCatalogData({
  dataSourceType,
  categorySlug,
  onSale,
  search,
  page,
  limit,
  sortBy,
  filters,
  signal,
}: FetchCatalogParams): Promise<CatalogFetchResult> {
  if (dataSourceType === "topProducts") {
    const items = await storeApi.getTopProducts(limit, { signal });
    return {
      products: items,
      total: items.length,
      totalPages: 1,
      priceRange: null,
    };
  }

  if (dataSourceType === "newArrivals") {
    const items = await storeApi.getNewArrivals(limit, { signal });
    return {
      products: items,
      total: items.length,
      totalPages: 1,
      priceRange: null,
    };
  }

  const result = await storeApi.getProducts(
    {
      categorySlug,
      onSale: onSale || undefined,
      search,
      page,
      limit,
      sortBy,
      sizes: filters.sizes.length > 0 ? filters.sizes : undefined,
      colors: filters.colors.length > 0 ? filters.colors : undefined,
      minPrice: filters.minPrice ?? undefined,
      maxPrice: filters.maxPrice ?? undefined,
    },
    { signal },
  );

  return {
    products: result.products,
    total: result.total,
    totalPages: result.totalPages,
    priceRange: result.priceRange ?? null,
  };
}
