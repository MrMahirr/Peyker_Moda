"use client";

import { Suspense } from "react";
import type * as React from "react";
import { useSearchParams } from "next/navigation";

import Footer from "@/components/layout/Footer";
import Header from "@/components/layout/Header";
import { ProductGridSkeleton } from "@/components/shared/states";

import { CatalogHeader } from "./CatalogHeader";
import { CatalogResults, StaticCatalogResults } from "./CatalogResults";
import { PARAM_CATEGORY } from "./filterParams";
import { useCatalogHeader } from "./hooks/useCatalogHeader";
import type { CatalogPageHeaderData, CatalogPageProps } from "./types";

function resolveCatalogGridDefaults(
  enableFilters: boolean,
  gridClassName?: string,
  skeletonCount?: number,
) {
  return {
    gridClassName:
      gridClassName ??
      (enableFilters
        ? "grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-3"
        : "grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-3 lg:grid-cols-4"),
    skeletonCount: skeletonCount ?? (enableFilters ? 6 : 8),
  };
}

function CatalogResultsFallback({
  enableFilters,
  showToolbar,
  gridClassName,
  skeletonCount,
}: {
  enableFilters: boolean;
  showToolbar: boolean;
  gridClassName: string;
  skeletonCount: number;
}) {
  const toolbarPlaceholder = showToolbar ? (
    <div
      aria-hidden="true"
      className="mb-8 flex items-center justify-between gap-4"
    >
      <div className="h-5 w-32 rounded bg-stone-200/70 motion-safe:animate-pulse" />
      <div className="h-11 w-[180px] rounded-md bg-stone-200/70 motion-safe:animate-pulse" />
    </div>
  ) : null;

  if (!enableFilters) {
    return (
      <>
        {toolbarPlaceholder}
        <ProductGridSkeleton
          count={skeletonCount}
          gridClassName={gridClassName}
        />
      </>
    );
  }

  return (
    <>
      {toolbarPlaceholder}
      <div className="flex gap-10">
        <aside
          aria-hidden="true"
          className="hidden w-64 shrink-0 space-y-6 md:block"
        >
          <div className="space-y-3 rounded-xl border border-stone-200/60 bg-white p-5">
            <div className="h-5 w-28 rounded bg-stone-200/80 motion-safe:animate-pulse" />
            <div className="h-4 w-full rounded bg-stone-200/60 motion-safe:animate-pulse" />
            <div className="h-4 w-5/6 rounded bg-stone-200/60 motion-safe:animate-pulse" />
            <div className="h-4 w-2/3 rounded bg-stone-200/60 motion-safe:animate-pulse" />
          </div>
          <div className="space-y-3 rounded-xl border border-stone-200/60 bg-white p-5">
            <div className="h-5 w-24 rounded bg-stone-200/80 motion-safe:animate-pulse" />
            <div className="h-4 w-full rounded bg-stone-200/60 motion-safe:animate-pulse" />
            <div className="h-4 w-3/4 rounded bg-stone-200/60 motion-safe:animate-pulse" />
          </div>
        </aside>
        <div className="min-w-0 flex-1">
          <ProductGridSkeleton
            count={skeletonCount}
            gridClassName={gridClassName}
          />
        </div>
      </div>
    </>
  );
}

interface CategoryQueryHeroProps {
  headerData: CatalogPageHeaderData | null;
  defaultTitle: string;
  defaultSubtitle?: string;
  defaultHeaderImage: string;
  headerIcon?: React.ReactNode;
}

function CategoryQueryHero({
  headerData,
  defaultTitle,
  defaultSubtitle,
  defaultHeaderImage,
  headerIcon,
}: CategoryQueryHeroProps) {
  const searchParams = useSearchParams();
  const categoryQuery = searchParams.get(PARAM_CATEGORY)?.trim() || "";
  const { categoryTitle } = useCatalogHeader({
    categoryQuery: categoryQuery || undefined,
  });

  const resolvedTitle = categoryQuery
    ? categoryTitle || headerData?.title || defaultTitle
    : headerData?.title || defaultTitle;

  return (
    <CatalogHeader
      title={resolvedTitle}
      subtitle={headerData?.subtitle || defaultSubtitle}
      imageUrl={headerData?.imageUrl || defaultHeaderImage}
      icon={headerIcon}
    />
  );
}

