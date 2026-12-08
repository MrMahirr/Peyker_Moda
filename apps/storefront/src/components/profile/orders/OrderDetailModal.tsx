"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { AnimatePresence, motion } from "framer-motion";
import { CreditCard, MapPin, Package, Truck, X } from "lucide-react";
import { ReactNode } from "react";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogPortal,
  DialogTitle,
} from "@/components/ui/dialog";
import { useRestoreFocus } from "@/hooks/useRestoreFocus";
import { getReturnRequestStatusLabel } from "@/lib/orders/orderStatus";
import { OrderItemsList } from "./OrderItemsList";
import { OrderPaymentSummary } from "./OrderPaymentSummary";
import { Order } from "./types";

interface OrderDetailModalProps {
  order: Order;
  isOpen: boolean;
  onClose: () => void;
}

export function OrderDetailModal({
  order,
  isOpen,
  onClose,
}: OrderDetailModalProps) {
  const { onOpenAutoFocus, onCloseAutoFocus } = useRestoreFocus();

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
          <DialogPortal key={`order-detail-portal-${order.id}`} forceMount>
            <DialogPrimitive.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-50 bg-stone-950/50 backdrop-blur-sm"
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
              className="fixed top-1/2 left-1/2 z-50 w-full max-w-[min(56rem,calc(100%-2rem))] -translate-x-1/2 -translate-y-1/2 focus:outline-none"
            >
              <motion.div
                className="max-h-[90vh] w-full overflow-hidden rounded-xl bg-white shadow-2xl"
                initial={{ opacity: 0, y: 24, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 16, scale: 0.98 }}
              >
                <div className="flex items-start justify-between gap-4 border-b border-stone-100 bg-stone-50 px-6 py-5">
                  <div>
                    <p className="text-xs font-semibold uppercase text-stone-500">
                      Sipariş Detayı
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
                      aria-label="Sipariş detayını kapat"
                    >
                      <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                  </DialogClose>
                </div>

                <div className="max-h-[calc(90vh-96px)] overflow-y-auto p-6">
                  <div className="grid gap-4 md:grid-cols-3">
                    <SummaryCard
                      label="Durum"
                      icon={
                        <Package
                          className="h-4 w-4 text-stone-500"
                          aria-hidden="true"
                        />
                      }
                    >
                      {order.status}
                    </SummaryCard>
                    <SummaryCard
                      label="Ödeme"
                      icon={
                        <CreditCard
                          className="h-4 w-4 text-stone-500"
                          aria-hidden="true"
                        />
                      }
                    >
                      {order.paymentMethod}
                    </SummaryCard>
                    <SummaryCard
                      label="Kargo"
                      icon={
                        <Truck
                          className="h-4 w-4 text-stone-500"
                          aria-hidden="true"
                        />
                      }
                    >
                      {order.cargoProvider || "Hazırlanıyor"}
                    </SummaryCard>
                  </div>

                  {order.returnInfo && (
                    <div className="mt-4 rounded-lg border border-amber-100 bg-amber-50 p-4 text-sm text-amber-800">
                      <span className="font-medium">İade Durumu: </span>
                      {order.returnInfo.hasReturn
                        ? getReturnRequestStatusLabel(
                            order.returnInfo.latestStatus,
                          )
                        : "Talep yok"}
                      <span className="ml-3">
                        İade edilebilir adet:{" "}
                        {order.returnInfo.totalReturnableQuantity}
                      </span>
                    </div>
                  )}

                  <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
                    <section>
                      <h4 className="mb-3 font-semibold text-stone-900">
                        Ürünler
                      </h4>
                      <OrderItemsList
                        orderId={order.id}
                        items={order.items}
                        mode="detail"
                      />
                    </section>

                    <aside className="space-y-4">
                      <div className="rounded-lg border border-stone-100 p-4">
                        <h4 className="mb-3 font-semibold text-stone-900">
                          Ödeme Özeti
                        </h4>
                        <OrderPaymentSummary
                          subtotal={order.subtotal}
                          discountAmount={order.discountAmount}
                          shippingCost={order.shippingCost}
                          total={order.total}
                          paidAmount={order.paidAmount}
                          remainingAmount={order.remainingAmount}
                          paymentStatus={order.paymentStatus}
                        />
                      </div>

                      <div className="rounded-lg border border-stone-100 p-4">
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
                    </aside>
                  </div>
                </div>
              </motion.div>
            </DialogPrimitive.Content>
          </DialogPortal>
        )}
      </AnimatePresence>
    </Dialog>
  );
}

function SummaryCard({
  label,
  icon,
  children,
}: {
  label: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-stone-100 p-4">
      <span className="text-xs text-stone-500">{label}</span>
      <div className="mt-2 flex items-center gap-2">
        {icon}
        <span className="font-medium text-stone-900">{children}</span>
      </div>
    </div>
  );
}
