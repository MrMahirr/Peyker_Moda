"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import { AlertCircle, Loader2, ShieldCheck } from "lucide-react";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { OrderTrackingRequestForm } from "@/components/order-tracking/OrderTrackingRequestForm";
import { OrderTrackingVerifyForm } from "@/components/order-tracking/OrderTrackingVerifyForm";
import { TrackedOrderResultCard } from "@/components/order-tracking/TrackedOrderResultCard";
import { useOrderTracking } from "@/components/order-tracking/hooks/useOrderTracking";
import { ProtectedRouteConnectionError } from "@/components/shared/protected-route/ProtectedRouteConnectionError";
import { useAuth } from "@/lib/auth/AuthProvider";
import { isGuestStatus } from "@/lib/auth/guest";

const alertVariants: Variants = {
  hidden: { opacity: 0, y: -8 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.25 } },
};

export default function OrderTrackingPage() {
  const router = useRouter();
  const shouldReduceMotion = useReducedMotion();
  const {
    status: authStatus,
    connectionError,
    isRetryingSession,
    retrySessionCheck,
  } = useAuth();

  const {
    step,
    orderNumber,
    email,
    code,
    otpResetNonce,
    requestFocusNonce,
    requestTurnstileToken,
    resendTurnstileToken,
    requestTurnstileRef,
    resendTurnstileRef,
    turnstileRequired,
    resendCountdown,
    isRequesting,
    isResending,
    isVerifying,
    error,
    fieldErrors,
    statusMessage,
    order,
    handleOrderNumberChange,
    handleEmailChange,
    handleCodeChange,
    handleRequestTurnstileToken,
    handleResendTurnstileToken,
    submitRequestCode,
    resendCode,
    submitVerifyCode,
    goBackToRequest,
    startNewLookup,
  } = useOrderTracking();

  useEffect(() => {
    if (authStatus === "authenticated") {
      router.replace("/profil?tab=orders");
    }
  }, [authStatus, router]);

  if (authStatus === "loading" && connectionError) {
    return (
      <ProtectedRouteConnectionError
        isRetrying={isRetryingSession}
        onRetry={retrySessionCheck}
      />
    );
  }

  if (!isGuestStatus(authStatus)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-50">
        <Loader2 className="h-8 w-8 animate-spin text-amber-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-50 font-sans text-stone-900">
      <Header />

      <main
        id="main-content"
        tabIndex={-1}
        className="container mx-auto px-4 py-24 outline-none md:px-8 md:py-32"
      >
        <div className="mx-auto max-w-2xl">
          <div className="mb-8 text-center">
            <p className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-amber-800">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>E-posta Doğrulamalı Takip</span>
            </p>
            <h1 className="mb-3 font-serif text-3xl font-bold text-stone-900 md:text-4xl">
              Sipariş Takibi
            </h1>
            <p className="text-sm leading-relaxed text-stone-500 sm:text-base">
              {order
                ? "Doğrulanan siparişinizin güncel durumunu aşağıda görebilirsiniz."
                : step === "request"
                  ? "Sipariş numaranız ve e-posta adresinizi girin; güvenli takip için 6 haneli tek kullanımlık doğrulama kodu gönderelim."
                  : "E-posta adresinize gönderilen 6 haneli doğrulama kodunu girerek sipariş detaylarınıza ulaşın."}
            </p>
          </div>

          {!order && (
            <ol
              aria-label="Sipariş takip adımları"
              className="mb-6 grid grid-cols-2 gap-3"
            >
              <li
                aria-current={step === "request" ? "step" : undefined}
                className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-semibold transition-colors sm:text-sm ${
                  step === "request"
                    ? "border-stone-900 bg-stone-900 text-white"
                    : "border-emerald-200 bg-emerald-50 text-emerald-800"
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs ${
                    step === "request"
                      ? "bg-amber-500 text-white"
                      : "bg-emerald-600 text-white"
                  }`}
                >
                  1
                </span>
                <span>Bilgiler & Kod İste</span>
              </li>
              <li
                aria-current={step === "verify" ? "step" : undefined}
                className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-semibold transition-colors sm:text-sm ${
                  step === "verify"
                    ? "border-stone-900 bg-stone-900 text-white"
                    : "border-stone-200 bg-white text-stone-500"
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs ${
                    step === "verify"
                      ? "bg-amber-500 text-white"
                      : "bg-stone-200 text-stone-500"
                  }`}
                >
                  2
                </span>
                <span>Kodu Doğrula</span>
              </li>
            </ol>
          )}

          {error && (
            <motion.div
              variants={shouldReduceMotion ? undefined : alertVariants}
              initial={shouldReduceMotion ? false : "hidden"}
              animate="visible"
              role="alert"
              className="mb-6 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-700"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                aria-hidden="true"
              />
              <span>{error}</span>
            </motion.div>
          )}

          {order ? (
            <TrackedOrderResultCard
              order={order}
              onStartNewLookup={startNewLookup}
              onRequestFreshCode={goBackToRequest}
            />
          ) : step === "request" ? (
            <OrderTrackingRequestForm
              orderNumber={orderNumber}
              email={email}
              isSubmitting={isRequesting}
              turnstileRequired={turnstileRequired}
              turnstileToken={requestTurnstileToken}
              turnstileRef={requestTurnstileRef}
              focusTrigger={requestFocusNonce}
              fieldErrors={fieldErrors}
              onOrderNumberChange={handleOrderNumberChange}
              onEmailChange={handleEmailChange}
              onTurnstileToken={handleRequestTurnstileToken}
              onSubmit={submitRequestCode}
            />
          ) : (
            <OrderTrackingVerifyForm
              orderNumber={orderNumber}
              email={email}
              code={code}
              otpResetNonce={otpResetNonce}
              statusMessage={statusMessage}
              resendCountdown={resendCountdown}
              isVerifying={isVerifying}
              isResending={isResending}
              turnstileRequired={turnstileRequired}
              resendTurnstileToken={resendTurnstileToken}
              resendTurnstileRef={resendTurnstileRef}
              fieldErrors={fieldErrors}
              onCodeChange={handleCodeChange}
              onResendTurnstileToken={handleResendTurnstileToken}
              onVerifySubmit={submitVerifyCode}
              onResendCode={() => void resendCode()}
              onChangeDetails={goBackToRequest}
            />
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
