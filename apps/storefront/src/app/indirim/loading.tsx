import { CatalogPageSkeleton } from "@/components/shared/states";

export default function SaleLoading() {
  return (
    <CatalogPageSkeleton
      count={8}
      gridClassName="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-3 lg:grid-cols-4"
    />
  );
}
