"use client";

import { CancelPendingOrderDialog } from "./CancelPendingOrderDialog";
import { DismissGuestPendingOrderDialog } from "./DismissGuestPendingOrderDialog";
import type { PendingCardOrderState } from "./types";

interface CheckoutPendingDialogProps {
  pendingOrder: PendingCardOrderState | null;
  isGuest: boolean;
  cancelDialogOpen: boolean;
  dismissGuestDialogOpen: boolean;
  isCancelling: boolean;
  cancelError: string | null;
  onCancelDialogOpenChange: (open: boolean) => void;
  onConfirmCancel: () => void;
  onDismissGuestDialogOpenChange: (open: boolean) => void;
  onConfirmDismissGuest: () => void;
}

export function CheckoutPendingDialog({
  pendingOrder,
  isGuest,
  cancelDialogOpen,
  dismissGuestDialogOpen,
  isCancelling,
  cancelError,
  onCancelDialogOpenChange,
  onConfirmCancel,
  onDismissGuestDialogOpenChange,
  onConfirmDismissGuest,
}: CheckoutPendingDialogProps) {
  if (!pendingOrder) return null;

  if (isGuest) {
    return (
      <DismissGuestPendingOrderDialog
        open={dismissGuestDialogOpen}
        orderNumber={pendingOrder.orderNumber || undefined}
        onOpenChange={onDismissGuestDialogOpenChange}
        onConfirm={onConfirmDismissGuest}
      />
    );
  }

  return (
    <CancelPendingOrderDialog
      open={cancelDialogOpen}
      orderNumber={pendingOrder.orderNumber || undefined}
      isCancelling={isCancelling}
      error={cancelError}
      onOpenChange={onCancelDialogOpenChange}
      onConfirm={onConfirmCancel}
    />
  );
}
