import { CatalogPageSkeleton } from "@/components/shared/states";

export default function CollectionsLoading() {
  return (
    <CatalogPageSkeleton
      count={8}
      gridClassName="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4"
    />
  );
}
