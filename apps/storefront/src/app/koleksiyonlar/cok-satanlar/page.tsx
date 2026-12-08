"use client";

import { CatalogPage, type CatalogDataSource } from "@/components/catalog";
import { BestSellersContent } from "@/components/catalog/sections/BestSellersContent";
import { BestSellersHero } from "@/components/catalog/sections/BestSellersHero";

const BEST_SELLERS_DATA_SOURCE: CatalogDataSource = {
  type: "topProducts",
  limit: 10,
};

export default function BestSellersPage() {
  return (
    <CatalogPage
      dataSource={BEST_SELLERS_DATA_SOURCE}
      pageHeaderSlug="cok-satanlar"
      defaultTitle="Sezonun İkonları"
      enableToolbar={false}
      mainContainerClassName="container mx-auto px-4 py-16 md:px-8"
      skeletonCount={8}
      gridClassName="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4"
      renderHero={(headerData) => <BestSellersHero headerData={headerData} />}
      renderContent={(ctx) => <BestSellersContent {...ctx} />}
    />
  );
}
