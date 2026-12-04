import {
  Banknote,
  RotateCcw,
  ShoppingCart,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface CartHeaderProps {
  cartLineCount: number;
  hasCurrentSession: boolean;
  sessionLoading: boolean;
  hasReturnItems: boolean;
  onOpenCashDrawer: () => void;
  onOpenCashOperations: () => void;
  onOpenReturnModal: () => void;
  onClearCart: () => void;
  onCloseSheet?: () => void;
}

export const CartHeader = ({
  cartLineCount,
  hasCurrentSession,
  sessionLoading,
  hasReturnItems,
  onOpenCashDrawer,
  onOpenCashOperations,
  onOpenReturnModal,
  onClearCart,
  onCloseSheet,
}: CartHeaderProps) => {
  const sessionLabel = sessionLoading
    ? "Kasa kontrol ediliyor"
    : hasCurrentSession
      ? "Kasa açık"
      : "Kasa kapalı";

  return (
    <div className="px-3.5 py-3 @sm:px-4 @sm:py-3.5 border-b border-zinc-200/80 bg-zinc-50/70 shrink-0 space-y-3">
      {/* Top row: Title, status badges, clear & close actions */}
      <div className="flex items-start justify-between gap-2 min-w-0">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <div className="w-9 h-9 rounded-xl bg-zinc-900 flex items-center justify-center shadow-sm shrink-0 mt-0.5">
            <ShoppingCart className="h-4 w-4 text-white" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-1.5 min-w-0">
              <h2 className="font-bold text-zinc-900 text-[15px] leading-tight truncate">
                Sepet
              </h2>
              <span className="text-xs font-semibold text-zinc-500 tabular-nums shrink-0">
                ({cartLineCount})
              </span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 min-w-0">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap",
                  sessionLoading
                    ? "bg-zinc-200/70 text-zinc-600"
                    : hasCurrentSession
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-rose-50 text-rose-700",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "h-1.5 w-1.5 rounded-full shrink-0",
                    sessionLoading
                      ? "bg-zinc-400"
                      : hasCurrentSession
                        ? "bg-emerald-500"
                        : "bg-rose-500",
                  )}
                />
                {sessionLabel}
              </span>
              {hasReturnItems && (
                <span className="inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 whitespace-nowrap">
                  Değişim kredisi var
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {cartLineCount > 0 && (
            <button
              type="button"
              onClick={onClearCart}
              aria-label="Sepeti temizle"
              title="Sepeti temizle"
              className="min-h-11 min-w-11 px-2.5 inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-semibold text-zinc-500 hover:text-red-600 hover:bg-red-50 active:scale-[0.98] motion-safe:transition-all motion-safe:duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <Trash2 className="h-4 w-4 shrink-0" />
              <span className="hidden @sm:inline">Temizle</span>
            </button>
          )}
          {onCloseSheet && (
            <button
              type="button"
              onClick={onCloseSheet}
              aria-label="Sepeti kapat"
              title="Kapat"
              className="h-11 w-11 min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl text-zinc-500 hover:text-zinc-900 hover:bg-zinc-200/60 active:scale-[0.98] motion-safe:transition-all motion-safe:duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>

      {/* Action toolbar: Icon-only on narrow containers (<@sm), icon + label on wider containers */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={onOpenCashDrawer}
          aria-label="Kasayı aç"
          title="Yazıcı komutu ile kasayı açar"
          className="min-h-11 min-w-11 px-2.5 inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200/80 bg-white text-xs font-semibold text-zinc-700 hover:bg-zinc-50 hover:border-zinc-300 hover:text-zinc-900 active:scale-[0.98] motion-safe:transition-all motion-safe:duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 shadow-xs"
        >
          <Unlock className="h-4 w-4 shrink-0 text-zinc-500" />
          <span className="hidden @sm:inline truncate">Kasa Aç</span>
        </button>

        <button
          type="button"
          onClick={onOpenCashOperations}
          aria-label="Kasa işlemleri"
          title="Kasa İşlemleri"
          className="min-h-11 min-w-11 px-2.5 inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200/80 bg-white text-xs font-semibold text-zinc-700 hover:bg-zinc-50 hover:border-zinc-300 hover:text-zinc-900 active:scale-[0.98] motion-safe:transition-all motion-safe:duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 shadow-xs"
        >
          <Banknote className="h-4 w-4 shrink-0 text-zinc-500" />
          <span className="hidden @sm:inline truncate">Kasa</span>
        </button>

        <button
          type="button"
          onClick={onOpenReturnModal}
          aria-label="İade ve değişim"
          title="İade / Değişim"
          className="min-h-11 min-w-11 px-2.5 inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200/80 bg-white text-xs font-semibold text-zinc-700 hover:bg-zinc-50 hover:border-zinc-300 hover:text-zinc-900 active:scale-[0.98] motion-safe:transition-all motion-safe:duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 shadow-xs"
        >
          <RotateCcw className="h-4 w-4 shrink-0 text-zinc-500" />
          <span className="hidden @sm:inline truncate">İade</span>
        </button>
      </div>
    </div>
  );
};
