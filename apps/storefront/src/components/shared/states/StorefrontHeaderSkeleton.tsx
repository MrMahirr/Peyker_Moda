import { BRAND_CONFIG } from "@/lib/site/siteConfig";

export function StorefrontHeaderSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="fixed top-0 z-40 w-full border-b border-stone-200/80 bg-white/90 backdrop-blur-sm"
    >
      <div className="container mx-auto flex h-[76px] items-center justify-between px-4 md:px-8">
        <div className="h-6 w-24 rounded bg-stone-200/70 motion-safe:animate-pulse" />
        <span className="font-serif text-base font-bold tracking-[0.22em] text-stone-800/80 sm:text-lg">
          {BRAND_CONFIG.shortName}
        </span>
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-full bg-stone-200/70 motion-safe:animate-pulse" />
          <div className="h-8 w-8 rounded-full bg-stone-200/70 motion-safe:animate-pulse" />
        </div>
      </div>
    </div>
  );
}
