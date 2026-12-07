"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, RefreshCw, Search, X } from "lucide-react";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import ProductCard from "@/components/shared/ProductCard";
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

      <main className="container mx-auto px-4 py-24 md:py-32">
        <div className="mx-auto mb-12 max-w-2xl">
          <h1 className="mb-8 text-center font-serif text-3xl font-bold md:text-4xl">
            Ürün Ara
          </h1>

          <form onSubmit={handleSearch} className="relative">
            <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-stone-400" />
            <Input
              type="text"
              placeholder="Ürün adı, kategori veya özellik ara..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="h-14 rounded-full border-stone-200 bg-white pl-12 pr-12 text-lg shadow-sm focus-visible:ring-amber-500"
            />
            {query && (
              <button
                type="button"
                onClick={clearSearch}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600"
                aria-label="Aramayı temizle"
              >
                <X className="h-5 w-5" />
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
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-amber-600" />
          </div>
        )}

        {hasSearched && !loading && error && products.length === 0 && (
          <div
            role="alert"
            className="mx-auto max-w-md space-y-4 rounded-xl border border-rose-200 bg-rose-50 p-6 text-center"
          >
            <p className="text-sm font-medium text-rose-700">{error}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={retry}
              className="gap-2 border-rose-200 bg-white text-rose-700 hover:bg-rose-100"
            >
              <RefreshCw className="h-4 w-4" />
              Tekrar Dene
            </Button>
          </div>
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
              <div className="py-20 text-center">
                <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-stone-100">
                  <Search className="h-10 w-10 text-stone-300" />
                </div>
                <h3 className="mb-2 font-serif text-xl font-bold text-stone-900">
                  Sonuç bulunamadı
                </h3>
                <p className="mx-auto max-w-md text-stone-500">
                  &quot;{urlQuery}&quot; araması için sonuç bulunamadı. Farklı
                  anahtar kelimelerle tekrar deneyin.
                </p>
              </div>
            )}
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}
