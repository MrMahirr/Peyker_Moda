import { formatPrice } from "@/lib/utils";

interface ProductPriceDisplayProps {
  price: number;
  listPrice?: number;
}

export function ProductPriceDisplay({
  price,
  listPrice,
}: ProductPriceDisplayProps) {
  const showListPrice = listPrice !== undefined && listPrice > price;

  return (
    <div className="space-y-1">
      <div className="flex items-baseline gap-3">
        <span className="text-3xl font-bold text-stone-900">
          {formatPrice(price)}
        </span>
        {showListPrice && (
          <span className="text-xl text-stone-400 line-through">
            {formatPrice(listPrice)}
          </span>
        )}
      </div>
      <p className="text-xs text-stone-500">KDV dahil</p>
    </div>
  );
}
