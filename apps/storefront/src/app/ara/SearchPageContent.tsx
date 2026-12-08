"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";

import {
  CatalogGrid,
  CatalogToolbar,
  mapSaleProductToCard,
  SEARCH_SORT_OPTIONS,
  useCatalog,
  useCatalogFilters,
  type CatalogDataSource,
} from "@/components/catalog";
import Footer from "@/components/layout/Footer";
import Header from "@/components/layout/Header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const POPULAR_SEARCHES = ["elbise", "kaban", "çanta", "aksesuar", "indirim"];
const ALLOWED_SEARCH_SORTS = SEARCH_SORT_OPTIONS.map((option) => option.value);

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

  const { sortBy, setSortBy } = useCatalogFilters({
    defaultSortBy: "newest",
    allowedSorts: ALLOWED_SEARCH_SORTS,
  });

  const dataSource: CatalogDataSource = {
    type: "products",
    search: urlQuery,
    limit: 24,
    enabled: hasSearched,
  };

  const {
    products,
    total,
    loading,
    loadingMore,
    error,
    hasMore,
    loadMore,
    retry,
  } = useCatalog({
    dataSource,
    sortBy,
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

  const showResultsToolbar =
    hasSearched &&
    (!loading || products.length > 0) &&
    (!error || products.length > 0);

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
                className="absolute right-1.5 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                aria-label="Aramayı temizle"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            )}
          </form>

          {!hasSearched && (
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
              <span className="text-sm text-stone-500">Popüler aramalar:</span>
              {POPULAR_SEARCHES.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => handlePopularSearch(term)}
                  className="inline-flex min-h-[44px] items-center rounded-full border border-stone-200 bg-white px-4 text-sm transition-colors hover:border-amber-500 hover:text-amber-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2"
                >
                  {term}
                </button>
              ))}
            </div>
          )}
        </div>

        {showResultsToolbar && (
          <CatalogToolbar
            total={total}
            loading={loading}
            layout="stacked-start"
            sortBy={sortBy}
            sortOptions={SEARCH_SORT_OPTIONS}
            onSortChange={setSortBy}
            resultsCountLabel={(count) => (
              <>
                <span className="font-semibold text-stone-900">
                  &quot;{urlQuery}&quot;
                </span>{" "}
                için{" "}
                <span className="font-semibold text-stone-900">{count}</span>{" "}
                sonuç bulundu
              </>
            )}
          />
        )}

        {hasSearched && (
          <CatalogGrid
            products={products}
            loading={loading}
            loadingMore={loadingMore}
            error={error}
            hasMore={hasMore}
            onLoadMore={loadMore}
            onRetry={retry}
            gridClassName="grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-6 lg:grid-cols-4"
            skeletonCount={8}
            mapProductToCard={mapSaleProductToCard}
            errorClassName="mx-auto max-w-md"
            loadMoreClassName="mt-12 text-center"
            emptyState={{
              icon: <Search className="h-8 w-8 text-stone-300" />,
              title: "Sonuç bulunamadı",
              description: `"${urlQuery}" araması için sonuç bulunamadı. Farklı anahtar kelimelerle tekrar deneyin.`,
              action: (
                <Button
                  type="button"
                  variant="outline"
                  onClick={clearSearch}
                  className="min-h-[44px] border-stone-300 text-stone-800 hover:bg-stone-100"
                >
                  Aramayı Temizle
                </Button>
              ),
            }}
          />
        )}
      </main>

      <Footer />
    </div>
  );
}
