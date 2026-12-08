import { Truck } from "lucide-react";

import { formatPrice } from "@/lib/utils";

interface ProductShippingBadgeProps {
  freeShippingThreshold?: number | null;
}

export function ProductShippingBadge({
  freeShippingThreshold,
}: ProductShippingBadgeProps) {
  const thresholdText =
    freeShippingThreshold !== undefined &&
    freeShippingThreshold !== null &&
    freeShippingThreshold > 0
      ? `${formatPrice(freeShippingThreshold)} üzeri ücretsiz kargo`
      : "Sepette hesaplanır";

  return (
    <div className="text-center">
      <Truck className="w-6 h-6 mx-auto mb-2 text-amber-600" aria-hidden="true" />
      <p className="text-xs text-stone-600">Ücretsiz Kargo</p>
      <p className="text-xs text-stone-500">{thresholdText}</p>
    </div>
  );
}
