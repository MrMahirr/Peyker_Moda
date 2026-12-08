"use client";

import { CatalogPage, type CatalogDataSource } from "@/components/catalog";
import { NewArrivalsContent } from "@/components/catalog/sections/NewArrivalsContent";
import { NewArrivalsHero } from "@/components/catalog/sections/NewArrivalsHero";

const NEW_ARRIVALS_DATA_SOURCE: CatalogDataSource = {
  type: "newArrivals",
  limit: 8,
};

export default function NewArrivalsPage() {
  return (
    <CatalogPage
      dataSource={NEW_ARRIVALS_DATA_SOURCE}
      defaultTitle="Yeni Gelenler"
      enableToolbar={false}
      mainContainerClassName="container mx-auto px-4 py-20 md:px-8"
      skeletonCount={8}
      gridClassName="grid grid-cols-2 gap-x-6 gap-y-12 lg:grid-cols-4"
      renderHero={() => <NewArrivalsHero />}
      renderContent={(ctx) => <NewArrivalsContent {...ctx} />}
    />
  );
}
