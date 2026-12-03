import { useEffect, useRef } from "react";
import { ChevronUp, ShoppingCart } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/utils/formatters";

interface MobileCartBarProps {
  totalItemCount: number;
  total: number;
  hasCurrentSession: boolean;
  sessionLoading: boolean;
  onOpenCart: () => void;
}

export const MobileCartBar = ({
  totalItemCount,
  total,
  hasCurrentSession,
  sessionLoading,
  onOpenCart,
}: MobileCartBarProps) => {
  const prevCountRef = useRef(totalItemCount);
  const barRef = useRef<HTMLDivElement>(null);
  const badgeRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const increased = totalItemCount > prevCountRef.current;
    prevCountRef.current = totalItemCount;

    if (!increased) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) return;

    if (typeof barRef.current?.animate === "function") {
      barRef.current.animate(
        [
          { transform: "scale(1)" },
          { transform: "scale(1.02)" },
          { transform: "scale(1)" },
        ],
        { duration: 220, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      );
    }

    if (typeof badgeRef.current?.animate === "function") {
      badgeRef.current.animate(
        [
          { transform: "scale(1)" },
          { transform: "scale(1.22)" },
          { transform: "scale(1)" },
        ],
        { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      );
    }
  }, [totalItemCount]);

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 md:hidden bg-white/95 backdrop-blur-md border-t border-zinc-200/80 shadow-[0_-4px_24px_-8px_rgba(0,0,0,0.12)] px-3.5 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div
        ref={barRef}
        className="flex items-center justify-between gap-3 max-w-2xl mx-auto"
      >
        <button
          type="button"
          onClick={onOpenCart}
          aria-label="Sepeti aç"
          className="flex items-center gap-3 min-w-0 flex-1 text-left py-1 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <div className="relative h-11 w-11 rounded-xl bg-zinc-100 border border-zinc-200/80 flex items-center justify-center shrink-0">
            <ShoppingCart className="h-5 w-5 text-zinc-700" />
            <span
              ref={badgeRef}
              className={cn(
                "absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full text-[11px] font-bold tabular-nums inline-flex items-center justify-center shadow-xs",
                totalItemCount > 0
                  ? "bg-zinc-900 text-white"
                  : "bg-zinc-200 text-zinc-600",
              )}
            >
              {totalItemCount}
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                Genel Toplam
              </span>
              {!sessionLoading && (
                <span
                  aria-label={hasCurrentSession ? "Kasa açık" : "Kasa kapalı"}
                  title={hasCurrentSession ? "Kasa açık" : "Kasa kapalı"}
                  className={cn(
                    "h-2 w-2 rounded-full shrink-0",
                    hasCurrentSession ? "bg-emerald-500" : "bg-rose-500",
                  )}
                />
              )}
            </div>
            <div className="text-lg font-black text-zinc-900 tabular-nums tracking-tight truncate">
              {formatCurrency(total)}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenCart}
          className="min-h-11 px-4 inline-flex items-center justify-center gap-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 active:scale-[0.98] text-white text-sm font-bold shadow-md shadow-zinc-900/15 shrink-0 motion-safe:transition-all motion-safe:duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2"
        >
          <span>Sepet</span>
          <ChevronUp className="h-4 w-4 shrink-0" />
        </button>
      </div>
    </div>
  );
};
