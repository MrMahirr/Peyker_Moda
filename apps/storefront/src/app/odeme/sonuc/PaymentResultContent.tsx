"use client";

import { useSearchParams } from "next/navigation";
import Footer from "@/components/layout/Footer";
import Header from "@/components/layout/Header";
import {
  PaymentResultCard,
  usePaymentResult,
} from "@/components/checkout/payment-result";
import { useRetryPayment } from "@/hooks/useRetryPayment";
import { getPaymentSessionToken } from "@/lib/payment/paymentSession";

export default function PaymentResultContent() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get("orderId");
  const statusHint = searchParams.get("status");

  const {
    viewState,
    paymentStatus,
    pollAttempt,
    maxPollAttempts,
    isNotFound,
    isGuest,
    usedGuestTokenFallback,
    showGuestAccountNotice,
    recheckStatus,
  } = usePaymentResult(orderId);

  const { retryPayment, isRetrying } = useRetryPayment({ source: "result" });

  const loginHref = orderId
    ? `/giris?returnUrl=${encodeURIComponent(`/odeme/sonuc?orderId=${orderId}`)}`
    : "/giris?returnUrl=/profil?tab=orders";

  const handleRetryPayment = () => {
    const targetOrderId = paymentStatus?.orderId || orderId;
    if (!targetOrderId) return;
    void retryPayment(targetOrderId, undefined, {
      paymentSessionToken: usedGuestTokenFallback
        ? getPaymentSessionToken(targetOrderId)
        : undefined,
      onSessionExpired: recheckStatus,
    });
  };

  return (
    <div className="min-h-screen bg-stone-50 font-sans text-stone-900">
      <Header />
      <main
        id="main-content"
        tabIndex={-1}
        className="container mx-auto flex min-h-[65vh] items-center justify-center px-4 py-28 outline-none sm:py-32"
      >
        <PaymentResultCard
          viewState={viewState}
          statusHint={statusHint}
          paymentStatus={paymentStatus}
          pollAttempt={pollAttempt}
          maxPollAttempts={maxPollAttempts}
          isNotFound={isNotFound}
          isRetryingPayment={isRetrying}
          isGuest={isGuest}
          showGuestAccountNotice={showGuestAccountNotice}
          loginHref={loginHref}
          onRetryPayment={handleRetryPayment}
          onRecheckStatus={recheckStatus}
        />
      </main>
      <Footer />
    </div>
  );
}
