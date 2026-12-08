import { CatalogPageSkeleton } from "@/components/shared/states";

export default function SearchLoading() {
  return (
    <CatalogPageSkeleton
      count={8}
      gridClassName="grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-6 lg:grid-cols-4"
      label="Arama sonuçları yükleniyor"
    />
  );
}
