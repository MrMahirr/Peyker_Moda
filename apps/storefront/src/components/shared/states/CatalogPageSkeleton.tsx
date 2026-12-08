import { ProductGridSkeleton } from "./ProductGridSkeleton";
import { StorefrontHeaderSkeleton } from "./StorefrontHeaderSkeleton";

export interface CatalogPageSkeletonProps {
  count?: number;
  gridClassName?: string;
  showSidebar?: boolean;
  label?: string;
}

export function CatalogPageSkeleton({
  count = 8,
  gridClassName = "grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-3 lg:grid-cols-4",
  showSidebar = false,
  label = "Ürünler yükleniyor",
}: CatalogPageSkeletonProps) {
  return (
    <div
      role="status"
      aria-busy="true"
      className="min-h-screen bg-stone-50 font-sans text-stone-900"
    >
      <StorefrontHeaderSkeleton />

      <main
        id="main-content"
        tabIndex={-1}
        className="container mx-auto px-4 pb-20 pt-28 outline-none md:px-8"
      >
        <div
          aria-hidden="true"
          className="mb-10 rounded-2xl border border-stone-200/60 bg-white p-8 sm:p-12"
        >
          <div className="mx-auto flex max-w-lg flex-col items-center space-y-3">
            <div className="h-3 w-24 rounded-full bg-amber-200/70 motion-safe:animate-pulse" />
            <div className="h-8 w-2/3 rounded bg-stone-200/80 motion-safe:animate-pulse" />
            <div className="h-4 w-5/6 rounded bg-stone-200/60 motion-safe:animate-pulse" />
          </div>
        </div>

        <div
          aria-hidden="true"
          className="mb-8 flex items-center justify-between gap-4"
        >
          <div className="h-5 w-32 rounded bg-stone-200/70 motion-safe:animate-pulse" />
          <div className="h-10 w-44 rounded-md bg-stone-200/70 motion-safe:animate-pulse" />
        </div>

        {showSidebar ? (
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
            <div className="flex-1">
              <ProductGridSkeleton
                count={count}
                gridClassName={gridClassName}
                announce={false}
              />
            </div>
          </div>
        ) : (
          <ProductGridSkeleton
            count={count}
            gridClassName={gridClassName}
            announce={false}
          />
        )}
      </main>

      <span className="sr-only">{label}</span>
    </div>
  );
}
