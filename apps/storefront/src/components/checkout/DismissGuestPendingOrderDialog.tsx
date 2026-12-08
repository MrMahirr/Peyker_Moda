"use client";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";

interface DismissGuestPendingOrderDialogProps {
  open: boolean;
  orderNumber?: string;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

export function DismissGuestPendingOrderDialog({
  open,
  orderNumber,
  onOpenChange,
  onConfirm,
}: DismissGuestPendingOrderDialogProps) {
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Yeni Sipariş ile Devam Et"
      description={
        orderNumber
          ? `${orderNumber} numaralı bekleyen siparişiniz bu ekrandan kaldırılacak ancak iptal edilmeyecektir. İstediğiniz zaman Sipariş Takibi sayfasından e-posta doğrulama kodu alarak ödemenize devam edebilirsiniz.`
          : "Bekleyen siparişiniz bu ekrandan kaldırılacak ancak iptal edilmeyecektir. İstediğiniz zaman Sipariş Takibi sayfasından e-posta doğrulama kodu alarak ödemenize devam edebilirsiniz."
      }
      confirmLabel="Yeni Sipariş ile Devam Et"
      cancelLabel="Vazgeç"
      tone="default"
      autoCloseOnConfirm={false}
      onConfirm={onConfirm}
    />
  );
}
