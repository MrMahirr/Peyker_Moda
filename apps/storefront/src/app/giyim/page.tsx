"use client";

import {
  CatalogPage,
  CLOTHING_SORT_OPTIONS,
  type CatalogDataSource,
} from "@/components/catalog";

const CLOTHING_DATA_SOURCE: CatalogDataSource = {
  type: "products",
  categorySlug: "giyim",
  limit: 12,
};

export default function ClothingPage() {
  return (
    <CatalogPage
      dataSource={CLOTHING_DATA_SOURCE}
      pageHeaderSlug="giyim"
      allowCategoryQueryParam
      defaultTitle="Giyim Koleksiyonu"
      defaultSubtitle="Sezonun en trend parçalarını ve zamansız tasarımlarını keşfedin."
      enableFilters
      stickyToolbarOnMobile
      sortOptions={CLOTHING_SORT_OPTIONS}
      defaultSortBy="newest"
      emptyState={{
        title: "Ürün bulunamadı",
        description:
          "Seçtiğiniz filtrelere uygun ürün bulunamadı. Farklı filtreler deneyebilirsiniz.",
      }}
    />
  );
}
