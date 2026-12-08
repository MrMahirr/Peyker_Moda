"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { AnimatePresence, motion } from "framer-motion";
import {
  CheckCircle,
  Clipboard,
  Clock,
  ExternalLink,
  MapPin,
  Package,
  Truck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogPortal,
  DialogTitle,
} from "@/components/ui/dialog";
import { useRestoreFocus } from "@/hooks/useRestoreFocus";
import { getOrderStepIndex } from "@/lib/orders/orderStatus";
import { OrderStatus } from "./types";

export interface TrackableOrder {
  id: string;
  orderNumber: string;
  date: string;
  status: string;
  statusCode: OrderStatus;
  address: string;
  cargoProvider?: string;
  cargoTrackingCode?: string;
  cargoLink?: string;
}

interface OrderTrackingModalProps {
  order: TrackableOrder;
  isOpen: boolean;
  onClose: () => void;
}

const TRACKING_STEPS: Array<{
  key: OrderStatus;
  label: string;
  description: string;
}> = [
  {
    key: "confirmed",
    label: "Onaylandı",
    description: "Siparişiniz onaylandı ve işleme alındı.",
  },
  {
    key: "processing",
    label: "Hazırlanıyor",
    description: "Siparişiniz kargoya hazırlanıyor.",
  },
  {
    key: "shipped",
    label: "Kargoda",
    description: "Paket kargo firmasına teslim edildi.",
  },
  {
    key: "delivered",
    label: "Teslim Edildi",
    description: "Sipariş teslim edildi olarak görünüyor.",
  },
];

const getTrackingUrl = (
  provider?: string,
  trackingCode?: string,
  cargoLink?: string,
) => {
  if (cargoLink) return cargoLink;
  if (!provider || !trackingCode) return undefined;

  const normalizedProvider = provider.toLocaleLowerCase("tr-TR");
  const encodedCode = encodeURIComponent(trackingCode);

  if (normalizedProvider.includes("aras")) {
    return `https://www.araskargo.com.tr/tr/online-islemler/kargo-takip?code=${encodedCode}`;
  }
  if (
    normalizedProvider.includes("yurtici") ||
    normalizedProvider.includes("yurtiçi")
  ) {
    return `https://www.yurticikargo.com/tr/online-servisler/gonderi-sorgula?code=${encodedCode}`;
  }
  if (normalizedProvider.includes("mng")) {
    return `https://www.mngkargo.com.tr/gonderi-takip?code=${encodedCode}`;
  }
  if (normalizedProvider.includes("ptt")) {
    return `https://gonderitakip.ptt.gov.tr/Track/Verify?q=${encodedCode}`;
  }

  return `https://www.google.com/search?q=${encodeURIComponent(`${provider} kargo takip ${trackingCode}`)}`;
};

const getStepState = (step: OrderStatus, currentStatus: OrderStatus) => {
  if (currentStatus === "cancelled") return "idle";
  const stepIndex = getOrderStepIndex(step);
  const currentIndex = getOrderStepIndex(currentStatus);

  if (stepIndex < currentIndex) return "completed";
  if (stepIndex === currentIndex) {
    return currentStatus === "completed" || currentStatus === "returned"
      ? "completed"
      : "current";
  }
  return "idle";
};

