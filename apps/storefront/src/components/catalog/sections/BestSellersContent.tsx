"use client";

import { AppImage } from "@/components/ui/app-image";
import Link from "next/link";
import { TrendingUp, Trophy } from "lucide-react";

import { ProductSectionEmpty } from "@/components/home/products/ProductSectionEmpty";
import ProductCard from "@/components/shared/ProductCard";
import { ErrorState, ProductGridSkeleton } from "@/components/shared/states";
import { formatPrice } from "@/lib/utils";

import { mapBestSellerProductToCard } from "../mappers";
import type { CatalogContentRenderContext } from "../types";

export function BestSellersContent({
  products,
  loading,
  error,
  retry,
}: CatalogContentRenderContext) {
  if (loading && products.length === 0) {
    return (
      <ProductGridSkeleton
        count={8}
        gridClassName="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4"
      />
    );
  }

  if (error && products.length === 0) {
    return <ErrorState message={error} onRetry={retry} />;
  }

  if (products.length === 0) {
    return <ProductSectionEmpty />;
  }

  const mappedProducts = products.map((product, index) =>
    mapBestSellerProductToCard(product, index),
  );
  const topThree = mappedProducts.slice(0, 3);
  const otherProducts =
    topThree.length >= 3 ? mappedProducts.slice(3) : mappedProducts;

  return (
    <>
      {topThree.length >= 3 && (
        <div className="mb-24">
          <div className="mb-12 text-center">
            <h2 className="mb-2 font-serif text-3xl font-bold">
              Haftanın Top 3 Listesi
            </h2>
            <div className="mx-auto h-1 w-20 rounded-full bg-amber-500" />
          </div>

          <div className="grid grid-cols-1 items-end gap-8 lg:grid-cols-3">
            {/* 2. Sıra (Solda) */}
            <div className="group relative order-2 lg:order-1">
              <Link
                href={`/urun/${topThree[1].slug || `product-${topThree[1].id}`}`}
                className="block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2"
              >
                <div className="relative aspect-[3/4] overflow-hidden rounded-lg border-2 border-stone-200 transition-colors group-hover:border-stone-900">
                  <div className="absolute left-4 top-4 z-20 flex items-center gap-1 rounded-sm bg-white/90 px-3 py-1 font-bold text-stone-900 shadow-sm backdrop-blur">
                    <span className="font-serif text-2xl">2</span>
                    <span className="text-xs uppercase tracking-wider text-stone-500">
                      Numara
                    </span>
                  </div>
                  <AppImage
                    src={topThree[1].image}
                    alt={topThree[1].name}
                    fill
                    sizes="(min-width: 1024px) 33vw, 100vw"
                    className="object-cover"
                  />
                  <div className="absolute inset-0 bg-black/10 transition-colors group-hover:bg-transparent" />
                </div>
                <div className="mt-4 text-center">
                  <h3 className="text-lg font-bold transition-colors group-hover:text-amber-600">
                    {topThree[1].name}
                  </h3>
                  <p className="text-stone-600">
                    {formatPrice(topThree[1].price)}
                  </p>
                </div>
              </Link>
            </div>

            {/* 1. Sıra (Ortada, Daha Büyük) */}
            <div className="group relative order-1 -mt-12 lg:order-2 lg:-mt-0">
              <Link
                href={`/urun/${topThree[0].slug || `product-${topThree[0].id}`}`}
                className="block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2"
              >
                <div
                  aria-hidden="true"
                  className="absolute -top-6 left-1/2 z-30 -translate-x-1/2"
                >
                  <div className="rounded-full bg-amber-500 p-3 text-white shadow-lg shadow-amber-500/30">
                    <Trophy className="h-8 w-8" />
                  </div>
                </div>
                <div className="relative z-10 aspect-[3/4] scale-105 overflow-hidden rounded-lg border-4 border-amber-500 shadow-2xl">
                  <div className="absolute left-6 top-6 z-20 flex items-center gap-1 rounded-sm bg-amber-500 px-4 py-1 font-bold text-white shadow-sm">
                    <span className="font-serif text-3xl">1</span>
                    <span className="text-xs uppercase tracking-wider text-amber-100">
                      Numara
                    </span>
                  </div>
                  <AppImage
                    src={topThree[0].image}
                    alt={topThree[0].name}
                    fill
                    sizes="(min-width: 1024px) 33vw, 100vw"
                    className="object-cover"
                  />
                </div>
                <div className="mt-6 text-center">
                  <h3 className="font-serif text-2xl font-bold transition-colors group-hover:text-amber-600">
                    {topThree[0].name}
                  </h3>
                  <p className="text-xl font-semibold text-amber-600">
                    {formatPrice(topThree[0].price)}
                  </p>
                  <span className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-md bg-stone-900 px-5 py-2 text-sm font-medium text-white transition-colors group-hover:bg-amber-600">
                    Hemen İncele
                  </span>
                </div>
              </Link>
            </div>

            {/* 3. Sıra (Sağda) */}
            <div className="group relative order-3 lg:order-3">
              <Link
                href={`/urun/${topThree[2].slug || `product-${topThree[2].id}`}`}
                className="block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2"
              >
                <div className="relative aspect-[3/4] overflow-hidden rounded-lg border-2 border-stone-200 transition-colors group-hover:border-stone-900">
                  <div className="absolute left-4 top-4 z-20 flex items-center gap-1 rounded-sm bg-white/90 px-3 py-1 font-bold text-stone-900 shadow-sm backdrop-blur">
                    <span className="font-serif text-2xl">3</span>
                    <span className="text-xs uppercase tracking-wider text-stone-500">
                      Numara
                    </span>
                  </div>
                  <AppImage
                    src={topThree[2].image}
                    alt={topThree[2].name}
                    fill
                    sizes="(min-width: 1024px) 33vw, 100vw"
                    className="object-cover"
                  />
                  <div className="absolute inset-0 bg-black/10 transition-colors group-hover:bg-transparent" />
                </div>
                <div className="mt-4 text-center">
                  <h3 className="text-lg font-bold transition-colors group-hover:text-amber-600">
                    {topThree[2].name}
                  </h3>
                  <p className="text-stone-600">
                    {formatPrice(topThree[2].price)}
                  </p>
                </div>
              </Link>
            </div>
          </div>
        </div>
      )}

      {otherProducts.length > 0 && (
        <div className="rounded-2xl border border-stone-100 bg-white p-8 shadow-sm md:p-12">
          <div className="mb-8 flex items-center gap-3">
            <div className="rounded-full bg-stone-100 p-2">
              <TrendingUp className="h-5 w-5 text-stone-900" aria-hidden="true" />
            </div>
            <h2 className="font-serif text-2xl font-bold">
              Diğer Popüler Ürünler
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4">
            {otherProducts.map((product, idx) => (
              <div key={product.id} className="relative">
                <div className="absolute -left-4 -top-4 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-stone-900 font-serif font-bold text-white shadow-md">
                  {topThree.length >= 3 ? idx + 4 : idx + 1}
                </div>
                <ProductCard product={product} />
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
