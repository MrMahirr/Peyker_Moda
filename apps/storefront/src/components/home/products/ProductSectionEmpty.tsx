import { ShoppingBag } from "lucide-react";
import { EmptyState } from "@/components/shared/states";

export function ProductSectionEmpty() {
  return (
    <EmptyState
      icon={<ShoppingBag className="h-7 w-7 text-stone-400" />}
      title="Ürün bulunamadı"
    />
  );
}
