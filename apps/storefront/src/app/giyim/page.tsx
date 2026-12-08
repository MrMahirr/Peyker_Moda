"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Filter, Loader2, RefreshCw } from "lucide-react";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import ProductCard from "@/components/shared/ProductCard";
import FilterSidebar from "@/components/shop/FilterSidebar";
import { useProductListing } from "@/hooks/useProductListing";
import { storeApi } from "@/lib/api";
import { resolveProductImages } from "@/lib/utils";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

function ClothingPageContent() {
  const searchParams = useSearchParams();
  const categoryQuery = searchParams.get("kategori")?.trim() || "";
  const categorySlug = categoryQuery || "giyim";

  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [headerData, setHeaderData] = useState<{
    title: string;
    subtitle?: string;
    imageUrl?: string;
  } | null>(null);
  const [categoryTitle, setCategoryTitle] = useState<string | null>(null);

  const {
    products,
    total,
    priceRange,
    sortBy,
    loading,
    loadingMore,
    error,
    hasMore,
    setSortBy,
    handleFilterChange,
    loadMore,
    retry,
  } = useProductListing({
    categorySlug,
    limit: 12,
    initialSortBy: "newest",
  });

  useEffect(() => {
    let active = true;

    const loadHeader = async () => {
      try {
        const data = await storeApi.getPageHeader("giyim");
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

  useEffect(() => {
    if (!categoryQuery) {
      return;
    }

    let active = true;
    const loadCategory = async () => {
      try {
        const category = await storeApi.getCategoryBySlug(categoryQuery);
        if (active) {
          setCategoryTitle(category?.name || null);
        }
      } catch {
        if (active) {
          setCategoryTitle(null);
        }
      }
    };

    void loadCategory();
    return () => {
      active = false;
    };
  }, [categoryQuery]);

  const resolvedTitle = categoryQuery
    ? categoryTitle || headerData?.title || "Giyim Koleksiyonu"
    : headerData?.title || "Giyim Koleksiyonu";

  return (
    <div className="min-h-screen bg-stone-50 font-sans text-stone-900 selection:bg-amber-200">
      <Header />

      {/* --- HEADER BANNER --- */}
      <div className="relative flex h-[35vh] items-center justify-center overflow-hidden bg-stone-900">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-40 transition-all duration-700"
          style={{
            backgroundImage: `url('${headerData?.imageUrl || "/peyker-moda-kapak1.png"}')`,
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-stone-900 to-transparent" />

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative z-10 px-4 text-center text-white"
        >
          <h1 className="mb-4 font-serif text-4xl font-bold md:text-6xl">
            {resolvedTitle}
          </h1>
          <p className="mx-auto max-w-xl text-lg font-light text-stone-300 md:text-xl">
            {headerData?.subtitle ||
              "Sezonun en trend parçalarını ve zamansız tasarımlarını keşfedin."}
          </p>
        </motion.div>
      </div>

      <main className="container mx-auto px-4 py-12 md:px-8">
        {/* --- TOOLBAR --- */}
        <div className="sticky top-[80px] z-30 mb-8 flex flex-col items-center justify-between gap-4 rounded-lg bg-stone-50/95 p-4 backdrop-blur-sm md:static md:flex-row md:bg-transparent md:p-0">
          <div className="flex items-center gap-2 text-sm text-stone-500">
            <span className="font-semibold text-stone-900">{total}</span> ürün
            listeleniyor
          </div>

          <div className="flex w-full items-center gap-3 md:w-auto">
            {/* Mobile Filter Trigger */}
            <Sheet open={mobileFilterOpen} onOpenChange={setMobileFilterOpen}>
              <SheetTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1 border-stone-300 text-stone-700 md:hidden"
                >
                  <Filter className="mr-2 h-4 w-4" /> Filtrele
                </Button>
              </SheetTrigger>
              <SheetContent
                side="left"
                className="w-[300px] overflow-y-auto sm:w-[400px]"
              >
                <SheetHeader className="mb-6">
                  <SheetTitle className="font-serif text-2xl">
                    Filtreler
                  </SheetTitle>
                </SheetHeader>
                <FilterSidebar
                  key={`mobile-${categorySlug}`}
                  onFilterChange={handleFilterChange}
                  categorySlug={categorySlug}
                  priceRange={priceRange}
                />
                <div className="mt-8 border-t border-stone-100 pt-4">
                  <Button
                    type="button"
                    onClick={() => setMobileFilterOpen(false)}
                    className="w-full bg-stone-900 text-white hover:bg-amber-600"
                  >
                    Sonuçları Göster
                  </Button>
                </div>
              </SheetContent>
            </Sheet>

            {/* Sort Dropdown */}
            <Select value={sortBy} onValueChange={setSortBy}>
              <SelectTrigger className="w-full border-stone-300 bg-white md:w-[180px]">
                <SelectValue placeholder="Sıralama" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="newest">En Yeniler</SelectItem>
                <SelectItem value="bestseller">Çok Satanlar</SelectItem>
                <SelectItem value="price_asc">Fiyat: Artan</SelectItem>
                <SelectItem value="price_desc">Fiyat: Azalan</SelectItem>
                <SelectItem value="popular">Popüler</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex gap-10">
          {/* --- SIDEBAR (Desktop) --- */}
          <aside className="hidden w-64 flex-shrink-0 md:block">
            <div className="sticky top-32">
              <FilterSidebar
                key={`desktop-${categorySlug}`}
                onFilterChange={handleFilterChange}
                categorySlug={categorySlug}
                priceRange={priceRange}
              />
            </div>
          </aside>

          {/* --- PRODUCT GRID --- */}
          <div className="flex-1">
            {loading && products.length === 0 ? (
              <div className="flex h-64 items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-amber-600" />
              </div>
            ) : error && products.length === 0 ? (
              <div
                role="alert"
                className="space-y-4 rounded-xl border border-rose-200 bg-rose-50 p-8 text-center"
              >
                <p className="text-sm font-medium text-rose-700">{error}</p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={retry}
                  className="gap-2 border-rose-200 bg-white text-rose-700 hover:bg-rose-100"
                >
                  <RefreshCw className="h-4 w-4" />
                  Tekrar Dene
                </Button>
              </div>
            ) : products.length === 0 ? (
              <div className="py-16 text-center">
                <p className="text-stone-500">Ürün bulunamadı.</p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-3">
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
                          tag: product.tags?.[0] || "",
                          slug: product.slug,
                          stock: product.stock,
                          variants: product.variants,
                        }}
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
                      onClick={retry}
                      className="gap-1.5 border-rose-200 bg-white text-rose-700 hover:bg-rose-100"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Tekrar Dene
                    </Button>
                  </div>
                )}

                {/* Load More Button */}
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
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}

export default function ClothingPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-stone-50">
          <Loader2 className="h-8 w-8 animate-spin text-amber-600" />
        </div>
      }
    >
      <ClothingPageContent />
    </Suspense>
  );
}
