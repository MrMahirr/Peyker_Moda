"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Info, X } from "lucide-react";
import { Button } from "@/components/ui/button";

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
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="no-print fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content className="no-print fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl focus:outline-none">
          <div className="flex items-start justify-between gap-4 border-b border-stone-200 px-5 py-4 sm:px-6">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-600">
                <Info className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <DialogPrimitive.Title className="font-serif text-lg font-bold text-stone-900">
                  Yeni Sipariş ile Devam Et
                </DialogPrimitive.Title>
                <DialogPrimitive.Description className="text-sm leading-relaxed text-stone-600">
                  {orderNumber
                    ? `${orderNumber} numaralı bekleyen siparişiniz bu ekrandan kaldırılacak ancak iptal edilmeyecektir. İstediğiniz zaman Sipariş Takibi sayfasından e-posta doğrulama kodu alarak ödemenize devam edebilirsiniz.`
                    : "Bekleyen siparişiniz bu ekrandan kaldırılacak ancak iptal edilmeyecektir. İstediğiniz zaman Sipariş Takibi sayfasından e-posta doğrulama kodu alarak ödemenize devam edebilirsiniz."}
                </DialogPrimitive.Description>
              </div>
            </div>

            <DialogPrimitive.Close
              aria-label="Kapat"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </DialogPrimitive.Close>
          </div>

          <div className="flex flex-col-reverse gap-2.5 bg-stone-50 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="min-h-[44px] border-stone-300 bg-white text-stone-800 hover:bg-stone-100"
            >
              Vazgeç
            </Button>
            <Button
              type="button"
              onClick={onConfirm}
              className="min-h-[44px] bg-stone-900 text-white hover:bg-amber-600"
            >
              Yeni Sipariş ile Devam Et
            </Button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
