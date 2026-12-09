import { RotateCcw, Shield } from "lucide-react";
import { ProductShippingBadge } from "@/components/shop/ProductShippingBadge";

export interface ProductTrustBadgesProps {
  freeShippingThreshold?: number | null;
}

export function ProductTrustBadges({
  freeShippingThreshold,
}: ProductTrustBadgesProps) {
  return (
    <div className="grid grid-cols-3 gap-4 border-t border-stone-200 pt-6">
      <ProductShippingBadge freeShippingThreshold={freeShippingThreshold} />
      <div className="text-center">
        <RotateCcw
          className="mx-auto mb-2 h-6 w-6 text-amber-600"
          aria-hidden="true"
        />
        <p className="text-xs text-stone-600">Kolay İade</p>
        <p className="text-xs text-stone-500">14 gün içinde</p>
      </div>
      <div className="text-center">
        <Shield
          className="mx-auto mb-2 h-6 w-6 text-amber-600"
          aria-hidden="true"
        />
        <p className="text-xs text-stone-600">Güvenli Ödeme</p>
        <p className="text-xs text-stone-500">256-bit SSL</p>
      </div>
    </div>
  );
}
