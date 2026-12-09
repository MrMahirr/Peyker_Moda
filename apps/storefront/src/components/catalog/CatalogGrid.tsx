"use client";

import type * as React from "react";
import { AnimatePresence } from "framer-motion";
import { Loader2, RefreshCw, ShoppingBag } from "lucide-react";

import ProductCard from "@/components/shared/ProductCard";
import type { ProductCardProduct } from "@/components/shared/product-card/types";
import {
  EmptyState,
  ErrorState,
  ProductGridSkeleton,
} from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import type { Product } from "@/lib/api";

import { mapCatalogProductToCard } from "./mappers";
import type { CatalogEmptyConfig } from "./types";

function resolveGridImageSizes(gridClassName: string): string | undefined {
  const hasLg3 = /\blg:grid-cols-3\b/.test(gridClassName);
  const hasMd3 = /\bmd:grid-cols-3\b/.test(gridClassName);

  if (hasLg3) {
    return hasMd3
      ? "(min-width: 768px) 33vw, 50vw"
      : "(min-width: 1024px) 33vw, 50vw";
  }

  if (hasMd3) {
    return "(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw";
  }

  return undefined;
}

export interface CatalogGridProps {
  products: Product[];
  loading: boolean;
  loadingMore?: boolean;
  error: string | null;
  hasMore?: boolean;
  onLoadMore?: () => void;
  onRetry: () => void;
  gridClassName?: string;
  imageSizes?: string;
  skeletonCount?: number;
  mapProductToCard?: (product: Product, index: number) => ProductCardProduct;
  emptyState?: CatalogEmptyConfig;
  activeFilterCount?: number;
  onClearFilters?: () => void;
  errorClassName?: string;
  loadMoreClassName?: string;
}

export function CatalogGrid({
  products,
  loading,
  loadingMore = false,
  error,
  hasMore = false,
  onLoadMore,
  onRetry,
  gridClassName = "grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-3",
  imageSizes,
  skeletonCount = 6,
  mapProductToCard = mapCatalogProductToCard,
  emptyState,
  activeFilterCount = 0,
  onClearFilters,
  errorClassName,
  loadMoreClassName = "mt-16 text-center",
}: CatalogGridProps) {
  if (loading && products.length === 0) {
    return (
      <ProductGridSkeleton
        count={skeletonCount}
        gridClassName={gridClassName}
      />
    );
  }

  if (error && products.length === 0) {
    return (
      <ErrorState
        message={error}
        onRetry={onRetry}
        className={errorClassName}
      />
    );
  }

  if (products.length === 0) {
    const emptyAction: React.ReactNode =
      emptyState?.action ??
      (activeFilterCount > 0 && onClearFilters ? (
        <Button
          type="button"
          variant="outline"
          onClick={onClearFilters}
          className="min-h-[44px] border-stone-300 text-stone-800 hover:border-amber-500 hover:text-amber-700"
        >
          Filtreleri Temizle
        </Button>
      ) : undefined);

    return (
      <EmptyState
        variant={emptyState?.variant ?? "card"}
        icon={
          emptyState?.icon ?? (
            <ShoppingBag className="h-7 w-7 text-stone-400" />
          )
        }
        title={emptyState?.title ?? "Ürün bulunamadı"}
        description={
          emptyState?.description ??
          "Seçtiğiniz filtrelere uygun ürün bulunamadı. Farklı filtreler deneyebilirsiniz."
        }
        action={emptyAction}
      />
    );
  }

  const resolvedImageSizes = imageSizes ?? resolveGridImageSizes(gridClassName);

  return (
    <div aria-busy={loading || loadingMore || undefined}>
      <div className={gridClassName}>
        <AnimatePresence>
          {products.map((product, index) => (
            <ProductCard
              key={product.id}
              product={mapProductToCard(product, index)}
              imageSizes={resolvedImageSizes}
            />
          ))}
        </AnimatePresence>
      </div>

      {error && products.length > 0 && (
        <div
          role="alert"
          className="mt-8 flex flex-col items-center justify-center gap-3 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 sm:flex-row"
        >
          <span>{error}</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onRetry}
            className="min-h-[44px] gap-1.5 border-rose-200 bg-white text-rose-700 hover:bg-rose-100"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Tekrar Dene
          </Button>
        </div>
      )}

      {hasMore && onLoadMore && (
        <div className={loadMoreClassName}>
          <Button
            type="button"
            variant="outline"
            className="min-h-[44px] border-stone-300 px-8 hover:border-amber-500 hover:text-amber-600"
            onClick={onLoadMore}
            disabled={loadingMore}
          >
            {loadingMore ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              "Daha Fazla Göster"
            )}
          </Button>
        </div>
      )}
    </div>
  );
}
