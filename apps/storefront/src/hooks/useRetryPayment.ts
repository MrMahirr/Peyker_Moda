"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { isApiError, storeApi } from "@/lib/api";
import { PAYMENT_SESSION_EXPIRED_MESSAGE } from "@/lib/api/checkoutService";
import {
  useAuth,
  type CustomerAuthStatus,
} from "@/lib/auth/AuthProvider";
import { isGuestStatus } from "@/lib/auth/guest";
import { redirectToLogin } from "@/lib/auth/navigation";
import {
  readPendingPaymentOrder,
  writePendingPaymentOrderId,
} from "@/lib/cart/storage";
import { clearPaymentSessionToken } from "@/lib/payment/paymentSession";
import { startPaymentPresentation } from "@/lib/payment/startPaymentPresentation";

export type RetryPaymentSource = "checkout" | "profile" | "result" | "track";

export interface UseRetryPaymentOptions {
  source: RetryPaymentSource;
}

export interface RetryPaymentCallOptions {
  paymentSessionToken?: string | null;
  onSessionExpired?: () => void;
}

export function useRetryPayment({ source }: UseRetryPaymentOptions) {
  const { status: authStatus } = useAuth();
  const isGuest = isGuestStatus(authStatus);

  const [retryingOrderId, setRetryingOrderId] = useState<string | null>(null);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const inFlightRef = useRef(false);
  const redirectingRef = useRef(false);
  const isMountedRef = useRef(true);
  const authStatusRef = useRef<CustomerAuthStatus>(authStatus);
  const authResolversRef = useRef<Array<(status: CustomerAuthStatus) => void>>(
    [],
  );

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      authResolversRef.current = [];
    };
  }, []);

  useEffect(() => {
    authStatusRef.current = authStatus;
    if (authStatus !== "loading" && authResolversRef.current.length > 0) {
      const resolvers = authResolversRef.current;
      authResolversRef.current = [];
      for (const resolve of resolvers) {
        resolve(authStatus);
      }
    }
  }, [authStatus]);

  const waitForResolvedAuthStatus =
    useCallback((): Promise<CustomerAuthStatus> => {
      if (authStatusRef.current !== "loading") {
        return Promise.resolve(authStatusRef.current);
      }
      return new Promise((resolve) => {
        authResolversRef.current.push(resolve);
      });
    }, []);

  const resetSessionExpired = useCallback(() => {
    setSessionExpired(false);
  }, []);

  const retryPayment = useCallback(
    async (
      orderId: string,
      onError?: (message: string) => void,
      options?: RetryPaymentCallOptions,
    ) => {
      if (!orderId || inFlightRef.current || redirectingRef.current) return;

      inFlightRef.current = true;
      setRetryingOrderId(orderId);
      setError(null);
      setSessionExpired(false);

      let resolvedIsGuest = isGuest;
      try {
        const resolvedAuthStatus = await waitForResolvedAuthStatus();
        if (!isMountedRef.current) return;
        resolvedIsGuest = isGuestStatus(resolvedAuthStatus);

        if (source === "checkout") {
          writePendingPaymentOrderId(orderId, undefined, "checkout");
        }

        const paymentInit = await storeApi.initializePayment({
          orderId,
          isGuest: resolvedIsGuest,
          paymentSessionToken: options?.paymentSessionToken,
        });
        if (source === "result") {
          const existingPending = readPendingPaymentOrder();
          if (
            existingPending &&
            existingPending.orderId === orderId &&
            existingPending.source === "checkout"
          ) {
            writePendingPaymentOrderId(
              orderId,
              existingPending.cartSignature,
              "checkout",
            );
          }
        }

        redirectingRef.current = true;
        setIsRedirecting(true);
        startPaymentPresentation(orderId, paymentInit.presentation);
      } catch (err: unknown) {
        if (!isMountedRef.current) return;
        redirectingRef.current = false;
        setIsRedirecting(false);

        if (isApiError(err) && err.status === 401) {
          if (resolvedIsGuest || Boolean(options?.paymentSessionToken)) {
            clearPaymentSessionToken(orderId);
            const expiredMessage =
              err.message || PAYMENT_SESSION_EXPIRED_MESSAGE;
            setSessionExpired(true);
            setError(expiredMessage);
            options?.onSessionExpired?.();
            onError?.(expiredMessage);
            toast.error(expiredMessage);
            return;
          }

          redirectingRef.current = true;
          setIsRedirecting(true);
          redirectToLogin(source === "checkout" ? "/odeme" : undefined);
          return;
        }

        const message =
          err instanceof Error && err.message
            ? err.message
            : "Ödeme sayfası başlatılamadı. Lütfen daha sonra tekrar deneyiniz.";

        setError(message);
        onError?.(message);
        toast.error(message);
      } finally {
        if (!redirectingRef.current) {
          inFlightRef.current = false;
          if (isMountedRef.current) {
            setRetryingOrderId(null);
          }
        }
      }
    },
    [isGuest, source, waitForResolvedAuthStatus],
  );

  return {
    retryPayment,
    isRetrying: retryingOrderId !== null || isRedirecting,
    isRedirecting,
    retryingOrderId,
    error,
    sessionExpired,
    resetSessionExpired,
  };
}
