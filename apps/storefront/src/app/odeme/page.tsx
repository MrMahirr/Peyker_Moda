"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { CheckoutAlerts } from "@/components/checkout/CheckoutAlerts";
import { CheckoutEmptyState } from "@/components/checkout/CheckoutEmptyState";
import { CheckoutForm } from "@/components/checkout/CheckoutForm";
import { CheckoutModeSelector } from "@/components/checkout/CheckoutModeSelector";
import { CheckoutOrderSuccess } from "@/components/checkout/CheckoutOrderSuccess";
import { CheckoutOrderSummary } from "@/components/checkout/CheckoutOrderSummary";
import { CheckoutPendingDialog } from "@/components/checkout/CheckoutPendingDialog";
import {
  PaidPreviousOrderBanner,
  PendingOrderBanner,
} from "@/components/checkout/PendingOrderBanner";
import { PendingOrderPanel } from "@/components/checkout/PendingOrderPanel";
import { useCheckoutData } from "@/components/checkout/hooks/useCheckoutData";
import { useCheckoutForm } from "@/components/checkout/hooks/useCheckoutForm";
import { useCheckoutLegalConsent } from "@/components/checkout/hooks/useCheckoutLegalConsent";
import { useCheckoutSubmit } from "@/components/checkout/hooks/useCheckoutSubmit";
import { useCheckoutTurnstile } from "@/components/checkout/hooks/useCheckoutTurnstile";
import { useIdempotencyKey } from "@/components/checkout/hooks/useIdempotencyKey";
import { usePendingCheckoutOrder } from "@/components/checkout/hooks/usePendingCheckoutOrder";
import {
  buildCheckoutCartSignature,
  validateCheckoutCartLimits,
} from "@/components/checkout/utils/checkoutPayload";
import { ProtectedRouteConnectionError } from "@/components/shared/protected-route/ProtectedRouteConnectionError";
import { useRetryPayment } from "@/hooks/useRetryPayment";
import {
  ADDRESS_FIELD_LIMITS,
  ORDER_SHIPPING_LIMITS,
} from "@/lib/address/limits";
import type { CartUnavailableItem } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { isGuestStatus } from "@/lib/auth/guest";
import { useCart } from "@/lib/CartContext";
import { useCartCalculation } from "@/lib/cart/useCartCalculation";

