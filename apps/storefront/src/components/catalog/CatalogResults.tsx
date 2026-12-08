"use client";

import { useId, useRef, useState } from "react";
import type * as React from "react";

import type { ProductCardProduct } from "@/components/shared/product-card/types";
import type { Product } from "@/lib/api";

import { CatalogFilters } from "./CatalogFilters";
import { CatalogGrid } from "./CatalogGrid";
import { CatalogToolbar } from "./CatalogToolbar";
import { useCatalog } from "./hooks/useCatalog";
import { useCatalogFilters } from "./hooks/useCatalogFilters";
import type {
  CatalogContentRenderContext,
  CatalogDataSource,
  CatalogEmptyConfig,
  CatalogSortOption,
  CatalogToolbarLayout,
} from "./types";

type ProductsDataSource = Extract<CatalogDataSource, { type: "products" }>;
type StaticDataSource = Exclude<CatalogDataSource, { type: "products" }>;

interface SharedCatalogResultsProps {
  showToolbar: boolean;
  toolbarLayout?: CatalogToolbarLayout;
  stickyToolbarOnMobile: boolean;
  resultsCountLabel?: (total: number) => React.ReactNode;
  gridClassName: string;
  skeletonCount: number;
  mapProductToCard?: (product: Product, index: number) => ProductCardProduct;
  renderContent?: (ctx: CatalogContentRenderContext) => React.ReactNode;
  emptyState?: CatalogEmptyConfig;
}

export interface CatalogResultsProps extends SharedCatalogResultsProps {
  dataSource: ProductsDataSource;
  allowCategoryQueryParam: boolean;
  enableFilters: boolean;
  sortOptions?: CatalogSortOption[];
  defaultSortBy: string;
}

export function CatalogResults({
  dataSource,
  allowCategoryQueryParam,
  enableFilters,
  showToolbar,
  toolbarLayout,
  stickyToolbarOnMobile,
  sortOptions,
  defaultSortBy,
  resultsCountLabel,
  gridClassName,
  skeletonCount,
  mapProductToCard,
  renderContent,
  emptyState,
}: CatalogResultsProps) {
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const resultsHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const mobileFiltersSheetId = useId();

  const allowedSorts = sortOptions?.map((option) => option.value);

  const {
    filters,
    sortBy,
    categoryQuery,
    getActivePriceRange,
    activeChips,
    activeFilterCount,
    setSortBy,
    handleSizeChange,
    handleColorChange,
    handlePriceChange,
    handlePriceCommit,
    removeChip,
    clearFilters,
  } = useCatalogFilters({
    defaultSortBy,
    allowedSorts,
  });

  const activeCategoryQuery = allowCategoryQueryParam ? categoryQuery : "";
  const effectiveCategorySlug = activeCategoryQuery || dataSource.categorySlug;

  const {
    products,
    total,
    priceRange,
    loading,
    loadingMore,
    error,
    hasMore,
    loadMore,
    retry,
  } = useCatalog({
    dataSource: { ...dataSource, categorySlug: effectiveCategorySlug },
    filters: enableFilters ? filters : undefined,
    sortBy,
  });

  const gridElement = (
    <CatalogGrid
      products={products}
      loading={loading}
      loadingMore={loadingMore}
      error={error}
      hasMore={hasMore}
      onLoadMore={loadMore}
      onRetry={retry}
      gridClassName={gridClassName}
      skeletonCount={skeletonCount}
      mapProductToCard={mapProductToCard}
      emptyState={emptyState}
      activeFilterCount={enableFilters ? activeFilterCount : 0}
      onClearFilters={enableFilters ? clearFilters : undefined}
    />
  );

  return (
    <>
      {showToolbar && (
        <CatalogToolbar
          total={total}
          loading={loading}
          resultsCountLabel={resultsCountLabel}
          resultsHeadingRef={resultsHeadingRef}
          sortBy={sortBy}
          sortOptions={sortOptions}
          onSortChange={setSortBy}
          showMobileFilterButton={enableFilters}
          activeFilterCount={activeFilterCount}
          mobileOpen={mobileFilterOpen}
          mobileFiltersId={mobileFiltersSheetId}
          onOpenMobileFilters={() => setMobileFilterOpen(true)}
          activeChips={enableFilters ? activeChips : []}
          onRemoveChip={removeChip}
          onClearFilters={clearFilters}
          layout={toolbarLayout}
          stickyOnMobile={stickyToolbarOnMobile}
        />
      )}

      {renderContent ? (
        renderContent({ products, total, loading, error, retry })
      ) : enableFilters ? (
        <div className="flex gap-10">
          <CatalogFilters
            categorySlug={effectiveCategorySlug}
            priceRange={priceRange}
            selectedSizes={filters.sizes}
            selectedColors={filters.colors}
            getActivePriceRange={getActivePriceRange}
            activeFilterCount={activeFilterCount}
            total={total}
            loading={loading}
            mobileOpen={mobileFilterOpen}
            sheetId={mobileFiltersSheetId}
            onMobileOpenChange={setMobileFilterOpen}
            resultsHeadingRef={resultsHeadingRef}
            onSizeChange={handleSizeChange}
            onColorChange={handleColorChange}
            onPriceChange={handlePriceChange}
            onPriceCommit={handlePriceCommit}
            onClearFilters={clearFilters}
          />
          <div className="min-w-0 flex-1">{gridElement}</div>
        </div>
      ) : (
        gridElement
      )}
    </>
  );
}

export interface StaticCatalogResultsProps extends SharedCatalogResultsProps {
  dataSource: StaticDataSource;
}

export function StaticCatalogResults({
  dataSource,
  showToolbar,
  toolbarLayout,
  stickyToolbarOnMobile,
  resultsCountLabel,
  gridClassName,
  skeletonCount,
  mapProductToCard,
  renderContent,
  emptyState,
}: StaticCatalogResultsProps) {
  const {
    products,
    total,
    loading,
    loadingMore,
    error,
    hasMore,
    loadMore,
    retry,
  } = useCatalog({ dataSource });

  return (
    <>
      {showToolbar && (
        <CatalogToolbar
          total={total}
          loading={loading}
          resultsCountLabel={resultsCountLabel}
          layout={toolbarLayout}
          stickyOnMobile={stickyToolbarOnMobile}
        />
      )}

      {renderContent ? (
        renderContent({ products, total, loading, error, retry })
      ) : (
        <CatalogGrid
          products={products}
          loading={loading}
          loadingMore={loadingMore}
          error={error}
          hasMore={hasMore}
          onLoadMore={loadMore}
          onRetry={retry}
          gridClassName={gridClassName}
          skeletonCount={skeletonCount}
          mapProductToCard={mapProductToCard}
          emptyState={emptyState}
        />
      )}
    </>
  );
}
