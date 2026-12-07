"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { isApiError, storeApi, type PaymentStatusInfo } from "@/lib/api";
import {
  clearPendingPaymentOrderId,
  type PendingPaymentOrderRecord,
} from "@/lib/cart/storage";
import type { PaidPreviousOrderNotice, PendingCardOrderState } from "../types";

const PENDING_CHECK_ERROR_MESSAGE =
  "Önceki siparişinizin ödeme durumu şu anda doğrulanamadı. Lütfen internet bağlantınızı kontrol edip tekrar deneyin.";

type PaymentStatusOutcome = "PAID" | "CANCELLED" | "EXPIRED" | "PENDING";

export type InitialPendingCheckOutcome =
  | PaymentStatusOutcome
  | "unauthorized"
  | "cleared"
  | "error";

interface UsePendingCheckoutOrderOptions {
  resetIdempotencyKey: () => void;
  onCheckoutError?: (message: string) => void;
  onClearCheckoutError?: () => void;
}

export function usePendingCheckoutOrder({
  resetIdempotencyKey,
  onCheckoutError,
  onClearCheckoutError,
}: UsePendingCheckoutOrderOptions) {
  const [pendingCardOrder, setPendingCardOrder] =
    useState<PendingCardOrderState | null>(null);
  const [paidPreviousOrder, setPaidPreviousOrder] =
    useState<PaidPreviousOrderNotice | null>(null);
  const [dismissedCheckError, setDismissedCheckError] = useState(false);
  const [isRechecking, setIsRechecking] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const onCheckoutErrorRef = useRef(onCheckoutError);
  const onClearCheckoutErrorRef = useRef(onClearCheckoutError);

  useEffect(() => {
    onCheckoutErrorRef.current = onCheckoutError;
  }, [onCheckoutError]);

  useEffect(() => {
    onClearCheckoutErrorRef.current = onClearCheckoutError;
  }, [onClearCheckoutError]);

  const applyPaymentStatus = useCallback(
    (
      paymentStatus: PaymentStatusInfo,
      cartSignature: string | null,
      options: { recoveredFromSession: boolean },
    ): PaymentStatusOutcome => {
      if (paymentStatus.paymentState === "PAID") {
        // Do NOT call clearCart() — the payment result page already clears the cart,
        // and the customer may have started a new cart since then.
        resetIdempotencyKey();
        clearPendingPaymentOrderId();
        setPendingCardOrder(null);
        setDismissedCheckError(false);
        setCancelDialogOpen(false);
        setCancelError(null);
        setPaidPreviousOrder({
          orderId: paymentStatus.orderId,
          orderNumber: paymentStatus.orderNumber,
        });
        toast.success("Önceki siparişinizin ödemesi tamamlanmış.");
        return "PAID";
      }

      if (paymentStatus.paymentState === "CANCELLED") {
        clearPendingPaymentOrderId();
        resetIdempotencyKey();
        setPendingCardOrder(null);
        setDismissedCheckError(false);
        setCancelDialogOpen(false);
        setCancelError(null);
        return "CANCELLED";
      }

      const reservationMs = paymentStatus.reservationExpiresAt
        ? new Date(paymentStatus.reservationExpiresAt).getTime()
        : Number.NaN;
      const isReservationExpired =
        !Number.isNaN(reservationMs) && reservationMs <= Date.now();

      if (
        !paymentStatus.canRetryPayment &&
        (paymentStatus.paymentState === "FAILED" || isReservationExpired)
      ) {
        clearPendingPaymentOrderId();
        resetIdempotencyKey();
        setPendingCardOrder(null);
        setDismissedCheckError(false);
        setCancelDialogOpen(false);
        setCancelError(null);
        return "EXPIRED";
      }

      setPendingCardOrder({
        id: paymentStatus.orderId,
        orderNumber: paymentStatus.orderNumber,
        reservationExpiresAt: paymentStatus.reservationExpiresAt ?? null,
        canRetryPayment: paymentStatus.canRetryPayment,
        recoveredFromSession: options.recoveredFromSession,
        cartSignature,
        checkError: null,
      });
      setDismissedCheckError(false);
      return "PENDING";
    },
    [resetIdempotencyKey],
  );

  const checkStoredPendingOrder = useCallback(
    async (
      storedPending: PendingPaymentOrderRecord,
      options: {
        isCancelled?: () => boolean;
        currentCartSignature?: string;
      } = {},
    ): Promise<InitialPendingCheckOutcome> => {
      try {
        const paymentStatus = await storeApi.getPaymentStatus(
          storedPending.orderId,
        );
        if (options.isCancelled?.()) return "cleared";

        if (!paymentStatus) {
          return "unauthorized";
        }

        const outcome = applyPaymentStatus(
          paymentStatus,
          storedPending.cartSignature,
          { recoveredFromSession: true },
        );

        if (outcome === "PENDING") {
          const isSameCart =
            !storedPending.cartSignature ||
            !options.currentCartSignature ||
            storedPending.cartSignature === options.currentCartSignature;
          if (isSameCart) {
            toast.info("Siparişiniz oluşturuldu, ödemeyi tamamlayın.");
          }
        }

        return outcome;
      } catch (pendingErr: unknown) {
        if (options.isCancelled?.()) return "cleared";

        if (
          isApiError(pendingErr) &&
          (pendingErr.status === 404 ||
            pendingErr.status === 403 ||
            pendingErr.status === 400)
        ) {
          clearPendingPaymentOrderId();
          setPendingCardOrder(null);
          return "cleared";
        }

        const errorMessage =
          isApiError(pendingErr) && pendingErr.message
            ? pendingErr.message
            : PENDING_CHECK_ERROR_MESSAGE;

        setPendingCardOrder({
          id: storedPending.orderId,
          orderNumber: "",
          reservationExpiresAt: null,
          canRetryPayment: true,
          recoveredFromSession: true,
          cartSignature: storedPending.cartSignature,
          checkError: errorMessage,
        });
        setDismissedCheckError(false);
        return "error";
      }
    },
    [applyPaymentStatus],
  );

  const recheckPendingOrder = useCallback(async () => {
    if (!pendingCardOrder || isRechecking) return;

    setIsRechecking(true);
    try {
      const paymentStatus = await storeApi.getPaymentStatus(
        pendingCardOrder.id,
      );
      if (!paymentStatus) {
        return;
      }

      const outcome = applyPaymentStatus(
        paymentStatus,
        pendingCardOrder.cartSignature,
        { recoveredFromSession: pendingCardOrder.recoveredFromSession },
      );

      if (outcome === "CANCELLED") {
        onClearCheckoutErrorRef.current?.();
        toast.info(
          "Bekleyen sipariş iptal edilmiş. Yeni sipariş oluşturabilirsiniz.",
        );
      } else if (outcome === "EXPIRED") {
        onClearCheckoutErrorRef.current?.();
        toast.info(
          "Bekleyen siparişin ödeme süresi dolmuş. Yeni sipariş oluşturabilirsiniz.",
        );
      }
    } catch (caught: unknown) {
      if (
        isApiError(caught) &&
        (caught.status === 404 ||
          caught.status === 403 ||
          caught.status === 400)
      ) {
        clearPendingPaymentOrderId();
        resetIdempotencyKey();
        setPendingCardOrder(null);
        setDismissedCheckError(false);
        onClearCheckoutErrorRef.current?.();
        toast.info(
          "Bekleyen sipariş bulunamadı. Yeni sipariş oluşturabilirsiniz.",
        );
        return;
      }

      const message =
        isApiError(caught) && caught.message
          ? caught.message
          : PENDING_CHECK_ERROR_MESSAGE;

      setPendingCardOrder((prev) =>
        prev ? { ...prev, checkError: message } : prev,
      );
      toast.error(message);
    } finally {
      setIsRechecking(false);
    }
  }, [applyPaymentStatus, isRechecking, pendingCardOrder, resetIdempotencyKey]);

  const openCancelDialog = useCallback(() => {
    setCancelError(null);
    setCancelDialogOpen(true);
  }, []);

  const handleCancelDialogOpenChange = useCallback((open: boolean) => {
    setCancelDialogOpen(open);
    if (!open) {
      setCancelError(null);
    }
  }, []);

  const confirmCancelPendingOrder = useCallback(async () => {
    if (!pendingCardOrder || isCancelling) return;

    const targetOrder = pendingCardOrder;
    setIsCancelling(true);
    setCancelError(null);

    try {
      const result = await storeApi.cancelPendingOrder(targetOrder.id);
      if (!result) {
        return;
      }

      clearPendingPaymentOrderId();
      resetIdempotencyKey();
      setPendingCardOrder(null);
      setDismissedCheckError(false);
      setCancelDialogOpen(false);
      setCancelError(null);
      onClearCheckoutErrorRef.current?.();
      toast.success(
        "Bekleyen sipariş iptal edildi. Yeni sipariş oluşturabilirsiniz.",
      );
    } catch (caught: unknown) {
      if (isApiError(caught) && caught.status === 404) {
        clearPendingPaymentOrderId();
        resetIdempotencyKey();
        setPendingCardOrder(null);
        setDismissedCheckError(false);
        setCancelDialogOpen(false);
        setCancelError(null);
        onClearCheckoutErrorRef.current?.();
        toast.info(
          "Bekleyen sipariş bulunamadı. Yeni sipariş oluşturabilirsiniz.",
        );
        return;
      }

      if (isApiError(caught) && caught.status === 409) {
        setCancelDialogOpen(false);
        setCancelError(null);
        const conflictMessage =
          caught.message ||
          "Bu sipariş için ödeme işlemi devam ediyor veya tamamlanmış, iptal edilemez.";

        try {
          const refreshedStatus = await storeApi.getPaymentStatus(
            targetOrder.id,
          );
          if (!refreshedStatus) {
            return;
          }

          const outcome = applyPaymentStatus(
            refreshedStatus,
            targetOrder.cartSignature,
            { recoveredFromSession: targetOrder.recoveredFromSession },
          );

          if (outcome === "PAID") {
            onClearCheckoutErrorRef.current?.();
            return;
          }

          if (outcome === "CANCELLED") {
            onClearCheckoutErrorRef.current?.();
            toast.info(
              "Bekleyen sipariş zaten iptal edilmiş. Yeni sipariş oluşturabilirsiniz.",
            );
            return;
          }

          if (outcome === "EXPIRED") {
            onClearCheckoutErrorRef.current?.();
            toast.info(
              "Bekleyen siparişin ödeme süresi dolmuş. Yeni sipariş oluşturabilirsiniz.",
            );
            return;
          }

          onCheckoutErrorRef.current?.(conflictMessage);
          toast.warning(conflictMessage);
          return;
        } catch (recheckErr: unknown) {
          if (
            isApiError(recheckErr) &&
            (recheckErr.status === 404 ||
              recheckErr.status === 403 ||
              recheckErr.status === 400)
          ) {
            clearPendingPaymentOrderId();
            resetIdempotencyKey();
            setPendingCardOrder(null);
            setDismissedCheckError(false);
            onClearCheckoutErrorRef.current?.();
            toast.info(
              "Bekleyen sipariş artık geçerli değil. Yeni sipariş oluşturabilirsiniz.",
            );
            return;
          }

          setPendingCardOrder({
            ...targetOrder,
            checkError:
              "Sipariş iptal edilemedi ve güncel ödeme durumu doğrulanamadı. Lütfen tekrar deneyin.",
          });
          setDismissedCheckError(false);
          onCheckoutErrorRef.current?.(conflictMessage);
          toast.error(conflictMessage);
          return;
        }
      }

      const fallbackMessage = isApiError(caught)
        ? caught.message
        : caught instanceof Error && caught.message
          ? caught.message
          : "Bekleyen sipariş iptal edilemedi. Lütfen tekrar deneyin.";
      setCancelError(fallbackMessage);
      toast.error(fallbackMessage);
    } finally {
      setIsCancelling(false);
    }
  }, [applyPaymentStatus, isCancelling, pendingCardOrder, resetIdempotencyKey]);

  const ignorePendingCheckError = useCallback(() => {
    // Keep the pending record in sessionStorage intact so it is not lost.
    setDismissedCheckError(true);
  }, []);

  const dismissPaidPreviousOrder = useCallback(() => {
    setPaidPreviousOrder(null);
  }, []);

  const clearPendingOrderState = useCallback(() => {
    setPendingCardOrder(null);
    setDismissedCheckError(false);
    setCancelDialogOpen(false);
    setCancelError(null);
  }, []);

  return {
    pendingCardOrder,
    setPendingCardOrder,
    paidPreviousOrder,
    dismissedCheckError,
    isRechecking,
    isCancelling,
    cancelDialogOpen,
    cancelError,
    checkStoredPendingOrder,
    recheckPendingOrder,
    openCancelDialog,
    handleCancelDialogOpenChange,
    confirmCancelPendingOrder,
    ignorePendingCheckError,
    dismissPaidPreviousOrder,
    clearPendingOrderState,
  };
}
