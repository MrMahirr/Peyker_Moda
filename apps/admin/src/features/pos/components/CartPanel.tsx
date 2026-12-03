import type { CartItem } from "@/context/PosContext";
import { cn } from "@/lib/utils";
import { CartEmptyState } from "./CartEmptyState";
import { CartHeader } from "./CartHeader";
import { CartItemRow } from "./CartItemRow";
import { CartSummary } from "./CartSummary";

interface CartPanelProps {
  cart: CartItem[];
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
  onQuantityChange: (item: CartItem, nextQuantity: number) => void;
  onOpenPayment: () => void;
  onCloseSheet?: () => void;
  safeAreaBottom?: boolean;
  className?: string;
}

export const CartPanel = ({
  cart,
  taxRate,
  totals,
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
  onQuantityChange,
  onOpenPayment,
  onCloseSheet,
  safeAreaBottom = false,
  className,
}: CartPanelProps) => {
  return (
    <div
      className={cn(
        "@container flex flex-col h-full w-full bg-white overflow-hidden",
        className,
      )}
    >
      <CartHeader
        cartLineCount={cart.length}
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
        {cart.length === 0 ? (
          <CartEmptyState />
        ) : (
          cart.map((item) => (
            <CartItemRow
              key={item.id}
              item={item}
              onRemove={onRemoveItem}
              onQuantityChange={onQuantityChange}
            />
          ))
        )}
      </div>

      <CartSummary
        subtotal={totals.subtotal}
        tax={totals.tax}
        taxRate={taxRate}
        total={totals.total}
        hasReturnItems={hasReturnItems}
        saleTotal={saleTotals.total}
        paymentDisabled={paymentDisabled}
        paymentDisabledReason={paymentDisabledReason}
        onOpenPayment={onOpenPayment}
        safeAreaBottom={safeAreaBottom}
      />
    </div>
  );
};
