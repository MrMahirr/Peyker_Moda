import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { CartPanel } from "./components/CartPanel";
import { CashDrawer } from "./components/CashDrawer";
import { MobileCartBar } from "./components/MobileCartBar";
import { MobileCartSheet } from "./components/MobileCartSheet";
import { PaymentModal } from "./components/PaymentModal";
import { PosProductGrid } from "./components/ProductGrid";
import { ReturnExchangeModal } from "./components/ReturnExchangeModal";
import { usePosCartActions } from "./hooks/usePosCartActions";

export const PosPage = () => {
  const isMdUp = useMediaQuery("(min-width: 768px)");
  const {
    cart,
    taxRate,
    totals,
    saleTotals,
    hasReturnItems,
    totalItemCount,
    currentSession,
    sessionLoading,
    paymentDisabled,
    paymentDisabledReason,
    isPaymentModalOpen,
    setIsPaymentModalOpen,
    isReturnModalOpen,
    setIsReturnModalOpen,
    isCashDrawerOpen,
    setIsCashDrawerOpen,
    isMobileCartOpen,
    setIsMobileCartOpen,
    refreshCurrentSession,
    openPayment,
    removeFromCart,
    handleQuantityChange,
    handleClearCart,
    handleOpenCashDrawer,
  } = usePosCartActions();

  // Viewport md ve üzerine geçince mobil sepet sheet'ini render sırasında sıfırla
  // (telefon → tablet → telefon geçişinde kendiliğinden tekrar açılmasını önler)
  const [prevIsMdUp, setPrevIsMdUp] = useState(isMdUp);
  if (isMdUp !== prevIsMdUp) {
    setPrevIsMdUp(isMdUp);
    if (isMdUp && isMobileCartOpen) {
      setIsMobileCartOpen(false);
    }
  }

  const hasCurrentSession = Boolean(currentSession);

  const sharedCartProps = {
    cart,
    taxRate,
    totals,
    saleTotals,
    hasReturnItems,
    hasCurrentSession,
    sessionLoading,
    paymentDisabled,
    paymentDisabledReason,
    onOpenCashDrawer: handleOpenCashDrawer,
    onOpenCashOperations: () => setIsCashDrawerOpen(true),
    onOpenReturnModal: () => setIsReturnModalOpen(true),
    onClearCart: handleClearCart,
    onRemoveItem: removeFromCart,
    onQuantityChange: handleQuantityChange,
    onOpenPayment: openPayment,
  };

  return (
    <div className="relative flex h-full w-full overflow-hidden bg-zinc-50">
      {/* Flexible Product Catalog */}
      <div className="flex-1 min-w-0 h-full overflow-hidden">
        <PosProductGrid />
      </div>

      {/* Tablet & Desktop Fixed-Width Cart Sidebar */}
      <aside
        aria-label="Sepet paneli"
        className="hidden md:flex md:w-[320px] lg:w-[380px] xl:w-[420px] shrink-0 h-full border-l border-zinc-200/80 bg-white shadow-sm z-20"
      >
        <CartPanel {...sharedCartProps} />
      </aside>

      {/* Mobile Fixed Bottom Cart Bar (<md) */}
      <MobileCartBar
        totalItemCount={totalItemCount}
        total={totals.total}
        hasCurrentSession={hasCurrentSession}
        sessionLoading={sessionLoading}
        onOpenCart={() => setIsMobileCartOpen(true)}
      />

      {/* Mobile Full-Height Bottom Cart Sheet (<md) */}
      <MobileCartSheet
        isOpen={isMobileCartOpen && !isMdUp}
        onClose={() => setIsMobileCartOpen(false)}
        {...sharedCartProps}
      />

      <PaymentModal
        isOpen={isPaymentModalOpen}
        onClose={() => setIsPaymentModalOpen(false)}
        onPaymentSuccess={() => setIsMobileCartOpen(false)}
        total={saleTotals.total}
      />

      <ReturnExchangeModal
        isOpen={isReturnModalOpen}
        onClose={() => setIsReturnModalOpen(false)}
        hasCurrentSession={hasCurrentSession}
      />

      <Modal
        isOpen={isCashDrawerOpen}
        onClose={() => setIsCashDrawerOpen(false)}
        title="Kasa İşlemleri"
        size="md"
      >
        <CashDrawer onSessionChange={refreshCurrentSession} />
      </Modal>
    </div>
  );
};
