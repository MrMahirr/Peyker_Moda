import { StorefrontHeaderSkeleton } from "@/components/shared/states";

export default function StorefrontLoading() {
  return (
    <div
      role="status"
      aria-busy="true"
      className="min-h-screen bg-stone-50 font-sans text-stone-900"
    >
      <StorefrontHeaderSkeleton />

      {/* Minimal neutral content skeleton suitable for any storefront route */}
      <main
        id="main-content"
        tabIndex={-1}
        className="container mx-auto max-w-4xl px-4 pb-20 pt-28 outline-none md:px-8 md:pt-32"
      >
        <div
          aria-hidden="true"
          className="space-y-6 rounded-2xl border border-stone-200/70 bg-white p-6 sm:p-10"
        >
          <div className="space-y-3">
            <div className="h-3 w-20 rounded-full bg-amber-200/70 motion-safe:animate-pulse" />
            <div className="h-7 w-1/2 rounded bg-stone-200/80 motion-safe:animate-pulse" />
          </div>
          <div className="space-y-2.5 pt-2">
            <div className="h-4 w-full rounded bg-stone-200/65 motion-safe:animate-pulse" />
            <div className="h-4 w-11/12 rounded bg-stone-200/65 motion-safe:animate-pulse" />
            <div className="h-4 w-2/3 rounded bg-stone-200/55 motion-safe:animate-pulse" />
          </div>
        </div>
      </main>

      <span className="sr-only">Sayfa yükleniyor</span>
    </div>
  );
}