export default function CheckoutPage() {
  const {
    status: authStatus,
    customer,
    connectionError,
    isRetryingSession,
    retrySessionCheck,
  } = useAuth();
  const isAuthenticated = authStatus === "authenticated";
  const isGuest = isGuestStatus(authStatus);

  const { items, hydrated, subtotal, clearCart, coupon, applyCoupon } =
    useCart();
  const cartCalc = useCartCalculation();
  const {
    getOrCreateKey: getOrCreateIdempotencyKey,
    resetKey: resetIdempotencyKey,
  } = useIdempotencyKey();
  const {
    form,
    setForm,
    validationErrors,
    setValidationErrors,
    handleChange,
    clearTurnstileError,
    clearLegalConsentError,
  } = useCheckoutForm({ resetIdempotencyKey });

  const [unavailableNotice, setUnavailableNotice] = useState<{
    message: string;
    items: CartUnavailableItem[];
  } | null>(null);
  const [step, setStep] = useState<"info" | "payment" | "success">("info");
  const [orderNumber, setOrderNumber] = useState("");
  const [orderReservationExpiresAt, setOrderReservationExpiresAt] = useState<
    string | null
  >(null);
  const [guestAccountExists, setGuestAccountExists] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const checkoutHeadingRef = useRef<HTMLHeadingElement>(null);
  const firstNameInputRef = useRef<HTMLInputElement | null>(null);
  const wasShowingPendingPanelRef = useRef(false);
  const wasShowingPendingBannerRef = useRef(false);

  const turnstile = useCheckoutTurnstile({
    isGuest,
    onClearTurnstileError: clearTurnstileError,
  });

  const legal = useCheckoutLegalConsent({
    items,
    form,
    coupon,
    onClearLegalConsentError: clearLegalConsentError,
  });

  const {
    retryPayment,
    isRetrying: retryingPayment,
    isRedirecting: redirectingRetryPayment,
  } = useRetryPayment({ source: "checkout" });
  const pending = usePendingCheckoutOrder({
    isGuest,
    resetIdempotencyKey,
    onCheckoutError: (message) => setError(message),
    onClearCheckoutError: () => setError(null),
  });

  const currentCartSignature = useMemo(
    () => buildCheckoutCartSignature(items, coupon),
    [coupon, items],
  );
  const cartSignatureRef = useRef(currentCartSignature);

  useEffect(() => {
    cartSignatureRef.current = currentCartSignature;
  }, [currentCartSignature]);

  const checkoutData = useCheckoutData({
    authStatus,
    customer,
    hydrated,
    cartSignatureRef,
    checkStoredPendingOrder: pending.checkStoredPendingOrder,
    resetIdempotencyKey,
    setForm,
    setValidationErrors,
  });

  const displaySubtotal = cartCalc.cartSummary
    ? cartCalc.cartSummary.subtotal
    : subtotal;
  const displayDiscount = cartCalc.cartSummary
    ? cartCalc.cartSummary.discount
    : 0;
  const displayShipping = cartCalc.cartSummary
    ? cartCalc.cartSummary.shippingCost
    : null;
  const displayTotal = cartCalc.cartSummary ? cartCalc.cartSummary.total : null;
  const isSavingNewAddress =
    isAuthenticated &&
    checkoutData.selectedAddressId === "new" &&
    checkoutData.saveNewAddress;
  const activeAddressLimits = isSavingNewAddress
    ? ADDRESS_FIELD_LIMITS
    : ORDER_SHIPPING_LIMITS;

  const cartLimitError = useMemo(
    () => (items.length > 0 ? validateCheckoutCartLimits(items) : null),
    [items],
  );

  const handleCartItemsUnavailable = useCallback(
    (message: string, unavailable: CartUnavailableItem[]) => {
      setUnavailableNotice({
        message: message || "Sepetinizdeki bazı ürünler artık satın alınamıyor.",
        items: unavailable,
      });
    },
    [],
  );

  const handleOrderSuccess = useCallback(
    (nextOrderNumber: string, nextReservationExpiresAt: string | null) => {
      setOrderNumber(nextOrderNumber);
      setOrderReservationExpiresAt(nextReservationExpiresAt);
      setStep("success");
    },
    [],
  );

  const { loading, redirecting, handleSubmit } = useCheckoutSubmit({
    isGuest,
    items,
    coupon,
    form,
    displayTotal,
    currentCartSignature,
    isSavingNewAddress,
    newAddressTitle: checkoutData.newAddressTitle,
    cardPaymentEnabled: checkoutData.cardPaymentEnabled,
    isStoreOrdersBlocked: legal.isStoreOrdersBlocked,
    hasInvalidCoupon: cartCalc.hasInvalidCoupon,
    legalAccepted: legal.legalAccepted,
    effectiveLegalVersion: legal.effectiveLegalVersion,
    turnstileRequired: turnstile.turnstileRequired,
    turnstileToken: turnstile.turnstileToken,
    resetTurnstile: turnstile.resetTurnstile,
    getOrCreateIdempotencyKey,
    resetIdempotencyKey,
    clearCart,
    refreshCartCalculation: cartCalc.refreshCartCalculation,
    refreshCompanyInfo: legal.refreshCompanyInfo,
    setPendingCardOrder: pending.setPendingCardOrder,
    setError,
    setValidationErrors,
    onUnavailableCart: handleCartItemsUnavailable,
    onStoreOrdersBlocked: legal.handleStoreOrdersBlocked,
    onLegalVersionChanged: legal.handleLegalVersionChanged,
    onGuestAccountExists: setGuestAccountExists,
    onOrderSuccess: handleOrderSuccess,
  });

  const handleContinueAsGuest = useCallback(() => {
    const input = firstNameInputRef.current;
    if (!input) return;
    input.scrollIntoView({ behavior: "smooth", block: "center" });
    input.focus();
  }, []);

  const handleRetryCardPayment = async () => {
    if (!pending.pendingCardOrder) return;
    setError(null);
    await retryPayment(
      pending.pendingCardOrder.id,
      (message) => {
        setError(message);
      },
      { onSessionExpired: pending.markPendingSessionExpired },
    );
  };

  const activeUnavailableItems = unavailableNotice?.items.length
    ? unavailableNotice.items
    : cartCalc.unavailableItems;
  const activeUnavailableMessage =
    unavailableNotice?.message ||
    (cartCalc.hasUnavailableItems
      ? "Sepetinizdeki bazı ürünler artık satın alınamıyor."
      : null);
  const isCartUnavailable =
    Boolean(unavailableNotice) || cartCalc.hasUnavailableItems;

  const hasCartItems = items.length > 0;
  const isPendingSameCart =
    !pending.pendingCardOrder?.cartSignature ||
    pending.pendingCardOrder.cartSignature === currentCartSignature;
  const showPendingPanel =
    !checkoutData.isPageLoading &&
    hydrated &&
    Boolean(pending.pendingCardOrder) &&
    step !== "success" &&
    (pending.pendingCardOrder?.checkError
      ? !pending.dismissedCheckError
      : !hasCartItems || isPendingSameCart);
  const showPendingBanner =
    !checkoutData.isPageLoading &&
    hydrated &&
    Boolean(pending.pendingCardOrder) &&
    step !== "success" &&
    !showPendingPanel;

  useEffect(() => {
    const justClosedPendingPanel =
      wasShowingPendingPanelRef.current && !showPendingPanel;
    const justClearedPendingBanner =
      wasShowingPendingBannerRef.current &&
      !showPendingBanner &&
      !showPendingPanel;

    wasShowingPendingPanelRef.current = showPendingPanel;
    wasShowingPendingBannerRef.current = showPendingBanner;

    if (
      (justClosedPendingPanel || justClearedPendingBanner) &&
      step !== "success"
    ) {
      const frameId = window.requestAnimationFrame(() => {
        checkoutHeadingRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(frameId);
    }
  }, [showPendingPanel, showPendingBanner, step]);

  if (authStatus === "loading" && connectionError) {
    return (
      <ProtectedRouteConnectionError
        isRetrying={isRetryingSession}
        onRetry={retrySessionCheck}
      />
    );
  }

  if (checkoutData.isPageLoading || !hydrated || authStatus === "loading") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-stone-50 font-sans text-stone-900">
        <Loader2 className="mb-4 h-10 w-10 animate-spin text-amber-600" />
        <p className="text-stone-500">Bilgileriniz yükleniyor...</p>
      </div>
    );
  }

  const pendingDialog = (
    <CheckoutPendingDialog
      pendingOrder={pending.pendingCardOrder}
      isGuest={isGuest}
      cancelDialogOpen={pending.cancelDialogOpen}
      dismissGuestDialogOpen={pending.dismissGuestDialogOpen}
      isCancelling={pending.isCancelling}
      cancelError={pending.cancelError}
      onCancelDialogOpenChange={pending.handleCancelDialogOpenChange}
      onConfirmCancel={() => void pending.confirmCancelPendingOrder()}
      onDismissGuestDialogOpenChange={pending.handleDismissGuestDialogOpenChange}
      onConfirmDismissGuest={pending.dismissGuestPendingOrder}
    />
  );

  if (pending.pendingCardOrder && showPendingPanel) {
    return (
      <div className="min-h-screen bg-stone-50 font-sans text-stone-900">
        <Header />
        <main
          id="main-content"
          tabIndex={-1}
          className="container mx-auto px-4 py-32 outline-none"
        >
          <PendingOrderPanel
            pendingOrder={pending.pendingCardOrder}
            isGuest={isGuest}
            error={error}
            retryingPayment={retryingPayment}
            redirectingRetryPayment={redirectingRetryPayment}
            isCancelling={pending.isCancelling}
            isRechecking={pending.isRechecking}
            onRetryPayment={handleRetryCardPayment}
            onCancelClick={pending.openCancelDialog}
            onRecheckStatus={() => void pending.recheckPendingOrder()}
            onIgnoreAndContinue={pending.ignorePendingCheckError}
            onDismissGuestPending={pending.openDismissGuestDialog}
          />
        </main>
        <Footer />
        {pendingDialog}
      </div>
    );
  }

  if (items.length === 0 && step !== "success") {
    return (
      <CheckoutEmptyState
        headingRef={checkoutHeadingRef}
        paidPreviousOrder={pending.paidPreviousOrder}
        isGuest={isGuest}
        onDismissPaidPreviousOrder={pending.dismissPaidPreviousOrder}
      />
    );
  }

  if (step === "success") {
    return (
      <div className="min-h-screen bg-stone-50 font-sans text-stone-900">
        <Header />
        <main
          id="main-content"
          tabIndex={-1}
          className="container mx-auto px-4 py-32 outline-none"
        >
          <CheckoutOrderSuccess
            orderNumber={orderNumber}
            reservationExpiresAt={orderReservationExpiresAt}
            isGuest={isGuest}
            accountExists={guestAccountExists}
          />
        </main>
        <Footer />
      </div>
    );
  }

  const isSubmitDisabled =
    loading ||
    redirecting ||
    cartCalc.isCalculatingCart ||
    Boolean(cartCalc.calculationError) ||
    Boolean(cartLimitError) ||
    isCartUnavailable ||
    cartCalc.hasInvalidCoupon ||
    legal.isStoreOrdersBlocked ||
    !legal.legalAccepted ||
    !legal.effectiveLegalVersion ||
    (turnstile.turnstileRequired && !turnstile.turnstileToken);

  return (
    <div className="min-h-screen bg-stone-50 font-sans text-stone-900">
      <Header />
      <main
        id="main-content"
        tabIndex={-1}
        className="container mx-auto px-4 py-24 outline-none md:px-8 md:py-32"
      >
        <div className="mb-8">
          <Link
            href="/sepet"
            className="inline-flex min-h-[44px] items-center gap-2 text-stone-500 transition-colors hover:text-stone-900"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Sepete Dön</span>
          </Link>
        </div>

        <h1
          ref={checkoutHeadingRef}
          tabIndex={-1}
          className="mb-8 font-serif text-3xl font-bold focus:outline-none md:text-4xl"
        >
          Ödeme
        </h1>

        {isGuest && (
          <CheckoutModeSelector onContinueAsGuest={handleContinueAsGuest} />
        )}

        {pending.paidPreviousOrder && (
          <PaidPreviousOrderBanner
            notice={pending.paidPreviousOrder}
            hasCartItems={hasCartItems}
            isGuest={isGuest}
            onDismiss={pending.dismissPaidPreviousOrder}
          />
        )}

        {showPendingBanner && pending.pendingCardOrder && (
          <PendingOrderBanner
            pendingOrder={pending.pendingCardOrder}
            isGuest={isGuest}
            retryingPayment={retryingPayment}
            redirectingRetryPayment={redirectingRetryPayment}
            isCancelling={pending.isCancelling}
            isRechecking={pending.isRechecking}
            onRetryPayment={handleRetryCardPayment}
            onCancelClick={pending.openCancelDialog}
            onRecheckStatus={() => void pending.recheckPendingOrder()}
            onDismissGuestPending={pending.openDismissGuestDialog}
          />
        )}

        <CheckoutAlerts
          storeOrdersBlockedNotice={legal.storeOrdersBlockedNotice}
          cartLimitError={cartLimitError}
          activeUnavailableMessage={activeUnavailableMessage}
          activeUnavailableItems={activeUnavailableItems}
          error={error}
        />

        <div className="flex flex-col gap-12 lg:flex-row">
          <CheckoutForm
            form={form}
            isGuest={isGuest}
            isAuthenticated={isAuthenticated}
            savedAddresses={checkoutData.savedAddresses}
            selectedAddressId={checkoutData.selectedAddressId}
            saveNewAddress={checkoutData.saveNewAddress}
            newAddressTitle={checkoutData.newAddressTitle}
            activeAddressLimits={activeAddressLimits}
            cardPaymentEnabled={checkoutData.cardPaymentEnabled}
            validationErrors={validationErrors}
            firstNameInputRef={firstNameInputRef}
            legalAccepted={legal.legalAccepted}
            legalResetNotice={legal.legalResetNotice}
            legalPreviewPayload={legal.legalPreviewPayload}
            effectiveLegalVersion={legal.effectiveLegalVersion}
            isStoreOrdersBlocked={legal.isStoreOrdersBlocked}
            turnstileRef={turnstile.turnstileRef}
            turnstileRequired={turnstile.turnstileRequired}
            turnstileToken={turnstile.turnstileToken}
            loading={loading}
            redirecting={redirecting}
            isCalculatingCart={cartCalc.isCalculatingCart}
            isSubmitDisabled={isSubmitDisabled}
            displayTotal={displayTotal}
            onSubmit={handleSubmit}
            onChange={handleChange}
            onAddressSelect={checkoutData.handleAddressSelect}
            onToggleSaveNewAddress={checkoutData.handleToggleSaveNewAddress}
            onNewAddressTitleChange={checkoutData.handleNewAddressTitleChange}
            onLegalAcceptedChange={legal.handleLegalAcceptedChange}
            onLegalVersionResolved={legal.setPreviewLegalVersion}
            onStoreOrdersBlocked={legal.handleStoreOrdersBlocked}
            onCartItemsUnavailable={handleCartItemsUnavailable}
            onTurnstileToken={turnstile.handleTurnstileToken}
            onTurnstileExpire={turnstile.handleTurnstileExpire}
            onTurnstileError={turnstile.handleTurnstileError}
          />

          <CheckoutOrderSummary
            items={items}
            coupon={coupon}
            cartSummary={cartCalc.cartSummary}
            displaySubtotal={displaySubtotal}
            displayDiscount={displayDiscount}
            displayShipping={displayShipping}
            displayTotal={displayTotal}
            isCalculatingCart={cartCalc.isCalculatingCart}
            calculationError={cartCalc.calculationError}
            invalidatedCouponNotice={cartCalc.invalidatedCouponNotice}
            getLinePricing={cartCalc.getLinePricing}
            onRefreshCalculation={cartCalc.refreshCartCalculation}
            onRemoveCoupon={() => applyCoupon(null)}
          />
        </div>
      </main>
      <Footer />
      {pendingDialog}
    </div>
  );
}
