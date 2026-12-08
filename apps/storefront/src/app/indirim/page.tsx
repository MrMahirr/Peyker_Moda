"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { Percent, Loader2, Tag } from "lucide-react";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import ProductCard from "@/components/shared/ProductCard";
import {
  EmptyState,
  ErrorState,
  ProductGridSkeleton,
} from "@/components/shared/states";
import { useProductListing } from "@/hooks/useProductListing";
import { storeApi } from "@/lib/api";
import { resolveProductImages, calculateDiscount } from "@/lib/utils";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export default function SalePage() {
  const [headerData, setHeaderData] = useState<{
    title: string;
    subtitle?: string;
    imageUrl?: string;
  } | null>(null);

  const {
    products,
    total,
    sortBy,
    loading,
    loadingMore,
    error,
    hasMore,
    setSortBy,
    loadMore,
    retry,
  } = useProductListing({
    onSale: true,
    limit: 24,
    initialSortBy: "discount",
  });

  useEffect(() => {
    let active = true;

    const loadHeader = async () => {
      try {
        const data = await storeApi.getPageHeader("indirim");
        if (active && data && data.isActive) {
          setHeaderData(data);
        }
      } catch (err) {
        console.error("Failed to fetch header:", err);
      }
    };

    void loadHeader();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-stone-50 font-sans text-stone-900 selection:bg-amber-200">
      <Header />

      {/* --- SALE BANNER --- */}
      <div
        className="relative flex h-[40vh] items-center justify-center overflow-hidden bg-gradient-to-br from-rose-600 to-amber-500 transition-all duration-700"
        style={
          headerData?.imageUrl
            ? {
                backgroundImage: `url('${headerData.imageUrl}')`,
                backgroundSize: "cover",
                backgroundPosition: "center",
              }
            : {}
        }
      >
        <div className="absolute inset-0 bg-stone-900/30" />
        <div className="absolute inset-0 opacity-20">
          <div className="absolute left-10 top-10 text-9xl font-bold text-white/30">
            %
          </div>
          <div className="absolute bottom-10 right-10 text-9xl font-bold text-white/30">
            %
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="relative z-10 px-4 text-center text-white"
        >
          <div className="mb-4 flex items-center justify-center gap-3">
            <Tag className="h-8 w-8" />
            <Percent className="h-8 w-8" />
          </div>
          <h1 className="mb-4 font-serif text-4xl font-bold md:text-6xl">
            {headerData?.title || "Sezon İndirimleri"}
          </h1>
          <p className="mx-auto max-w-xl text-lg font-light text-white/90 md:text-xl">
            {headerData?.subtitle ||
              "%50'ye varan indirimlerle favori parçalarınızı yakalayın!"}
          </p>
        </motion.div>
      </div>

      <main
        id="main-content"
        tabIndex={-1}
        className="container mx-auto px-4 py-12 outline-none md:px-8"
      >
        {/* --- TOOLBAR --- */}
        <div className="mb-8 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm text-stone-500">
            <span className="font-semibold text-stone-900">{total}</span>{" "}
            indirimli ürün
          </div>

          <Select value={sortBy} onValueChange={setSortBy}>
            <SelectTrigger className="w-[180px] border-stone-300 bg-white">
              <SelectValue placeholder="Sıralama" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="discount">En Yüksek İndirim</SelectItem>
              <SelectItem value="bestseller">Çok Satanlar</SelectItem>
              <SelectItem value="price_asc">Fiyat: Artan</SelectItem>
              <SelectItem value="price_desc">Fiyat: Azalan</SelectItem>
              <SelectItem value="newest">En Yeniler</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* --- PRODUCT GRID --- */}
        {loading && products.length === 0 ? (
          <ProductGridSkeleton
            count={8}
            gridClassName="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-3 lg:grid-cols-4"
          />
        ) : error && products.length === 0 ? (
          <ErrorState message={error} onRetry={retry} />
        ) : products.length === 0 ? (
          <EmptyState
            variant="card"
            icon={<Tag className="h-7 w-7 text-stone-400" />}
            title="Şu anda indirimli ürün bulunmuyor"
            description="Yeni sezon koleksiyonlarımıza göz atarak en yeni parçaları keşfedebilirsiniz."
            action={
              <Button
                asChild
                className="min-h-[44px] bg-stone-900 text-white hover:bg-amber-600"
              >
                <Link href="/koleksiyonlar/yeni-gelenler">
                  Yeni Gelenleri Keşfet
                </Link>
              </Button>
            }
          />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-3 lg:grid-cols-4">
              <AnimatePresence>
                {products.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={{
                      id: product.id,
                      name: product.name,
                      price: product.price,
                      oldPrice: product.compareAtPrice || null,
                      image:
                        resolveProductImages(product.images)[0] ||
                        "/placeholder.svg",
                      tag: product.compareAtPrice
                        ? `%${calculateDiscount(product.price, product.compareAtPrice)} İndirim`
                        : "",
                      slug: product.slug,
                      stock: product.stock,
                      variants: product.variants,
                    }}
                  />
                ))}
              </AnimatePresence>
            </div>

            {hasMore && (
              <div className="mt-16 text-center">
                <Button
                  type="button"
                  variant="outline"
                  className="border-stone-300 px-8 hover:border-amber-500 hover:text-amber-600"
                  onClick={loadMore}
                  disabled={loadingMore}
                >
                  {loadingMore ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    "Daha Fazla Göster"
                  )}
                </Button>
              </div>
            )}
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}
