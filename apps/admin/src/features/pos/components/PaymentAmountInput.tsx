import { useId } from "react";
import { CreditCard, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/utils/formatters";
import {
  QUICK_CASH_AMOUNTS,
  type PosPaymentMethod,
} from "./payment.types";

interface PaymentAmountInputProps {
  paymentMethod: PosPaymentMethod;
  total: number;
  saleTotal?: number;
  exchangeCreditTotal?: number;
  receivedAmount: string;
  onReceivedAmountChange: (value: string) => void;
  change: number;
}

export const PaymentAmountInput = ({
  paymentMethod,
  total,
  saleTotal,
  exchangeCreditTotal = 0,
  receivedAmount,
  onReceivedAmountChange,
  change,
}: PaymentAmountInputProps) => {
  const amountInputId = useId();

  return (
    <div className="flex-1 min-w-0 p-4 sm:p-6 md:p-7 flex flex-col bg-white">
      {/* Payable total banner */}
      <div className="mb-5 sm:mb-6 p-4 sm:p-5 bg-zinc-50 border border-zinc-200/70 rounded-2xl text-center space-y-1.5">
        {exchangeCreditTotal > 0 && typeof saleTotal === "number" && (
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs font-semibold pb-2 mb-1 border-b border-zinc-200/70">
            <span className="text-zinc-500">
              Satış: <strong className="text-zinc-800">{formatCurrency(saleTotal)}</strong>
            </span>
            <span className="text-emerald-700">
              Değişim Kredisi: <strong>-{formatCurrency(exchangeCreditTotal)}</strong>
            </span>
          </div>
        )}
        <p className="text-xs font-semibold text-zinc-500 uppercase tracking-widest">
          {exchangeCreditTotal > 0 ? "Ödenecek Kalan Tutar" : "Ödenecek Tutar"}
        </p>
        <div className="text-3xl sm:text-4xl leading-none font-black text-zinc-900 tracking-tight tabular-nums">
          {formatCurrency(total)}
        </div>
      </div>

      {/* Method-specific detail */}
      <div className="flex-1 flex flex-col">
        {paymentMethod === "cash" && (
          <div className="space-y-4 sm:space-y-5">
            <div className="space-y-1.5">
              <label
                htmlFor={amountInputId}
                className="block text-xs font-bold text-zinc-500 uppercase tracking-widest"
              >
                Müşteriden Alınan Tutar
              </label>
              <div className="relative">
                <input
                  id={amountInputId}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  className="w-full h-14 text-xl sm:text-2xl font-bold tabular-nums px-4 pr-12 bg-white border-2 border-zinc-200 rounded-xl text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900 motion-safe:transition-colors motion-safe:duration-150"
                  placeholder="0.00"
                  value={receivedAmount}
                  onChange={(e) => onReceivedAmountChange(e.target.value)}
                  autoFocus
                />
                <span
                  aria-hidden="true"
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-xl font-bold text-zinc-400 pointer-events-none"
                >
                  ₺
                </span>
              </div>
            </div>

            {/* Quick cash denominations — large touch targets on phone */}
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {QUICK_CASH_AMOUNTS.map((amount) => (
                <button
                  key={amount}
                  type="button"
                  onClick={() => onReceivedAmountChange(amount.toString())}
                  className="min-h-12 px-2 bg-zinc-50 border border-zinc-200/80 rounded-xl text-base sm:text-[15px] font-bold tabular-nums text-zinc-700 hover:bg-zinc-100 hover:border-zinc-300 hover:text-zinc-900 active:scale-[0.97] shadow-xs motion-safe:transition-all motion-safe:duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  {amount} ₺
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onReceivedAmountChange(total.toFixed(2))}
              className="w-full min-h-12 px-4 bg-zinc-900 text-white rounded-xl text-sm font-bold shadow-sm hover:bg-zinc-800 active:scale-[0.98] motion-safe:transition-all motion-safe:duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              Tam Tutar Alındı
            </button>

            <div className="p-4 bg-zinc-50 border border-zinc-200/80 rounded-2xl flex items-center justify-between gap-3">
              <span className="font-semibold text-zinc-500 text-sm">
                Para Üstü
              </span>
              <span
                className={cn(
                  "font-black text-xl sm:text-2xl tracking-tight tabular-nums motion-safe:transition-colors",
                  change > 0 ? "text-emerald-600" : "text-zinc-400",
                )}
              >
                {formatCurrency(change)}
              </span>
            </div>
          </div>
        )}

        {paymentMethod === "credit_card" && (
          <div className="flex-1 min-h-[220px] flex flex-col items-center justify-center text-center space-y-5 py-6">
            <div className="w-20 h-20 bg-zinc-50 border border-zinc-200/80 rounded-full flex items-center justify-center shadow-xs motion-safe:animate-pulse">
              <CreditCard className="h-9 w-9 text-indigo-500" />
            </div>
            <div className="space-y-1.5 max-w-xs">
              <p className="text-lg font-bold text-zinc-900">
                POS Cihazından İşlem Bekleniyor
              </p>
              <p className="text-sm font-medium text-zinc-500">
                Lütfen temassız veya çip ile kartı okutunuz.
              </p>
            </div>
          </div>
        )}

        {paymentMethod === "iban" && (
          <div className="flex-1 min-h-[220px] flex flex-col items-center justify-center text-center space-y-5 py-6">
            <div className="w-20 h-20 bg-zinc-50 border border-zinc-200/80 rounded-2xl flex items-center justify-center shadow-xs">
              <Wallet className="h-9 w-9 text-amber-500" />
            </div>
            <div className="space-y-1.5 max-w-sm">
              <p className="text-lg font-bold text-zinc-900">
                Banka Hesabına Havale
              </p>
              <p className="text-sm font-medium text-zinc-500 leading-relaxed">
                Müşterinin belirttiğiniz tutarı hesaplarınıza gönderdiğini
                doğruladıktan sonra ödemeyi tamamlayın.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
