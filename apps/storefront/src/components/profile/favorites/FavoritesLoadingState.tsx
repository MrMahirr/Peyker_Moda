import { ProductGridSkeleton } from "@/components/shared/states";

export function FavoritesLoadingState() {
  return (
    <ProductGridSkeleton
      count={6}
      gridClassName="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
    />
  );
}
