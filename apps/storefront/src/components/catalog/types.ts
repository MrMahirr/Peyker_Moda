import type * as React from "react";

import type { ProductCardProduct } from "@/components/shared/product-card/types";
import type { Product } from "@/lib/api";

export type CatalogToolbarLayout = "stacked-md" | "stacked-start" | "inline";

export interface CatalogSortOption {
  value: string;
  label: string;
}

export interface CatalogFilterValues {
  sizes: string[];
  colors: string[];
  minPrice: number | null;
  maxPrice: number | null;
}

export type CatalogFilterChipType = "size" | "color" | "price";

export interface CatalogFilterChip {
  id: string;
  type: CatalogFilterChipType;
  value: string;
  label: string;
}

export interface CatalogPageHeaderData {
  title: string;
  subtitle?: string;
  imageUrl?: string;
}

export type CatalogDataSource =
  | {
      type: "products";
      categorySlug?: string;
      onSale?: boolean;
      search?: string;
      limit?: number;
      enabled?: boolean;
    }
  | {
      type: "topProducts";
      limit?: number;
    }
  | {
      type: "newArrivals";
      limit?: number;
    };

export interface CatalogEmptyConfig {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  variant?: "plain" | "card" | "dashed";
}

export interface CatalogContentRenderContext {
  products: Product[];
  total: number;
  loading: boolean;
  error: string | null;
  retry: () => void;
}

export interface CatalogPageProps {
  dataSource: CatalogDataSource;
  pageHeaderSlug?: string;
  allowCategoryQueryParam?: boolean;
  defaultTitle: string;
  defaultSubtitle?: string;
  defaultHeaderImage?: string;
  headerIcon?: React.ReactNode;
  renderHero?: (headerData: CatalogPageHeaderData | null) => React.ReactNode;
  enableFilters?: boolean;
  enableToolbar?: boolean;
  toolbarLayout?: CatalogToolbarLayout;
  stickyToolbarOnMobile?: boolean;
  sortOptions?: CatalogSortOption[];
  defaultSortBy?: string;
  resultsCountLabel?: (total: number) => React.ReactNode;
  gridClassName?: string;
  skeletonCount?: number;
  mapProductToCard?: (product: Product, index: number) => ProductCardProduct;
  renderContent?: (ctx: CatalogContentRenderContext) => React.ReactNode;
  emptyState?: CatalogEmptyConfig;
  mainContainerClassName?: string;
  pageClassName?: string;
}
