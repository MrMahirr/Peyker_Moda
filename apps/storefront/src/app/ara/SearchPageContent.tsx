"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, Search, X } from "lucide-react";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import ProductCard from "@/components/shared/ProductCard";
import {
  EmptyState,
  ErrorState,
  ProductGridSkeleton,
} from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useProductListing } from "@/hooks/useProductListing";
import { calculateDiscount, resolveProductImages } from "@/lib/utils";

export default function SearchPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlQuery = searchParams.get("q")?.trim() || "";

  const [draftState, setDraftState] = useState<{
    syncedUrlQuery: string;
    value: string;
  }>({
    syncedUrlQuery: urlQuery,
    value: urlQuery,
  });

  const query =
    draftState.syncedUrlQuery === urlQuery ? draftState.value : urlQuery;

  const setQuery = (value: string) => {
    setDraftState({ syncedUrlQuery: urlQuery, value });
  };

  const hasSearched = Boolean(urlQuery);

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
    search: urlQuery,
    limit: 24,
    initialSortBy: "newest",
    enabled: hasSearched,
  });

  const updateSearchUrl = (searchQuery: string) => {
    const trimmedQuery = searchQuery.trim();
    router.push(
      trimmedQuery ? `/ara?q=${encodeURIComponent(trimmedQuery)}` : "/ara",
    );
  };

  const handleSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    updateSearchUrl(query);
  };

  const clearSearch = () => {
    setQuery("");
    router.push("/ara");
  };

  const handlePopularSearch = (term: string) => {
    setQuery(term);
    updateSearchUrl(term);
  };

  return (
    <div className="min-h-screen bg-stone-50 font-sans text-stone-900">
      <Header />

      <main
        id="main-content"
        tabIndex={-1}
        className="container mx-auto px-4 py-24 outline-none md:py-32"
      >
        <div className="mx-auto mb-12 max-w-2xl">
          <h1 className="mb-8 text-center font-serif text-3xl font-bold md:text-4xl">
            Ürün Ara
          </h1>

          <form onSubmit={handleSearch} role="search" className="relative">
            <label htmlFor="search-page-input" className="sr-only">
              Ürün adı, kategori veya özellik ara
            </label>
            <Search
              className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-stone-400"
              aria-hidden="true"
            />
            <Input
              id="search-page-input"
              type="search"
              placeholder="Ürün adı, kategori veya özellik ara..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="h-14 rounded-full border-stone-200 bg-white pl-12 pr-14 text-lg shadow-sm focus-visible:ring-amber-500"
            />
            {query && (
              <button
                type="button"
                onClick={clearSearch}
                className="absolute right-1.5 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-700"
                aria-label="Aramayı temizle"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            )}
          </form>

          {!hasSearched && (
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <span className="text-sm text-stone-500">Popüler aramalar:</span>
              {["elbise", "kaban", "çanta", "aksesuar", "indirim"].map(
                (term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => handlePopularSearch(term)}
                    className="rounded-full border border-stone-200 bg-white px-3 py-1 text-sm transition-colors hover:border-amber-500 hover:text-amber-600"
                  >
                    {term}
                  </button>
                ),
              )}
            </div>
          )}
        </div>

        {loading && products.length === 0 && (
          <ProductGridSkeleton
            count={8}
            gridClassName="grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-6 lg:grid-cols-4"
          />
        )}

        {hasSearched && !loading && error && products.length === 0 && (
          <ErrorState
            message={error}
            onRetry={retry}
            className="mx-auto max-w-md"
          />
        )}

        {hasSearched && !loading && (!error || products.length > 0) && (
          <>
            <div className="mb-8 flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
              <p className="text-stone-600">
                <span className="font-semibold text-stone-900">
                  &quot;{urlQuery}&quot;
                </span>{" "}
                için{" "}
                <span className="font-semibold text-stone-900">{total}</span>{" "}
                sonuç bulundu
              </p>

              <div className="flex items-center gap-4">
                <select
                  value={sortBy}
                  onChange={(event) => setSortBy(event.target.value)}
                  aria-label="Sonuçları sırala"
                  className="rounded-lg border border-stone-200 bg-white px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  <option value="newest">En Yeni</option>
                  <option value="bestseller">Çok Satanlar</option>
                  <option value="price_asc">Fiyat: Düşükten Yükseğe</option>
                  <option value="price_desc">Fiyat: Yüksekten Düşüğe</option>
                </select>
              </div>
            </div>

            {products.length > 0 ? (
              <>
                <div className="grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-6 lg:grid-cols-4">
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
                        tag:
                          product.compareAtPrice &&
                          product.compareAtPrice > product.price
                            ? `%${calculateDiscount(product.price, product.compareAtPrice)} İndirim`
                            : "",
                        slug: product.slug,
                        stock: product.stock,
                        variants: product.variants,
                      }}
                    />
                  ))}
                </div>

                {hasMore && (
                  <div className="mt-12 text-center">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={loadMore}
                      disabled={loadingMore}
                      className="border-stone-300 px-8 hover:border-amber-500 hover:text-amber-600"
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
            ) : (
              <EmptyState
                variant="card"
                icon={<Search className="h-8 w-8 text-stone-300" />}
                title="Sonuç bulunamadı"
                description={`"${urlQuery}" araması için sonuç bulunamadı. Farklı anahtar kelimelerle tekrar deneyin.`}
                action={
                  <Button
                    type="button"
                    variant="outline"
                    onClick={clearSearch}
                    className="min-h-[44px] border-stone-300 text-stone-800 hover:bg-stone-100"
                  >
                    Aramayı Temizle
                  </Button>
                }
              />
            )}
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}
