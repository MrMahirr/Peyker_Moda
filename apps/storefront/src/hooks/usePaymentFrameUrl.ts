"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  readPaymentFrameUrl,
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
