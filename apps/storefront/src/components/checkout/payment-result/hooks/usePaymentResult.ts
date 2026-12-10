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
import { clearPaymentFrameUrl } from "@/lib/payment/startPaymentPresentation";
import { MAX_POLL_ATTEMPTS, POLL_INTERVAL_MS } from "../constants";
import type {
  PaymentResultHookState,
  PaymentResultViewState,
} from "../types";

export function usePaymentResult(
  orderId: string | null,
  options: {
    intervalMs?: number;
    continuePolling?: boolean;
    pauseWhenHidden?: boolean;
    applyTerminalSideEffects?: boolean;
  } = {},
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
  const pollIntervalMs = options.intervalMs ?? POLL_INTERVAL_MS;
  const continuePolling = options.continuePolling ?? false;
  const pauseWhenHidden = options.pauseWhenHidden ?? false;
  const applyTerminalSideEffects = options.applyTerminalSideEffects ?? true;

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
    let waitingForVisibleTab = false;
    let nextScheduledAttempt = 1;
    const isGuestSession = isGuestStatus(authStatus);
    let useGuestTokenForRun = isGuestSession;
    let hasAttemptedGuestFallback = false;

    const scheduleVerify = (attempt: number) => {
      nextScheduledAttempt = attempt;
      timeoutId = setTimeout(() => {
        if (cancelled) return;
        if (pauseWhenHidden && document.hidden) {
          waitingForVisibleTab = true;
          return;
        }
        void verifyPayment(attempt);
      }, pollIntervalMs);
    };

    const handleVisibilityChange = () => {
      if (!document.hidden && waitingForVisibleTab && !cancelled) {
        waitingForVisibleTab = false;
        void verifyPayment(nextScheduledAttempt);
      }
    };
    if (pauseWhenHidden) {
      document.addEventListener("visibilitychange", handleVisibilityChange);
    }

    const applyStatus = (status: PaymentStatusInfo, attempt: number) => {
      setPaymentStatus(status);
      setPollAttempt(attempt);
      setIsNotFound(false);

      switch (status.paymentState) {
        case "PAID": {
          if (applyTerminalSideEffects) {
            setPaymentPaidMarker(status.orderId);
            if (status.orderId !== normalizedOrderId) {
              setPaymentPaidMarker(normalizedOrderId);
            }
          }

          if (applyTerminalSideEffects && clearedOrderIdRef.current !== status.orderId) {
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
            clearPaymentFrameUrl(status.orderId);
            if (status.orderId !== normalizedOrderId) {
              clearPaymentFrameUrl(normalizedOrderId);
            }
          }
          setViewState("paid");
          return;
        }
        case "FAILED": {
          if (applyTerminalSideEffects && !status.canRetryPayment) {
            clearPaymentSessionToken(status.orderId);
            clearPaymentFrameUrl(status.orderId);
            if (status.orderId !== normalizedOrderId) {
              clearPaymentFrameUrl(normalizedOrderId);
            }
          }
          setViewState("failed");
          return;
        }
        case "CANCELLED": {
          if (applyTerminalSideEffects) {
            clearPaymentSessionToken(status.orderId);
            clearGuestAccountExistsNotice(status.orderId);
            clearPaymentFrameUrl(status.orderId);
            if (status.orderId !== normalizedOrderId) {
              clearPaymentFrameUrl(normalizedOrderId);
            }
          }
          setViewState("cancelled");
          return;
        }
        case "PENDING":
        default: {
          if (attempt >= MAX_POLL_ATTEMPTS && !continuePolling) {
            setViewState("pending_timeout");
            return;
          }
          setViewState(attempt >= MAX_POLL_ATTEMPTS ? "pending_timeout" : "pending");
          scheduleVerify(attempt >= MAX_POLL_ATTEMPTS ? attempt : attempt + 1);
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
            if (applyTerminalSideEffects) clearPaymentSessionToken(normalizedOrderId);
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
                if (applyTerminalSideEffects) clearPaymentSessionToken(normalizedOrderId);
              } catch {
                if (cancelled) return;
              }
            }
          }

          showNotFoundOrPaidFallback();
          return;
        }

        if (attempt < MAX_POLL_ATTEMPTS || continuePolling) {
          scheduleVerify(
            continuePolling && attempt >= MAX_POLL_ATTEMPTS
              ? attempt
              : attempt + 1,
          );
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
      if (pauseWhenHidden) {
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      }
    };
  }, [
    authStatus,
    normalizedOrderId,
    clearCart,
    checkNonce,
    continuePolling,
    pollIntervalMs,
    pauseWhenHidden,
    applyTerminalSideEffects,
  ]);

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
