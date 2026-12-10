"use client";

import { m, useReducedMotion } from "framer-motion";
import type { PaymentStatusInfo } from "@/lib/api";
import { formatPrice } from "@/lib/utils";
import { CheckoutGuestAccountNotice } from "../CheckoutGuestAccountNotice";
import {
  PAYMENT_RESULT_COPY,
  getPaymentResultDescription,
  paymentResultCardVariants,
  paymentResultContentVariants,
} from "./constants";
import { PaymentResultActions } from "./PaymentResultActions";
import { PaymentResultIcon } from "./PaymentResultIcon";
import { ResumePaymentFrameLink } from "./ResumePaymentFrameLink";
import type { PaymentResultViewState } from "./types";

interface PaymentResultCardProps {
  viewState: PaymentResultViewState;
  statusHint: string | null;
  paymentStatus: PaymentStatusInfo | null;
  pollAttempt: number;
  maxPollAttempts: number;
  isNotFound: boolean;
  isRetryingPayment: boolean;
  isGuest?: boolean;
  showGuestAccountNotice?: boolean;
  loginHref: string;
  onRetryPayment: () => void;
  onRecheckStatus: () => void;
}

const BADGE_STYLE_MAP: Record<PaymentResultViewState, string> = {
  loading: "border-amber-200 bg-amber-50 text-amber-800",
  pending: "border-amber-200 bg-amber-50 text-amber-800",
  pending_timeout: "border-amber-200 bg-amber-50 text-amber-900",
  paid: "border-emerald-200 bg-emerald-50 text-emerald-800",
  failed: "border-rose-200 bg-rose-50 text-rose-700",
  cancelled: "border-stone-200 bg-stone-100 text-stone-700",
  unauthenticated: "border-amber-200 bg-amber-50 text-amber-800",
  guest_lookup_required: "border-stone-200 bg-stone-100 text-stone-700",
  guest_session_expired: "border-amber-200 bg-amber-50 text-amber-900",
  missing_order: "border-stone-200 bg-stone-100 text-stone-700",
  error: "border-rose-200 bg-rose-50 text-rose-700",
};

export function PaymentResultCard({
  viewState,
  statusHint,
  paymentStatus,
  pollAttempt,
  maxPollAttempts,
  isNotFound,
  isRetryingPayment,
  isGuest = false,
  showGuestAccountNotice = false,
  loginHref,
  onRetryPayment,
  onRecheckStatus,
}: PaymentResultCardProps) {
  const shouldReduceMotion = useReducedMotion();
  const copy = PAYMENT_RESULT_COPY[viewState];
  const description = getPaymentResultDescription(
    viewState,
    statusHint,
    isGuest,
    isNotFound,
  );

  const showOrderNumber =
    Boolean(paymentStatus?.orderNumber) &&
    (viewState === "paid" ||
      viewState === "pending" ||
      viewState === "pending_timeout" ||
      viewState === "failed" ||
      viewState === "cancelled");

  const shouldRenderGuestAccountNotice =
    isGuest &&
    showGuestAccountNotice &&
    (viewState === "paid" ||
      viewState === "pending_timeout" ||
      viewState === "failed");

  return (
    <m.section
      variants={shouldReduceMotion ? undefined : paymentResultCardVariants}
      initial={shouldReduceMotion ? false : "hidden"}
      animate="visible"
      aria-live="polite"
      aria-atomic="true"
      className="w-full max-w-lg rounded-2xl border border-stone-200/80 bg-white p-8 text-center shadow-xl shadow-stone-900/5 sm:p-10"
    >
      <PaymentResultIcon viewState={viewState} />

      <m.div
        key={viewState}
        variants={shouldReduceMotion ? undefined : paymentResultContentVariants}
        initial={shouldReduceMotion ? false : "hidden"}
        animate="visible"
      >
        <span
          className={`mb-4 inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wider ${BADGE_STYLE_MAP[viewState]}`}
        >
          {copy.badgeLabel}
        </span>

        <h1 className="mb-3 font-serif text-2xl font-bold text-stone-900 sm:text-3xl">
          {copy.title}
        </h1>

        <p className="mb-6 text-base leading-relaxed text-stone-600">
          {description}
        </p>

        {viewState === "pending" && pollAttempt > 0 && (
          <p className="mb-6 text-xs font-medium text-stone-400">
            Doğrulama kontrolü ({pollAttempt}/{maxPollAttempts})
          </p>
        )}

        {showOrderNumber && paymentStatus && (
          <div className="mb-6 rounded-xl border border-stone-200 bg-stone-50 px-5 py-4 text-left">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-stone-500">
                  Sipariş Numarası
                </p>
                <p className="mt-1 font-mono text-xl font-bold tracking-wide text-stone-900">
                  {paymentStatus.orderNumber}
                </p>
              </div>
              {paymentStatus.totalAmount > 0 && (
                <div className="text-right">
                  <p className="text-xs font-medium uppercase tracking-wide text-stone-500">
                    Tutar
                  </p>
                  <p className="mt-1 text-lg font-semibold text-amber-700">
                    {formatPrice(paymentStatus.totalAmount)}
                  </p>
                </div>
              )}
            </div>

            {viewState === "failed" &&
              paymentStatus.canRetryPayment &&
              paymentStatus.reservationExpiresAt && (
                <p className="mt-3 border-t border-stone-200 pt-3 text-xs text-stone-600">
                  Ödeme için son tarih:{" "}
                  <span className="font-mono font-medium text-stone-900">
                    {new Date(
                      paymentStatus.reservationExpiresAt,
                    ).toLocaleString("tr-TR", {
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </p>
              )}
          </div>
        )}

        {shouldRenderGuestAccountNotice && (
          <CheckoutGuestAccountNotice className="mb-6" />
        )}
      </m.div>

      <PaymentResultActions
        viewState={viewState}
        canRetryPayment={Boolean(paymentStatus?.canRetryPayment)}
        isRetryingPayment={isRetryingPayment}
        isNotFound={isNotFound}
        isGuest={isGuest}
        loginHref={loginHref}
        onRetryPayment={onRetryPayment}
        onRecheckStatus={onRecheckStatus}
      />
      {(viewState === "pending" || viewState === "pending_timeout") &&
        paymentStatus?.paymentState === "PENDING" &&
        !paymentStatus.canRetryPayment && (
          <ResumePaymentFrameLink orderId={paymentStatus.orderId} />
        )}
    </m.section>
  );
}
