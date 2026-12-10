"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  readPaymentFrameUrl,
  readPaymentFrameSavedAt,
  subscribePaymentFrameUrl,
} from "@/lib/payment/startPaymentPresentation";

export function usePaymentFrameUrl(orderId: string | null): string | null {
  const subscribe = useCallback(
    (onChange: () => void) => subscribePaymentFrameUrl(onChange),
    [],
  );
  const getSnapshot = useCallback(
    () => (orderId ? readPaymentFrameUrl(orderId) : null),
    [orderId],
  );
  const getServerSnapshot = useCallback(() => "", []);

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function usePaymentFrameSavedAt(orderId: string | null): number | null {
  const subscribe = useCallback(
    (onChange: () => void) => subscribePaymentFrameUrl(onChange),
    [],
  );
  const getSnapshot = useCallback(
    () => (orderId ? readPaymentFrameSavedAt(orderId) : null),
    [orderId],
  );
  const getServerSnapshot = useCallback(() => null, []);

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
