import { CatalogPageSkeleton } from "@/components/shared/states";

export default function AccessoriesLoading() {
  return (
    <CatalogPageSkeleton
      showSidebar
      count={6}
      gridClassName="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-3"
    />
  );
}
