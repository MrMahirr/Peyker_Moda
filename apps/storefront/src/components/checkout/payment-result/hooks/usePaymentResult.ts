"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { isApiError, storeApi, type PaymentStatusInfo } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useCart } from "@/lib/CartContext";
import {
  clearPendingPaymentOrderId,
  readPendingPaymentOrderId,
} from "@/lib/cart/storage";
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
  const [checkNonce, setCheckNonce] = useState(0);

  const clearedOrderIdRef = useRef<string | null>(null);
  const normalizedOrderId = orderId?.trim() || null;

  const recheckStatus = useCallback(() => {
    setIsNotFound(false);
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

    const verifyPayment = async (attempt: number) => {
      await Promise.resolve();
      if (cancelled) return;

      if (authStatus !== "authenticated") {
        setPaymentStatus(null);
        setViewState("unauthenticated");
        return;
      }

      try {
        const status = await storeApi.getPaymentStatus(normalizedOrderId);
        if (cancelled) return;

        if (!status) {
          setPaymentStatus(null);
          setViewState("unauthenticated");
          return;
        }

        setPaymentStatus(status);
        setPollAttempt(attempt);
        setIsNotFound(false);

        switch (status.paymentState) {
          case "PAID": {
            if (clearedOrderIdRef.current !== status.orderId) {
              clearedOrderIdRef.current = status.orderId;
              if (readPendingPaymentOrderId() === status.orderId) {
                clearCart();
                clearPendingPaymentOrderId();
              }
            }
            setViewState("paid");
            return;
          }
          case "FAILED": {
            setViewState("failed");
            return;
          }
          case "CANCELLED": {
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
      } catch (err: unknown) {
        if (cancelled) return;

        if (isApiError(err) && err.status === 404) {
          setIsNotFound(true);
          setViewState("error");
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
    recheckStatus,
  };
}
