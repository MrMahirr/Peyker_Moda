import { cn } from "@/lib/utils";

export interface ProductGridSkeletonProps {
  count?: number;
  columns?: 3 | 4;
  gridClassName?: string;
  announce?: boolean;
  className?: string;
}

export function ProductGridSkeleton({
  count = 8,
  columns = 4,
  gridClassName,
  announce = true,
  className,
}: ProductGridSkeletonProps) {
  const defaultGridClasses =
    columns === 3
      ? "grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-3"
      : "grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-3 lg:grid-cols-4";

  const resolvedGridClasses = gridClassName ?? defaultGridClasses;

  return (
    <div
      role={announce ? "status" : undefined}
      aria-busy={announce ? true : undefined}
      className={cn("grid", resolvedGridClasses, className)}
    >
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} aria-hidden="true" className="flex flex-col">
          <div className="mb-4 aspect-[3/4] w-full rounded-md bg-stone-200/75 motion-safe:animate-pulse" />
          <div className="space-y-2">
            <div className="h-4 w-3/4 rounded bg-stone-200/80 motion-safe:animate-pulse" />
            <div className="h-4 w-1/3 rounded bg-stone-200/60 motion-safe:animate-pulse" />
          </div>
        </div>
      ))}
      {announce && <span className="sr-only">Ürünler yükleniyor</span>}
    </div>
  );
}
