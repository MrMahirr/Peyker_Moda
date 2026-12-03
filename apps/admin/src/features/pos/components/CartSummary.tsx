import { useId } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/utils/formatters";

interface CartSummaryProps {
  subtotal: number;
  tax: number;
  total: number;
  discount?: number;
  hasReturnItems: boolean;
  saleTotal: number;
  paymentDisabled: boolean;
  paymentDisabledReason: string;
  onOpenPayment: () => void;
  safeAreaBottom?: boolean;
}

export const CartSummary = ({
  subtotal,
  tax,
  total,
  discount = 0,
  hasReturnItems,
  saleTotal,
  paymentDisabled,
  paymentDisabledReason,
  onOpenPayment,
  safeAreaBottom = false,
}: CartSummaryProps) => {
  const helpTextId = useId();
  const formattedTotal = formatCurrency(total);

  return (
    <div
      className={cn(
        "px-4 pt-4 bg-white border-t border-zinc-200/80 shadow-[0_-4px_20px_-10px_rgba(0,0,0,0.06)] shrink-0 z-10",
        safeAreaBottom
          ? "pb-[max(1rem,env(safe-area-inset-bottom))]"
          : "pb-4",
      )}
    >
      <div className="space-y-2 mb-4">
        <div className="flex justify-between items-center gap-3 text-sm">
          <span className="font-medium text-zinc-500">Ara Toplam</span>
          <span className="font-semibold text-zinc-700 tabular-nums">
            {formatCurrency(subtotal)}
          </span>
        </div>

        {discount > 0 && (
          <div className="flex justify-between items-center gap-3 text-sm">
            <span className="font-medium text-zinc-500">İndirim</span>
            <span className="font-semibold text-emerald-600 tabular-nums">
              -{formatCurrency(discount)}
            </span>
          </div>
        )}

        <div className="flex justify-between items-center gap-3 text-sm">
          <span className="font-medium text-zinc-500">KDV (%10)</span>
          <span className="font-semibold text-zinc-700 tabular-nums">
            {formatCurrency(tax)}
          </span>
        </div>

        {hasReturnItems && (
          <div className="flex justify-between items-center gap-2 rounded-xl bg-amber-50 px-3 py-2">
            <span className="text-xs font-bold text-amber-700">
              Ödeme satış toplamı
            </span>
            <span className="text-sm font-black text-amber-800 tabular-nums shrink-0">
              {formatCurrency(saleTotal)}
            </span>
          </div>
        )}

        <div className="flex items-baseline justify-between gap-2 pt-2.5 border-t border-zinc-100">
          <span className="text-sm font-bold text-zinc-900 tracking-wide shrink-0">
            GENEL TOPLAM
          </span>
          <span
            className={cn(
              "font-black text-zinc-900 tracking-tight tabular-nums min-w-0 text-right truncate",
              formattedTotal.length > 10
                ? "text-lg @sm:text-xl"
                : "text-xl @sm:text-2xl",
            )}
          >
            {formattedTotal}
          </span>
        </div>
      </div>

      {paymentDisabledReason && (
        <p
          id={helpTextId}
          role="status"
          className="mb-2.5 text-center text-xs font-medium text-zinc-500"
        >
          {paymentDisabledReason}
        </p>
      )}

      <div title={paymentDisabledReason || undefined}>
        <Button
          type="button"
          className="w-full bg-zinc-900 hover:bg-zinc-800 active:scale-[0.99] text-white h-12 sm:h-14 text-base font-bold shadow-md shadow-zinc-900/10 motion-safe:transition-all motion-safe:duration-150 rounded-xl disabled:bg-zinc-300 disabled:shadow-none"
          disabled={paymentDisabled}
          aria-describedby={paymentDisabledReason ? helpTextId : undefined}
          onClick={onOpenPayment}
        >
          <span>ÖDEME AL</span>
          <span className="hidden lg:inline-flex items-center rounded-md bg-white/15 px-1.5 py-0.5 text-[11px] font-semibold tracking-wide">
            F10
          </span>
        </Button>
      </div>
    </div>
  );
};