export function CatalogPage({
  dataSource,
  pageHeaderSlug,
  allowCategoryQueryParam = false,
  defaultTitle,
  defaultSubtitle,
  defaultHeaderImage = "/peyker-moda-kapak1.png",
  headerIcon,
  renderHero,
  enableFilters = false,
  enableToolbar,
  toolbarLayout,
  stickyToolbarOnMobile = false,
  sortOptions,
  defaultSortBy = "newest",
  resultsCountLabel,
  gridClassName,
  skeletonCount,
  mapProductToCard,
  renderContent,
  emptyState,
  mainContainerClassName = "container mx-auto px-4 py-12 md:px-8",
  pageClassName = "min-h-screen bg-stone-50 font-sans text-stone-900 selection:bg-amber-200",
}: CatalogPageProps) {
  const { headerData } = useCatalogHeader({ pageHeaderSlug });

  const showToolbar = enableToolbar ?? dataSource.type === "products";
  const {
    gridClassName: resolvedGridClassName,
    skeletonCount: resolvedSkeletonCount,
  } = resolveCatalogGridDefaults(enableFilters, gridClassName, skeletonCount);

  const staticHero = renderHero ? (
    renderHero(headerData)
  ) : (
    <CatalogHeader
      title={headerData?.title || defaultTitle}
      subtitle={headerData?.subtitle || defaultSubtitle}
      imageUrl={headerData?.imageUrl || defaultHeaderImage}
      icon={headerIcon}
    />
  );

  return (
    <div className={pageClassName}>
      <Header />

      <main id="main-content" tabIndex={-1} className="outline-none">
        {allowCategoryQueryParam && !renderHero ? (
          <Suspense fallback={staticHero}>
            <CategoryQueryHero
              headerData={headerData}
              defaultTitle={defaultTitle}
              defaultSubtitle={defaultSubtitle}
              defaultHeaderImage={defaultHeaderImage}
              headerIcon={headerIcon}
            />
          </Suspense>
        ) : (
          staticHero
        )}

        <div className={mainContainerClassName}>
          {dataSource.type === "products" ? (
            <Suspense
              fallback={
                <CatalogResultsFallback
                  enableFilters={enableFilters}
                  showToolbar={showToolbar}
                  gridClassName={resolvedGridClassName}
                  skeletonCount={resolvedSkeletonCount}
                />
              }
            >
              <CatalogResults
                dataSource={dataSource}
                allowCategoryQueryParam={allowCategoryQueryParam}
                enableFilters={enableFilters}
                showToolbar={showToolbar}
                toolbarLayout={toolbarLayout}
                stickyToolbarOnMobile={stickyToolbarOnMobile}
                sortOptions={sortOptions}
                defaultSortBy={defaultSortBy}
                resultsCountLabel={resultsCountLabel}
                gridClassName={resolvedGridClassName}
                skeletonCount={resolvedSkeletonCount}
                mapProductToCard={mapProductToCard}
                renderContent={renderContent}
                emptyState={emptyState}
              />
            </Suspense>
          ) : (
            <StaticCatalogResults
              dataSource={dataSource}
              showToolbar={showToolbar}
              toolbarLayout={toolbarLayout}
              stickyToolbarOnMobile={stickyToolbarOnMobile}
              resultsCountLabel={resultsCountLabel}
              gridClassName={resolvedGridClassName}
              skeletonCount={resolvedSkeletonCount}
              mapProductToCard={mapProductToCard}
              renderContent={renderContent}
              emptyState={emptyState}
            />
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
