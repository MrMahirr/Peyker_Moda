import { useEffect, useId, useRef, useState, type TouchEvent } from "react";
import type { CartItem, ExchangeCredit } from "@/context/PosContext";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { isTopModal, pushModal, removeModal } from "@/components/ui/modalStack";
import { cn } from "@/lib/utils";
import { CartPanel } from "./CartPanel";

interface MobileCartSheetProps {
  isOpen: boolean;
  onClose: () => void;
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
}

const SWIPE_CLOSE_THRESHOLD_PX = 80;

type MobileCartSheetPanelProps = Omit<MobileCartSheetProps, "isOpen">;

const MobileCartSheetPanel = ({
  onClose,
  cart,
  exchangeCredits,
  exchangeCreditTotal,
  amountDue,
  isCreditExceedingTotal,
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
  onRemoveExchangeCredit,
  onQuantityChange,
  onOpenPayment,
}: MobileCartSheetPanelProps) => {
  const dragStartYRef = useRef<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    dragStartYRef.current = e.touches[0]?.clientY ?? null;
    setIsDragging(true);
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    const currentY = e.touches[0]?.clientY ?? dragStartYRef.current;
    const delta = Math.max(0, currentY - dragStartYRef.current);
    setDragOffsetY(delta);
  };

  const handleTouchEnd = () => {
    const shouldClose = dragOffsetY >= SWIPE_CLOSE_THRESHOLD_PX;
    dragStartYRef.current = null;
    setIsDragging(false);
    setDragOffsetY(0);
    if (shouldClose) {
      onClose();
    }
  };

  return (
    <div className="md:hidden">
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs motion-safe:transition-opacity motion-safe:duration-200"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Full-height bottom sheet */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Sepet"
        style={
          dragOffsetY > 0
            ? { transform: `translateY(${dragOffsetY}px)` }
            : undefined
        }
        className={cn(
          "fixed inset-x-0 bottom-0 top-12 z-40 flex flex-col rounded-t-2xl bg-white shadow-2xl overflow-hidden",
          !isDragging && "motion-safe:transition-transform motion-safe:duration-200",
        )}
      >
        {/* Drag handle for swipe-down close */}
        <div
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
          className="flex items-center justify-center pt-2.5 pb-1.5 bg-zinc-50/70 shrink-0 touch-none cursor-grab active:cursor-grabbing"
          aria-hidden="true"
        >
          <div className="h-1.5 w-11 rounded-full bg-zinc-300" />
        </div>

        <CartPanel
          cart={cart}
          exchangeCredits={exchangeCredits}
          exchangeCreditTotal={exchangeCreditTotal}
          amountDue={amountDue}
          isCreditExceedingTotal={isCreditExceedingTotal}
          taxRate={taxRate}
          totals={totals}
          saleTotals={saleTotals}
          hasReturnItems={hasReturnItems}
          hasCurrentSession={hasCurrentSession}
          sessionLoading={sessionLoading}
          paymentDisabled={paymentDisabled}
          paymentDisabledReason={paymentDisabledReason}
          onOpenCashDrawer={onOpenCashDrawer}
          onOpenCashOperations={onOpenCashOperations}
          onOpenReturnModal={onOpenReturnModal}
          onClearCart={onClearCart}
          onRemoveItem={onRemoveItem}
          onRemoveExchangeCredit={onRemoveExchangeCredit}
          onQuantityChange={onQuantityChange}
          onOpenPayment={onOpenPayment}
          onCloseSheet={onClose}
          safeAreaBottom
          className="flex-1 min-h-0"
        />
      </div>
    </div>
  );
};

export const MobileCartSheet = ({
  isOpen,
  onClose,
  ...rest
}: MobileCartSheetProps) => {
  const modalId = useId();

  useBodyScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    pushModal(modalId);
    return () => {
      removeModal(modalId);
    };
  }, [isOpen, modalId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isTopModal(modalId)) {
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, modalId, onClose]);

  if (!isOpen) return null;

  return <MobileCartSheetPanel onClose={onClose} {...rest} />;
};
