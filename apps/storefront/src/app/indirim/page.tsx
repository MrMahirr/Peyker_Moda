"use client";

import Link from "next/link";
import { Tag } from "lucide-react";

import {
  CatalogPage,
  mapSaleProductToCard,
  SALE_SORT_OPTIONS,
  type CatalogDataSource,
} from "@/components/catalog";
import { SaleHeroBanner } from "@/components/catalog/sections/SaleHeroBanner";
import { Button } from "@/components/ui/button";

const SALE_DATA_SOURCE: CatalogDataSource = {
  type: "products",
  onSale: true,
  limit: 24,
};

export default function SalePage() {
  return (
    <CatalogPage
      dataSource={SALE_DATA_SOURCE}
      pageHeaderSlug="indirim"
      defaultTitle="Sezon İndirimleri"
      renderHero={(headerData) => <SaleHeroBanner headerData={headerData} />}
      toolbarLayout="inline"
      sortOptions={SALE_SORT_OPTIONS}
      defaultSortBy="discount"
      resultsCountLabel={(total) => (
        <>
          <span className="font-semibold text-stone-900">{total}</span>{" "}
          indirimli ürün
        </>
      )}
      mapProductToCard={mapSaleProductToCard}
      gridClassName="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-3 lg:grid-cols-4"
      skeletonCount={8}
      emptyState={{
        icon: <Tag className="h-7 w-7 text-stone-400" />,
        title: "Şu anda indirimli ürün bulunmuyor",
        description:
          "Yeni sezon koleksiyonlarımıza göz atarak en yeni parçaları keşfedebilirsiniz.",
        action: (
          <Button
            asChild
            className="min-h-[44px] bg-stone-900 text-white hover:bg-amber-600"
          >
            <Link href="/koleksiyonlar/yeni-gelenler">
              Yeni Gelenleri Keşfet
            </Link>
          </Button>
        ),
      }}
    />
  );
}
