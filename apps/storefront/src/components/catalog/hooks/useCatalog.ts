"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { isApiError, type Product, type ProductPriceRange } from "@/lib/api";

import { fetchCatalogData, mergeUniqueProducts } from "../fetchCatalogData";
import type { CatalogDataSource, CatalogFilterValues } from "../types";

const EMPTY_FILTERS: CatalogFilterValues = {
  sizes: [],
  colors: [],
  minPrice: null,
  maxPrice: null,
};

interface ScopedPageState {
  filterKey: string;
  page: number;
}

interface CatalogResultState {
  scopeKey: string;
  resolvedQueryKey: string;
  products: Product[];
  total: number;
  totalPages: number;
  priceRange: ProductPriceRange | null;
  error: string | null;
}

export interface UseCatalogOptions {
  dataSource: CatalogDataSource;
  filters?: CatalogFilterValues;
  sortBy?: string;
}

export function useCatalog({
  dataSource,
  filters = EMPTY_FILTERS,
  sortBy = "newest",
}: UseCatalogOptions) {
  const isProductsSource = dataSource.type === "products";
  const categorySlug = isProductsSource ? dataSource.categorySlug : undefined;
  const onSale = isProductsSource ? Boolean(dataSource.onSale) : false;
  const normalizedSearch = isProductsSource
    ? dataSource.search?.trim() || undefined
    : undefined;
  const enabled = isProductsSource ? (dataSource.enabled ?? true) : true;
  const limit =
    dataSource.limit ??
    (dataSource.type === "topProducts"
      ? 10
      : dataSource.type === "newArrivals"
        ? 8
        : 12);

  const scopeKey = isProductsSource
    ? `products::${categorySlug ?? ""}::${onSale ? "1" : "0"}::${normalizedSearch ?? ""}`
    : `${dataSource.type}::${limit}`;

  const filterKey = useMemo(
    () =>
      isProductsSource
        ? JSON.stringify({
            scopeKey,
            sortBy,
            sizes: filters.sizes,
            colors: filters.colors,
            minPrice: filters.minPrice,
            maxPrice: filters.maxPrice,
          })
        : scopeKey,
    [
      filters.colors,
      filters.maxPrice,
      filters.minPrice,
      filters.sizes,
      isProductsSource,
      scopeKey,
      sortBy,
    ],
  );

  const [pageState, setPageState] = useState<ScopedPageState>({
    filterKey,
    page: 1,
  });
  const [retryNonce, setRetryNonce] = useState(0);
  const [resultState, setResultState] = useState<CatalogResultState>({
    scopeKey,
    resolvedQueryKey: "",
    products: [],
    total: 0,
    totalPages: 1,
    priceRange: null,
    error: null,
  });

  const page = pageState.filterKey === filterKey ? pageState.page : 1;
  const queryKey = useMemo(
    () => JSON.stringify({ filterKey, page, limit, retryNonce }),
    [filterKey, limit, page, retryNonce],
  );

  useEffect(() => {
    if (!enabled) return;

    const controller = new AbortController();
    let cancelled = false;

    const loadCatalog = async () => {
      try {
        const result = await fetchCatalogData({
          dataSourceType: dataSource.type,
          categorySlug,
          onSale,
          search: normalizedSearch,
          page,
          limit,
          sortBy,
          filters: {
            sizes: filters.sizes,
            colors: filters.colors,
            minPrice: filters.minPrice,
            maxPrice: filters.maxPrice,
          },
          signal: controller.signal,
        });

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
              result.priceRange !== null
                ? result.priceRange
                : sameScope
                  ? prev.priceRange
                  : null,
            error: null,
          };
        });
      } catch (caughtError) {
        if (cancelled || controller.signal.aborted) return;
        console.error("Failed to fetch catalog products:", caughtError);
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

    void loadCatalog();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    categorySlug,
    dataSource.type,
    enabled,
    filters.colors,
    filters.maxPrice,
    filters.minPrice,
    filters.sizes,
    limit,
    normalizedSearch,
    onSale,
    page,
    queryKey,
    scopeKey,
    sortBy,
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

  const loadMore = useCallback(() => {
    if (!isProductsSource || isFetching || page >= totalPages) return;
    setPageState({ filterKey, page: page + 1 });
  }, [filterKey, isFetching, isProductsSource, page, totalPages]);

  const retry = useCallback(() => {
    setRetryNonce((prev) => prev + 1);
  }, []);

  return {
    products,
    total,
    page,
    totalPages,
    priceRange,
    loading,
    loadingMore,
    error,
    hasMore: isProductsSource && page < totalPages,
    loadMore,
    retry,
  };
}
