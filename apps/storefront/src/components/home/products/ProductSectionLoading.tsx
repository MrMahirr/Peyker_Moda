import { ProductGridSkeleton } from "@/components/shared/states";

export function ProductSectionLoading() {
  return (
    <ProductGridSkeleton
      count={4}
      gridClassName="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4"
    />
  );
}
