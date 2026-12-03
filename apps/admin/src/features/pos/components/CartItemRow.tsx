import { Minus, Plus, X } from "lucide-react";
import type { CartItem } from "@/context/PosContext";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/utils/formatters";

interface CartItemRowProps {
  item: CartItem;
  onRemove: (itemId: string) => void;
  onQuantityChange: (item: CartItem, nextQuantity: number) => void;
}

export const CartItemRow = ({
  item,
  onRemove,
  onQuantityChange,
}: CartItemRowProps) => {
  const isReturn = item.lineType === "RETURN";
  const isExchange = item.lineType === "EXCHANGE";
  const isStockLimited = !isReturn && typeof item.stock === "number";
  const plusDisabled = isStockLimited && item.quantity >= (item.stock ?? 0);
  const lineTotal = item.price * item.quantity * (isReturn ? -1 : 1);

  return (
    <div className="bg-white border border-zinc-200/80 rounded-xl p-3 shadow-xs hover:border-zinc-300 motion-safe:transition-colors motion-safe:duration-150">
      {/* Top row: thumbnail, product info, remove button */}
      <div className="flex items-start gap-3">
        <img
          src={item.image || "/peyker-moda-kapak3.png"}
          alt={item.name}
          className="h-14 w-14 shrink-0 object-cover rounded-lg bg-zinc-50 border border-zinc-100"
        />

        <div className="flex-1 min-w-0 pt-0.5">
          <h4 className="font-semibold text-zinc-900 text-[13px] leading-snug line-clamp-2">
            {item.name}
          </h4>

          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {isReturn && (
              <span className="inline-flex rounded-md bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-rose-600">
                İade
              </span>
            )}
            {isExchange && (
              <span className="inline-flex rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-indigo-600">
                Değişim
              </span>
            )}
            {item.category && (
              <span className="inline-flex rounded-md bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-600 max-w-full truncate">
                {item.category}
              </span>
            )}
            {isStockLimited && (
              <span className="inline-flex rounded-md bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-500 tabular-nums">
                Stok: {item.stock}
              </span>
            )}
            {isReturn && item.returnReason && (
              <span className="inline-flex rounded-md bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 max-w-full truncate">
                {item.returnReason}
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onRemove(item.id)}
          aria-label={`${item.name} ürününü sepetten çıkar`}
          title="Ürünü kaldır"
          className="h-11 w-11 min-h-11 min-w-11 -mt-1.5 -mr-1.5 shrink-0 inline-flex items-center justify-center rounded-xl text-zinc-400 hover:text-red-600 hover:bg-red-50 active:scale-95 motion-safe:transition-all motion-safe:duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Bottom row: line total & ≥44px touch stepper */}
      <div className="mt-2.5 pt-2.5 border-t border-zinc-100 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div
            className={cn(
              "font-bold text-[15px] tabular-nums tracking-tight truncate",
              isReturn ? "text-rose-600" : "text-zinc-900",
            )}
          >
            {formatCurrency(lineTotal)}
          </div>
          {item.quantity > 1 && (
            <div className="text-[11px] font-medium text-zinc-400 tabular-nums">
              {item.quantity} × {formatCurrency(item.price)}
            </div>
          )}
        </div>

        <div className="inline-flex items-center gap-0.5 bg-zinc-100/80 rounded-xl p-0.5 border border-zinc-200/60 shrink-0">
          <button
            type="button"
            aria-label={`${item.name} adedini azalt`}
            onClick={() => onQuantityChange(item, item.quantity - 1)}
            className="h-11 w-11 min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg bg-white border border-zinc-200/60 text-zinc-700 hover:text-zinc-900 hover:border-zinc-300 active:scale-95 shadow-xs motion-safe:transition-all motion-safe:duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <Minus className="h-4 w-4" />
          </button>

          <span
            aria-live="polite"
            className="min-w-8 px-1 text-center text-sm font-bold text-zinc-900 tabular-nums select-none"
          >
            {item.quantity}
          </span>

          <button
            type="button"
            aria-label={`${item.name} adedini artır`}
            disabled={plusDisabled}
            onClick={() => onQuantityChange(item, item.quantity + 1)}
            title={plusDisabled ? `Stok sınırı: ${item.stock}` : undefined}
            className="h-11 w-11 min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg bg-white border border-zinc-200/60 text-zinc-700 hover:text-zinc-900 hover:border-zinc-300 active:scale-95 disabled:opacity-40 disabled:active:scale-100 shadow-xs motion-safe:transition-all motion-safe:duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
