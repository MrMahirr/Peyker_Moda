import { StorefrontHeaderSkeleton } from "@/components/shared/states";

export default function ProductDetailLoading() {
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
        className="container mx-auto px-4 pb-16 pt-28 outline-none md:px-8 md:pt-32"
      >
        {/* Breadcrumb placeholder */}
        <div
          aria-hidden="true"
          className="mb-8 h-5 w-24 rounded bg-stone-200/70 motion-safe:animate-pulse"
        />

        <div
          aria-hidden="true"
          className="grid grid-cols-1 gap-12 lg:grid-cols-2"
        >
          {/* Gallery column */}
          <div className="space-y-4">
            <div className="aspect-[3/4] w-full rounded-2xl bg-stone-200/75 motion-safe:animate-pulse" />
            <div className="flex gap-3">
              {Array.from({ length: 4 }).map((_, index) => (
                <div
                  key={index}
                  className="h-20 w-20 rounded-lg bg-stone-200/70 motion-safe:animate-pulse"
                />
              ))}
            </div>
          </div>

          {/* Info column */}
          <div className="space-y-6">
            <div className="space-y-3">
              <div className="h-4 w-24 rounded bg-amber-200/70 motion-safe:animate-pulse" />
              <div className="h-9 w-4/5 rounded bg-stone-200/80 motion-safe:animate-pulse" />
            </div>

            <div className="h-8 w-36 rounded bg-stone-200/80 motion-safe:animate-pulse" />

            <div className="space-y-2">
              <div className="h-4 w-full rounded bg-stone-200/65 motion-safe:animate-pulse" />
              <div className="h-4 w-11/12 rounded bg-stone-200/65 motion-safe:animate-pulse" />
              <div className="h-4 w-2/3 rounded bg-stone-200/55 motion-safe:animate-pulse" />
            </div>

            {/* Size selector placeholder */}
            <div className="space-y-3">
              <div className="h-4 w-16 rounded bg-stone-200/70 motion-safe:animate-pulse" />
              <div className="flex flex-wrap gap-2">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-12 w-12 rounded-md bg-stone-200/70 motion-safe:animate-pulse"
                  />
                ))}
              </div>
            </div>

            {/* Color selector placeholder */}
            <div className="space-y-3">
              <div className="h-4 w-16 rounded bg-stone-200/70 motion-safe:animate-pulse" />
              <div className="flex flex-wrap gap-2">
                {Array.from({ length: 3 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-12 w-20 rounded-md bg-stone-200/70 motion-safe:animate-pulse"
                  />
                ))}
              </div>
            </div>

            {/* Quantity & stock placeholder */}
            <div className="space-y-3">
              <div className="h-11 w-32 rounded-lg bg-stone-200/70 motion-safe:animate-pulse" />
              <div className="h-4 w-44 rounded bg-stone-200/60 motion-safe:animate-pulse" />
            </div>

            {/* Action buttons placeholder */}
            <div className="flex gap-4">
              <div className="h-14 flex-1 rounded-lg bg-stone-200/85 motion-safe:animate-pulse" />
              <div className="h-14 w-14 rounded-lg bg-stone-200/70 motion-safe:animate-pulse" />
            </div>

            {/* Features row placeholder */}
            <div className="grid grid-cols-3 gap-4 border-t border-stone-200 pt-6">
              {Array.from({ length: 3 }).map((_, index) => (
                <div key={index} className="flex flex-col items-center gap-2">
                  <div className="h-6 w-6 rounded-full bg-stone-200/70 motion-safe:animate-pulse" />
                  <div className="h-3 w-20 rounded bg-stone-200/65 motion-safe:animate-pulse" />
                  <div className="h-3 w-16 rounded bg-stone-200/55 motion-safe:animate-pulse" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>

      <span className="sr-only">Ürün detayları yükleniyor</span>
    </div>
  );
}
