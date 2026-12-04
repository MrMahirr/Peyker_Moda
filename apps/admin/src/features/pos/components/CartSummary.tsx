import { useId } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { DEFAULT_TAX_RATE, useTaxRate } from "@/hooks/useTaxRate";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/utils/formatters";

interface CartSummaryProps {
  subtotal: number;
  tax: number;
  taxRate: number;
  total: number;
  discount?: number;
  exchangeCreditTotal?: number;
  amountDue: number;
  isCreditExceedingTotal?: boolean;
  paymentDisabled: boolean;
  paymentDisabledReason: string;
  onOpenPayment: () => void;
  safeAreaBottom?: boolean;
}

export const CartSummary = ({
  subtotal,
  tax,
  taxRate,
  total,
  discount = 0,
  exchangeCreditTotal = 0,
  amountDue,
  isCreditExceedingTotal = false,
  paymentDisabled,
  paymentDisabledReason,
  onOpenPayment,
  safeAreaBottom = false,
}: CartSummaryProps) => {
  const helpTextId = useId();
  const { status: taxRateStatus, retry: retryTaxRate } = useTaxRate();
  const hasExchangeCredit = exchangeCreditTotal > 0;
  const displayFinal = hasExchangeCredit ? amountDue : total;
  const formattedFinal = formatCurrency(displayFinal);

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
          <span className="font-medium text-zinc-500">
            {taxRateStatus === "loading" ? "KDV" : `KDV (%${taxRate})`}
          </span>
          <span className="font-semibold text-zinc-700 tabular-nums">
            {taxRateStatus === "loading" ? "—" : formatCurrency(tax)}
          </span>
        </div>

        {taxRateStatus === "error" && (
          <div
            role="status"
            className="flex items-center justify-between gap-2 rounded-lg border border-amber-200/80 bg-amber-50/90 px-2.5 py-1.5 text-[11px] text-amber-800"
          >
            <span className="flex items-center gap-1.5 min-w-0 leading-snug">
              <AlertTriangle
                className="h-3.5 w-3.5 shrink-0 text-amber-600"
                aria-hidden="true"
              />
              <span>
                KDV oranı alınamadı, varsayılan %{DEFAULT_TAX_RATE} gösteriliyor
              </span>
            </span>
            <button
              type="button"
              onClick={() => void retryTaxRate()}
              className="shrink-0 font-semibold text-amber-900 underline underline-offset-2 hover:text-amber-700 cursor-pointer"
            >
              Tekrar dene
            </button>
          </div>
        )}

        {hasExchangeCredit && (
          <>
            <div className="flex justify-between items-center gap-3 text-sm pt-1 border-t border-zinc-100">
              <span className="font-medium text-zinc-600">Satış Toplamı</span>
              <span className="font-bold text-zinc-800 tabular-nums">
                {formatCurrency(total)}
              </span>
            </div>
            <div className="flex justify-between items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200/70 px-3 py-2">
              <span className="text-xs font-bold text-emerald-800">
                Değişim Kredisi
              </span>
              <span className="text-sm font-black text-emerald-700 tabular-nums shrink-0">
                -{formatCurrency(exchangeCreditTotal)}
              </span>
            </div>
          </>
        )}

        {isCreditExceedingTotal && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
            <span>
              Değişim tutarı yeni satıştan büyük; farkı iade akışından yapın.
            </span>
          </div>
        )}

        <div className="flex items-baseline justify-between gap-2 pt-2.5 border-t border-zinc-100">
          <span className="text-sm font-bold text-zinc-900 tracking-wide shrink-0">
            {hasExchangeCredit ? "ÖDENECEK TUTAR" : "GENEL TOPLAM"}
          </span>
          <span
            className={cn(
              "font-black text-zinc-900 tracking-tight tabular-nums min-w-0 text-right truncate",
              formattedFinal.length > 10
                ? "text-lg @sm:text-xl"
                : "text-xl @sm:text-2xl",
            )}
          >
            {formattedFinal}
          </span>
        </div>
      </div>

      {paymentDisabledReason && !isCreditExceedingTotal && (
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
          <span>
            {hasExchangeCredit && amountDue === 0
              ? "DEĞİŞİMİ TAMAMLA"
              : "ÖDEME AL"}
          </span>
          <span className="hidden lg:inline-flex items-center rounded-md bg-white/15 px-1.5 py-0.5 text-[11px] font-semibold tracking-wide">
            F10
          </span>
        </Button>
      </div>
    </div>
  );
};
