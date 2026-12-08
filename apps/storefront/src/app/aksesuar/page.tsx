"use client";

import { Sparkles } from "lucide-react";

import {
  ACCESSORIES_SORT_OPTIONS,
  CatalogPage,
  type CatalogDataSource,
} from "@/components/catalog";

const ACCESSORIES_DATA_SOURCE: CatalogDataSource = {
  type: "products",
  categorySlug: "aksesuar",
  limit: 12,
};

export default function AccessoriesPage() {
  return (
    <CatalogPage
      dataSource={ACCESSORIES_DATA_SOURCE}
      pageHeaderSlug="aksesuar"
      defaultTitle="Aksesuarlar"
      defaultSubtitle="Stilinizi tamamlayan özel parçalar."
      headerIcon={<Sparkles className="h-6 w-6 text-amber-400" />}
      enableFilters
      sortOptions={ACCESSORIES_SORT_OPTIONS}
      defaultSortBy="newest"
      emptyState={{
        title: "Ürün bulunamadı",
        description:
          "Seçtiğiniz filtrelere uygun aksesuar bulunamadı. Farklı filtreler deneyebilirsiniz.",
      }}
    />
  );
}