export function OrderTrackingModal({
  order,
  isOpen,
  onClose,
}: OrderTrackingModalProps) {
  const { onOpenAutoFocus, onCloseAutoFocus } = useRestoreFocus();
  const trackingUrl = getTrackingUrl(
    order.cargoProvider,
    order.cargoTrackingCode,
    order.cargoLink,
  );

  const handleCopyTrackingCode = async () => {
    if (!order.cargoTrackingCode) return;

    try {
      await navigator.clipboard.writeText(order.cargoTrackingCode);
      toast.success("Takip numarası kopyalandı");
    } catch {
      toast.error("Takip numarası kopyalanamadı");
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <AnimatePresence>
        {isOpen && (
          <DialogPortal key={`order-tracking-portal-${order.id}`} forceMount>
            <DialogPrimitive.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-50 bg-stone-950/55 backdrop-blur-sm"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              />
            </DialogPrimitive.Overlay>
            <DialogPrimitive.Content
              forceMount
              aria-modal="true"
              onOpenAutoFocus={onOpenAutoFocus}
              onCloseAutoFocus={onCloseAutoFocus}
              className="fixed top-1/2 left-1/2 z-50 w-full max-w-[min(48rem,calc(100%-2rem))] -translate-x-1/2 -translate-y-1/2 focus:outline-none"
            >
              <motion.div
                className="max-h-[90vh] w-full overflow-hidden rounded-xl bg-white shadow-2xl"
                initial={{ opacity: 0, y: 24, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 16, scale: 0.98 }}
              >
                <div className="flex items-start justify-between gap-4 border-b border-stone-100 bg-stone-50 px-6 py-5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                      Kargo Takip
                    </p>
                    <DialogTitle className="mt-1 font-serif text-2xl font-bold text-stone-900">
                      #{order.orderNumber}
                    </DialogTitle>
                    <DialogDescription className="mt-1 text-sm text-stone-500">
                      {order.date}
                    </DialogDescription>
                  </div>
                  <DialogClose asChild>
                    <button
                      type="button"
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-stone-500 transition-colors hover:bg-white hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                      aria-label="Kargo takip penceresini kapat"
                    >
                      <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                  </DialogClose>
                </div>

                <div className="max-h-[calc(90vh-96px)] overflow-y-auto p-6">
                  <div className="grid gap-4 md:grid-cols-3">
                    <div className="rounded-lg border border-stone-100 p-4">
                      <span className="text-xs text-stone-500">
                        Kargo Firması
                      </span>
                      <div className="mt-2 flex items-center gap-2">
                        <Truck
                          className="h-4 w-4 text-stone-500"
                          aria-hidden="true"
                        />
                        <span className="font-medium text-stone-900">
                          {order.cargoProvider || "Firma bilgisi yok"}
                        </span>
                      </div>
                    </div>
                    <div className="rounded-lg border border-stone-100 p-4 md:col-span-2">
                      <span className="text-xs text-stone-500">
                        Takip Numarası
                      </span>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Package
                          className="h-4 w-4 text-stone-500"
                          aria-hidden="true"
                        />
                        <span className="font-mono font-semibold text-stone-900">
                          {order.cargoTrackingCode ||
                            "Takip numarası henüz eklenmedi"}
                        </span>
                        {order.cargoTrackingCode && (
                          <button
                            type="button"
                            onClick={handleCopyTrackingCode}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-md text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                            aria-label="Takip numarasını kopyala"
                          >
                            <Clipboard className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 rounded-lg border border-stone-100 p-5">
                    <h4 className="font-semibold text-stone-900">
                      Gönderi Durumu
                    </h4>
                    <div className="mt-5 space-y-4">
                      {TRACKING_STEPS.map((step) => {
                        const state = getStepState(step.key, order.statusCode);
                        const isCompleted = state === "completed";
                        const isCurrent = state === "current";

                        return (
                          <div key={step.key} className="flex gap-3">
                            <div
                              className={`mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full border ${
                                isCompleted
                                  ? "border-emerald-600 bg-emerald-600 text-white"
                                  : isCurrent
                                    ? "border-stone-900 bg-stone-900 text-white"
                                    : "border-stone-200 bg-white text-stone-400"
                              }`}
                            >
                              {isCompleted ? (
                                <CheckCircle
                                  className="h-4 w-4"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Clock
                                  className="h-4 w-4"
                                  aria-hidden="true"
                                />
                              )}
                            </div>
                            <div>
                              <p
                                className={`font-semibold ${
                                  isCurrent || isCompleted
                                    ? "text-stone-900"
                                    : "text-stone-500"
                                }`}
                              >
                                {step.label}
                              </p>
                              <p className="text-sm text-stone-500">
                                {step.description}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-6 rounded-lg border border-stone-100 p-5">
                    <h4 className="mb-3 font-semibold text-stone-900">
                      Teslimat Adresi
                    </h4>
                    <div className="flex gap-2 text-sm text-stone-600">
                      <MapPin
                        className="mt-0.5 h-4 w-4 flex-shrink-0"
                        aria-hidden="true"
                      />
                      <span>{order.address}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-3 border-t border-stone-100 px-6 py-4 sm:flex-row sm:justify-end">
                  <Button
                    variant="outline"
                    className="min-h-11 border-stone-200"
                    onClick={onClose}
                  >
                    Kapat
                  </Button>
                  <Button
                    className="min-h-11 bg-stone-900 text-white hover:bg-amber-600"
                    disabled={!trackingUrl}
                    onClick={() =>
                      trackingUrl && window.open(trackingUrl, "_blank")
                    }
                  >
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    Kargo Sitesinde Aç
                  </Button>
                </div>
              </motion.div>
            </DialogPrimitive.Content>
          </DialogPortal>
        )}
      </AnimatePresence>
    </Dialog>
  );
}
