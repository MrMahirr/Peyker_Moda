import { ArrowLeftRight, X } from "lucide-react";
import type { CartItem, ExchangeCredit } from "@/context/PosContext";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/utils/formatters";
import { CartEmptyState } from "./CartEmptyState";
import { CartHeader } from "./CartHeader";
import { CartItemRow } from "./CartItemRow";
import { CartSummary } from "./CartSummary";

interface CartPanelProps {
  cart: CartItem[];
  exchangeCredits: ExchangeCredit[];
  exchangeCreditTotal: number;
  amountDue: number;
  isCreditExceedingTotal: boolean;
  taxRate: number;
  totals: { subtotal: number; tax: number; total: number };
  saleTotals: { subtotal: number; tax: number; total: number };
  hasReturnItems: boolean;
  hasCurrentSession: boolean;
  sessionLoading: boolean;
  paymentDisabled: boolean;
  paymentDisabledReason: string;
  onOpenCashDrawer: () => void;
  onOpenCashOperations: () => void;
  onOpenReturnModal: () => void;
  onClearCart: () => void;
  onRemoveItem: (itemId: string) => void;
  onRemoveExchangeCredit: (returnId: string) => void;
  onQuantityChange: (item: CartItem, nextQuantity: number) => void;
  onOpenPayment: () => void;
  onCloseSheet?: () => void;
  safeAreaBottom?: boolean;
  className?: string;
}

export const CartPanel = ({
  cart,
  exchangeCredits,
  exchangeCreditTotal,
  amountDue,
  isCreditExceedingTotal,
  taxRate,
  saleTotals,
  hasReturnItems,
  hasCurrentSession,
  sessionLoading,
  paymentDisabled,
  paymentDisabledReason,
  onOpenCashDrawer,
  onOpenCashOperations,
  onOpenReturnModal,
  onClearCart,
  onRemoveItem,
  onRemoveExchangeCredit,
  onQuantityChange,
  onOpenPayment,
  onCloseSheet,
  safeAreaBottom = false,
  className,
}: CartPanelProps) => {
  const isEmpty = cart.length === 0 && exchangeCredits.length === 0;

  return (
    <div
      className={cn(
        "@container flex flex-col h-full w-full bg-white overflow-hidden",
        className,
      )}
    >
      <CartHeader
        cartLineCount={cart.length + exchangeCredits.length}
        hasCurrentSession={hasCurrentSession}
        sessionLoading={sessionLoading}
        hasReturnItems={hasReturnItems}
        onOpenCashDrawer={onOpenCashDrawer}
        onOpenCashOperations={onOpenCashOperations}
        onOpenReturnModal={onOpenReturnModal}
        onClearCart={onClearCart}
        onCloseSheet={onCloseSheet}
      />

      <div className="flex-1 overflow-y-auto overscroll-contain p-3 @sm:p-4 space-y-2.5 bg-zinc-50/40">
        {isEmpty ? (
          <CartEmptyState />
        ) : (
          <>
            {cart.map((item) => (
              <CartItemRow
                key={item.id}
                item={item}
                onRemove={onRemoveItem}
                onQuantityChange={onQuantityChange}
              />
            ))}

            {exchangeCredits.map((credit) => (
              <div
                key={credit.returnId}
                className="bg-emerald-50/80 border border-emerald-200 rounded-xl p-3 shadow-xs space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="h-9 w-9 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                      <ArrowLeftRight className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                          Değişim Kredisi
                        </span>
                        <span className="font-mono text-xs font-bold text-emerald-900">
                          {credit.orderNumber}
                        </span>
                      </div>
                      {credit.itemSummary && (
                        <p className="text-xs font-medium text-emerald-800/90 mt-1 line-clamp-2">
                          {credit.itemSummary}
                        </p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onRemoveExchangeCredit(credit.returnId)}
                    aria-label={`${credit.orderNumber} değişim kredisini kaldır`}
                    title="Değişim kredisini kaldır"
                    className="h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-lg text-emerald-700/70 hover:text-red-600 hover:bg-red-50 active:scale-95 motion-safe:transition-all"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex items-center justify-between pt-1.5 border-t border-emerald-200/70">
                  <span className="text-[11px] font-semibold text-emerald-700">
                    Mağaza Kredisi Mahsubu
                  </span>
                  <span className="font-mono font-black text-sm text-emerald-700 tabular-nums">
                    -{formatCurrency(credit.amount)}
                  </span>
                </div>
              </div>
            ))}
          </>
        )}
      </div>

      <CartSummary
        subtotal={saleTotals.subtotal}
        tax={saleTotals.tax}
        taxRate={taxRate}
        total={saleTotals.total}
        exchangeCreditTotal={exchangeCreditTotal}
        amountDue={amountDue}
        isCreditExceedingTotal={isCreditExceedingTotal}
        paymentDisabled={paymentDisabled}
        paymentDisabledReason={paymentDisabledReason}
        onOpenPayment={onOpenPayment}
        safeAreaBottom={safeAreaBottom}
      />
    </div>
  );
};
