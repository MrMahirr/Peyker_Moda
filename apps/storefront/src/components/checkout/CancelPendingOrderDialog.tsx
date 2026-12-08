"use client";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";

interface CancelPendingOrderDialogProps {
  open: boolean;
  orderNumber?: string;
  isCancelling: boolean;
  error?: string | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

export function CancelPendingOrderDialog({
  open,
  orderNumber,
  isCancelling,
  error,
  onOpenChange,
  onConfirm,
}: CancelPendingOrderDialogProps) {
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Bekleyen Siparişi İptal Et"
      description={
        orderNumber
          ? `${orderNumber} numaralı ödenmemiş siparişinizi iptal etmek istediğinizden emin misiniz? Sepetinizdeki ürünler korunacak ve yeni sipariş oluşturabileceksiniz.`
          : "Ödenmemiş siparişinizi iptal etmek istediğinizden emin misiniz? Sepetinizdeki ürünler korunacak ve yeni sipariş oluşturabileceksiniz."
      }
      confirmLabel="Evet, Siparişi İptal Et"
      cancelLabel="Vazgeç"
      loadingLabel="İptal ediliyor..."
      tone="danger"
      loading={isCancelling}
      autoCloseOnConfirm={false}
      error={error}
      onConfirm={onConfirm}
    />
  );
}
