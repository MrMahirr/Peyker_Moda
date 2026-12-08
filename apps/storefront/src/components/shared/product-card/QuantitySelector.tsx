import { Minus, Plus } from "lucide-react";

type QuantitySelectorProps = {
  quantity: number;
  maxQuantity?: number;
  disabled?: boolean;
  onDecrease: () => void;
  onIncrease: () => void;
};

export function QuantitySelector({
  quantity,
  maxQuantity,
  disabled = false,
  onDecrease,
  onIncrease,
}: QuantitySelectorProps) {
  const isAtMin = disabled || quantity <= 1;
  const isAtMax =
    disabled || (typeof maxQuantity === "number" && quantity >= maxQuantity);

  return (
    <div>
      <div className="mb-2 text-sm font-semibold text-stone-800">Adet</div>
      <div className="flex w-fit items-center rounded-md border border-stone-200">
        <button
          type="button"
          className="flex h-11 w-11 items-center justify-center text-stone-600 transition-colors hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
          onClick={onDecrease}
          disabled={isAtMin}
          aria-label="Adedi azalt"
        >
          <Minus className="h-4 w-4" aria-hidden="true" />
        </button>
        <span className="w-10 text-center text-sm font-bold text-stone-900">
          {quantity}
        </span>
        <button
          type="button"
          className="flex h-11 w-11 items-center justify-center text-stone-600 transition-colors hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
          onClick={onIncrease}
          disabled={isAtMax}
          aria-label={
            isAtMax
              ? "Maksimum stok sınırına ulaşıldı"
              : "Adedi artır"
          }
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
