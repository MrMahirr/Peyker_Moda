"use client";

import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import { isApiError, storeApi } from "@/lib/api";
import { clearAuthSession, redirectToLogin } from "@/lib/api/authStorage";
import {
  readPendingPaymentOrderId,
  writePendingPaymentOrderId,
} from "@/lib/cart/storage";

export type RetryPaymentSource = "checkout" | "profile" | "result";

export interface UseRetryPaymentOptions {
  source: RetryPaymentSource;
}

export function useRetryPayment({ source }: UseRetryPaymentOptions) {
  const [retryingOrderId, setRetryingOrderId] = useState<string | null>(null);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlightRef = useRef(false);
  const redirectingRef = useRef(false);

  const retryPayment = useCallback(
    async (orderId: string, onError?: (message: string) => void) => {
      if (!orderId || inFlightRef.current || redirectingRef.current) return;

      inFlightRef.current = true;
      setRetryingOrderId(orderId);
      setError(null);

      try {
        if (source === "checkout") {
          writePendingPaymentOrderId(orderId);
        }

        const paymentInit = await storeApi.initializePayment({ orderId });
        if (!paymentInit.paymentPageUrl) {
          throw new Error("Ödeme sayfası adresi alınamadı.");
        }

        if (
          source === "result" &&
          readPendingPaymentOrderId() === orderId
        ) {
          writePendingPaymentOrderId(orderId);
        }

        redirectingRef.current = true;
        setIsRedirecting(true);
        window.location.assign(paymentInit.paymentPageUrl);
      } catch (err: unknown) {
        if (isApiError(err) && err.status === 401) {
          redirectingRef.current = true;
          setIsRedirecting(true);
          clearAuthSession();
          redirectToLogin();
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
          setRetryingOrderId(null);
        }
      }
    },
    [source],
  );

  return {
    retryPayment,
    isRetrying: retryingOrderId !== null || isRedirecting,
    isRedirecting,
    retryingOrderId,
    error,
  };
}
