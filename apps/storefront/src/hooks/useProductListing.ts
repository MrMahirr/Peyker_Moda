"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  isApiError,
  storeApi,
  type Product,
  type ProductPriceRange,
} from "@/lib/api";

export interface ProductListingFilters {
  sizes: string[];
  colors: string[];
  priceRange: [number, number] | null;
}

export interface UseProductListingOptions {
  categorySlug?: string;
  onSale?: boolean;
  search?: string;
  initialSortBy?: string;
  limit?: number;
  enabled?: boolean;
}

const EMPTY_FILTERS: ProductListingFilters = {
  sizes: [],
  colors: [],
  priceRange: null,
};

interface ScopedState<T> {
  scopeKey: string;
  value: T;
}

interface ListingResultState {
  scopeKey: string;
  resolvedQueryKey: string;
  products: Product[];
  total: number;
  totalPages: number;
  priceRange: ProductPriceRange | null;
  error: string | null;
}

function mergeUniqueProducts(existing: Product[], incoming: Product[]): Product[] {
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

export function useProductListing({
  categorySlug,
  onSale = false,
  search,
  initialSortBy = "newest",
  limit = 12,
  enabled = true,
}: UseProductListingOptions) {
  const normalizedSearch = search?.trim() || undefined;
  const scopeKey = `${categorySlug ?? ""}::${onSale ? "1" : "0"}::${normalizedSearch ?? ""}`;

  const [sortState, setSortState] = useState<ScopedState<string>>({
    scopeKey,
    value: initialSortBy,
  });
  const [filterState, setFilterState] = useState<
    ScopedState<ProductListingFilters>
  >({
    scopeKey,
    value: EMPTY_FILTERS,
  });
  const [pageState, setPageState] = useState<ScopedState<number>>({
    scopeKey,
    value: 1,
  });
  const [retryNonce, setRetryNonce] = useState(0);

  const [resultState, setResultState] = useState<ListingResultState>({
    scopeKey,
    resolvedQueryKey: "",
    products: [],
    total: 0,
    totalPages: 1,
    priceRange: null,
    error: null,
  });

  const sortBy = sortState.scopeKey === scopeKey ? sortState.value : initialSortBy;
  const filters =
    filterState.scopeKey === scopeKey ? filterState.value : EMPTY_FILTERS;
  const page = pageState.scopeKey === scopeKey ? pageState.value : 1;

  const queryKey = useMemo(
    () =>
      JSON.stringify({
        scopeKey,
        sortBy,
        sizes: filters.sizes,
        colors: filters.colors,
        priceRange: filters.priceRange,
        page,
        limit,
        retryNonce,
      }),
    [
      scopeKey,
      sortBy,
      filters.sizes,
      filters.colors,
      filters.priceRange,
      page,
      limit,
      retryNonce,
    ],
  );

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    const loadProducts = async () => {
      try {
        const result = await storeApi.getProducts(
          {
            categorySlug,
            onSale: onSale || undefined,
            search: normalizedSearch,
            page,
            limit,
            sortBy,
            sizes: filters.sizes.length > 0 ? filters.sizes : undefined,
            colors: filters.colors.length > 0 ? filters.colors : undefined,
            minPrice: filters.priceRange ? filters.priceRange[0] : undefined,
            maxPrice: filters.priceRange ? filters.priceRange[1] : undefined,
          },
          { signal: controller.signal },
        );

        if (cancelled) return;

        setResultState((prev) => {
          const sameScope = prev.scopeKey === scopeKey;
          const nextProducts =
            page > 1 && sameScope
              ? mergeUniqueProducts(prev.products, result.products)
              : result.products;

          return {
            scopeKey,
            resolvedQueryKey: queryKey,
            products: nextProducts,
            total: result.total,
            totalPages: result.totalPages,
            priceRange:
              result.priceRange !== undefined && result.priceRange !== null
                ? result.priceRange
                : sameScope
                  ? prev.priceRange
                  : null,
            error: null,
          };
        });
      } catch (caughtError) {
        if (cancelled || controller.signal.aborted) return;
        console.error("Failed to fetch products:", caughtError);
        const message =
          isApiError(caughtError) && caughtError.message
            ? caughtError.message
            : "Ürünler yüklenirken bir hata oluştu.";

        setResultState((prev) => {
          const sameScope = prev.scopeKey === scopeKey;
          return {
            scopeKey,
            resolvedQueryKey: queryKey,
            products: page > 1 && sameScope ? prev.products : [],
            total: page > 1 && sameScope ? prev.total : 0,
            totalPages: page > 1 && sameScope ? prev.totalPages : 1,
            priceRange: sameScope ? prev.priceRange : null,
            error: message,
          };
        });
      }
    };

    void loadProducts();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    enabled,
    categorySlug,
    onSale,
    normalizedSearch,
    page,
    limit,
    sortBy,
    filters.sizes,
    filters.colors,
    filters.priceRange,
    scopeKey,
    queryKey,
  ]);

  const isSameScopeResult = resultState.scopeKey === scopeKey;
  const products = enabled && isSameScopeResult ? resultState.products : [];
  const total = enabled && isSameScopeResult ? resultState.total : 0;
  const totalPages = enabled && isSameScopeResult ? resultState.totalPages : 1;
  const priceRange =
    enabled && isSameScopeResult ? resultState.priceRange : null;
  const isFetching = enabled && resultState.resolvedQueryKey !== queryKey;
  const loading = isFetching && page === 1;
  const loadingMore = isFetching && page > 1;
  const error =
    enabled && resultState.resolvedQueryKey === queryKey
      ? resultState.error
      : null;

  const setSortBy = useCallback(
    (nextSortBy: string) => {
      setSortState({ scopeKey, value: nextSortBy });
      setPageState({ scopeKey, value: 1 });
    },
    [scopeKey],
  );

  const handleFilterChange = useCallback(
    (nextFilters: ProductListingFilters) => {
      setFilterState({ scopeKey, value: nextFilters });
      setPageState({ scopeKey, value: 1 });
    },
    [scopeKey],
  );

  const loadMore = useCallback(() => {
    if (isFetching || page >= totalPages) return;
    setPageState({ scopeKey, value: page + 1 });
  }, [isFetching, page, scopeKey, totalPages]);

  const retry = useCallback(() => {
    setRetryNonce((prev) => prev + 1);
  }, []);

  return {
    products,
    total,
    page,
    totalPages,
    priceRange,
    sortBy,
    filters,
    loading,
    loadingMore,
    error,
    hasMore: page < totalPages,
    setSortBy,
    handleFilterChange,
    loadMore,
    retry,
  };
}
