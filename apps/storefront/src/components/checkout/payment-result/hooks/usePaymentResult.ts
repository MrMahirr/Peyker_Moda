"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { isApiError, storeApi, type PaymentStatusInfo } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { isGuestStatus } from "@/lib/auth/guest";
import { useCart } from "@/lib/CartContext";
import {
  clearPendingPaymentOrderId,
  readPendingPaymentOrder,
} from "@/lib/cart/storage";
import {
  clearGuestAccountExistsNotice,
  clearPaymentSessionToken,
  getPaymentSessionToken,
  hasGuestAccountExistsNotice,
  hasPaymentPaidMarker,
  setPaymentPaidMarker,
} from "@/lib/payment/paymentSession";
import { MAX_POLL_ATTEMPTS, POLL_INTERVAL_MS } from "../constants";
import type {
  PaymentResultHookState,
  PaymentResultViewState,
} from "../types";

export function usePaymentResult(
  orderId: string | null,
): PaymentResultHookState {
  const {
    status: authStatus,
    connectionError,
    retrySessionCheck,
  } = useAuth();
  const { clearCart } = useCart();
  const [viewState, setViewState] =
    useState<PaymentResultViewState>("loading");
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatusInfo | null>(
    null,
  );
  const [pollAttempt, setPollAttempt] = useState(0);
  const [isNotFound, setIsNotFound] = useState(false);
  const [usedGuestTokenFallback, setUsedGuestTokenFallback] = useState(false);
  const [showGuestAccountNotice, setShowGuestAccountNotice] = useState(false);
  const [checkNonce, setCheckNonce] = useState(0);

  const clearedOrderIdRef = useRef<string | null>(null);
  const normalizedOrderId = orderId?.trim() || null;
  const isGuest = isGuestStatus(authStatus);

  const recheckStatus = useCallback(() => {
    setIsNotFound(false);
    setUsedGuestTokenFallback(false);
    setPollAttempt(0);
    setViewState("loading");
    setCheckNonce((prev) => prev + 1);
    if (authStatus === "loading" && connectionError) {
      void retrySessionCheck();
    }
  }, [authStatus, connectionError, retrySessionCheck]);

  useEffect(() => {
    if (!normalizedOrderId || authStatus === "loading") {
      return;
    }

    let cancelled = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    const isGuestSession = isGuestStatus(authStatus);
    let useGuestTokenForRun = isGuestSession;
    let hasAttemptedGuestFallback = false;

    const applyStatus = (status: PaymentStatusInfo, attempt: number) => {
      setPaymentStatus(status);
      setPollAttempt(attempt);
      setIsNotFound(false);

      switch (status.paymentState) {
        case "PAID": {
          setPaymentPaidMarker(status.orderId);
          if (status.orderId !== normalizedOrderId) {
            setPaymentPaidMarker(normalizedOrderId);
          }

          if (clearedOrderIdRef.current !== status.orderId) {
            clearedOrderIdRef.current = status.orderId;
            const storedPending = readPendingPaymentOrder();
            if (storedPending && storedPending.orderId === status.orderId) {
              // Pending kaydını yalnız checkout yazar (takip akışı yazmaz); bu
              // siparişin sepeti ödendiği için HEAD davranışıyla aynı şekilde temizlenir.
              if (storedPending.source === "checkout") {
                clearCart();
              }
              clearPendingPaymentOrderId();
            }
            clearPaymentSessionToken(status.orderId);
            clearGuestAccountExistsNotice(status.orderId);
          }
          setViewState("paid");
          return;
        }
        case "FAILED": {
          if (!status.canRetryPayment) {
            clearPaymentSessionToken(status.orderId);
          }
          setViewState("failed");
          return;
        }
        case "CANCELLED": {
          clearPaymentSessionToken(status.orderId);
          clearGuestAccountExistsNotice(status.orderId);
          setViewState("cancelled");
          return;
        }
        case "PENDING":
        default: {
          if (attempt >= MAX_POLL_ATTEMPTS) {
            setViewState("pending_timeout");
            return;
          }
          setViewState("pending");
          timeoutId = setTimeout(() => {
            void verifyPayment(attempt + 1);
          }, POLL_INTERVAL_MS);
        }
      }
    };

    const showNotFoundOrPaidFallback = () => {
      if (hasPaymentPaidMarker(normalizedOrderId)) {
        setPaymentStatus(null);
        setIsNotFound(false);
        setViewState("paid");
        return;
      }
      setPaymentStatus(null);
      setIsNotFound(true);
      setViewState("error");
    };

    const verifyPayment = async (attempt: number) => {
      await Promise.resolve();
      if (cancelled) return;

      let guestToken: string | null = null;
      if (useGuestTokenForRun) {
        if (isGuestSession && hasGuestAccountExistsNotice(normalizedOrderId)) {
          setShowGuestAccountNotice(true);
        }

        guestToken = getPaymentSessionToken(normalizedOrderId);
        if (!guestToken) {
          if (hasPaymentPaidMarker(normalizedOrderId)) {
            setPaymentStatus(null);
            setIsNotFound(false);
            setViewState("paid");
            return;
          }
          setPaymentStatus(null);
          if (isGuestSession) {
            setViewState("guest_lookup_required");
          } else {
            setIsNotFound(true);
            setViewState("error");
          }
          return;
        }
      }

      try {
        const status = await storeApi.getPaymentStatus(
          normalizedOrderId,
          useGuestTokenForRun
            ? { paymentSessionToken: guestToken, isGuest: true }
            : undefined,
        );
        if (cancelled) return;

        if (!status) {
          setPaymentStatus(null);
          if (useGuestTokenForRun) {
            clearPaymentSessionToken(normalizedOrderId);
            if (hasPaymentPaidMarker(normalizedOrderId)) {
              setViewState("paid");
              return;
            }
            if (isGuestSession) {
              setViewState("guest_session_expired");
            } else {
              setIsNotFound(true);
              setViewState("error");
            }
          } else {
            setViewState("unauthenticated");
          }
          return;
        }

        applyStatus(status, attempt);
      } catch (err: unknown) {
        if (cancelled) return;

        if (isApiError(err) && (err.status === 404 || err.status === 403)) {
          // Misafir siparişi verdikten sonra aynı sekmede giriş yapılmışsa,
          // geçerli bir misafir ödeme oturumu belirteci varsa X-Payment-Session ile bir kez dene.
          if (!useGuestTokenForRun && !hasAttemptedGuestFallback) {
            hasAttemptedGuestFallback = true;
            const fallbackGuestToken =
              getPaymentSessionToken(normalizedOrderId);
            if (fallbackGuestToken) {
              useGuestTokenForRun = true;
              setUsedGuestTokenFallback(true);
              try {
                const fallbackStatus = await storeApi.getPaymentStatus(
                  normalizedOrderId,
                  { paymentSessionToken: fallbackGuestToken, isGuest: true },
                );
                if (cancelled) return;
                if (fallbackStatus) {
                  applyStatus(fallbackStatus, attempt);
                  return;
                }
                clearPaymentSessionToken(normalizedOrderId);
              } catch {
                if (cancelled) return;
              }
            }
          }

          showNotFoundOrPaidFallback();
          return;
        }

        if (attempt < MAX_POLL_ATTEMPTS) {
          timeoutId = setTimeout(() => {
            void verifyPayment(attempt + 1);
          }, POLL_INTERVAL_MS);
          return;
        }

        setViewState("error");
      }
    };

    void verifyPayment(1);

    return () => {
      cancelled = true;
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    };
  }, [authStatus, normalizedOrderId, clearCart, checkNonce]);

  const resolvedViewState: PaymentResultViewState = normalizedOrderId
    ? authStatus === "loading"
      ? connectionError
        ? "error"
        : "loading"
      : viewState
    : "missing_order";

  return {
    viewState: resolvedViewState,
    paymentStatus: normalizedOrderId ? paymentStatus : null,
    pollAttempt,
    maxPollAttempts: MAX_POLL_ATTEMPTS,
    isNotFound,
    isGuest,
    usedGuestTokenFallback,
    showGuestAccountNotice: isGuest && showGuestAccountNotice,
    recheckStatus,
  };
}
