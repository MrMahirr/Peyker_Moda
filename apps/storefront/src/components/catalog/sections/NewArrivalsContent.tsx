"use client";

import { AppImage } from "@/components/ui/app-image";
import Link from "next/link";

import { ProductSectionEmpty } from "@/components/home/products/ProductSectionEmpty";
import ProductCard from "@/components/shared/ProductCard";
import { ErrorState, ProductGridSkeleton } from "@/components/shared/states";
import { resolveProductImages } from "@/lib/utils";

import { mapNewArrivalProductToCard } from "../mappers";
import type { CatalogContentRenderContext } from "../types";

export function NewArrivalsContent({
  products,
  loading,
  error,
  retry,
}: CatalogContentRenderContext) {
  if (loading && products.length === 0) {
    return (
      <div id="yeni-gelenler-urunler">
        <ProductGridSkeleton
          count={8}
          gridClassName="grid grid-cols-2 gap-x-6 gap-y-12 lg:grid-cols-4"
        />
      </div>
    );
  }

  if (error && products.length === 0) {
    return (
      <div id="yeni-gelenler-urunler">
        <ErrorState message={error} onRetry={retry} />
      </div>
    );
  }

  if (products.length === 0) {
    return (
      <div id="yeni-gelenler-urunler">
        <ProductSectionEmpty />
      </div>
    );
  }

  const spotlightProducts = products.slice(0, 2);
  const gridProducts = products.slice(2);

  return (
    <div id="yeni-gelenler-urunler">
      {/* Spotlight (İlk 2 ürün büyük) */}
      <div className="mb-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        {spotlightProducts.map((product) => {
          const image =
            resolveProductImages(product.images)[0] || "/placeholder.svg";
          return (
            <Link
              key={product.id}
              href={`/urun/${product.slug || `product-${product.id}`}`}
              className="group relative block h-[600px] overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2"
            >
              <AppImage
                src={image}
                alt={product.name}
                fill
                sizes="(min-width: 768px) 50vw, 100vw"
                className="object-cover transition-transform duration-1000 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-black/20 transition-colors duration-500 group-hover:bg-black/40" />

              <div className="absolute bottom-8 left-8 translate-y-4 transform text-white transition-transform duration-500 group-hover:translate-y-0">
                <span className="mb-3 inline-block bg-white px-3 py-1 text-xs font-bold uppercase tracking-widest text-black">
                  Editörün Seçimi
                </span>
                <h2 className="mb-2 font-serif text-4xl font-bold">
                  {product.name}
                </h2>
                <p className="mb-4 text-lg opacity-90">
                  {product.category?.name || ""}
                </p>
                <span className="inline-block border-b border-white pb-1 text-lg text-white group-hover:text-amber-400">
                  İncele
                </span>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Standart Grid (Diğer Ürünler) */}
      {gridProducts.length > 0 && (
        <>
          <div className="my-16 flex items-center gap-4">
            <h2 className="whitespace-nowrap font-serif text-3xl font-bold text-stone-900">
              Haftanın Trendleri
            </h2>
            <div className="h-[1px] w-full bg-stone-200" />
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-12 lg:grid-cols-4">
            {gridProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={mapNewArrivalProductToCard(product)}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
