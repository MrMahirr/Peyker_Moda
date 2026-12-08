"use client";

import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import { isApiError, storeApi } from "@/lib/api";
import type { OrderReturnSubmitPayload } from "../OrderReturnDialog";
import { Order } from "../types";

export function useOrderReturn(
  order: Order,
  onReturnSuccess?: () => void | Promise<void>,
) {
  const [returnDialogOpen, setReturnDialogOpen] = useState(false);
  const [isSubmittingReturn, setIsSubmittingReturn] = useState(false);

  const returnableItems = useMemo(
    () =>
      order.items.filter(
        (item) => Boolean(item.variantId) && item.returnableQuantity > 0,
      ),
    [order.items],
  );

  const requestReturn = useCallback(() => {
    if (returnableItems.length === 0) {
      toast.info("Bu siparişte iade edilebilir ürün bulunmuyor.");
      return;
    }

    setReturnDialogOpen(true);
  }, [returnableItems.length]);

  const handleReturnDialogOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (isSubmittingReturn) return;
      setReturnDialogOpen(nextOpen);
    },
    [isSubmittingReturn],
  );

  const submitReturn = useCallback(
    async (payload: OrderReturnSubmitPayload) => {
      if (isSubmittingReturn) return;

      setIsSubmittingReturn(true);
      try {
        const res = await storeApi.createReturn(order.id, payload);
        if (res.error) {
          toast.error(res.message || "İade talebi oluşturulurken hata oluştu.");
          return;
        }

        toast.success("İade talebiniz başarıyla oluşturuldu.");
        setReturnDialogOpen(false);
        await onReturnSuccess?.();
      } catch (caughtError) {
        const message =
          isApiError(caughtError) && caughtError.message
            ? caughtError.message
            : caughtError instanceof Error && caughtError.message
              ? caughtError.message
              : "İade işlemi sırasında bir hata oluştu.";
        toast.error(message);
      } finally {
        setIsSubmittingReturn(false);
      }
    },
    [isSubmittingReturn, onReturnSuccess, order.id],
  );

  return {
    returnDialogOpen,
    isSubmittingReturn,
    returnableItems,
    requestReturn,
    handleReturnDialogOpenChange,
    submitReturn,
  };
}
