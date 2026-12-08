"use client";

import { useState } from "react";
import { motion, type Variants } from "framer-motion";
import { CreditCard, MapPin } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { useRetryPayment } from "@/hooks/useRetryPayment";
import {
  getReturnRequestStatusLabel,
  isOrderReturnEligible,
} from "@/lib/orders/orderStatus";
import { formatPrice } from "@/lib/utils";
import { InvoiceButton, OrderActions } from "./OrderActions";
import { OrderDetailModal } from "./OrderDetailModal";
import { OrderItemsList } from "./OrderItemsList";
import { OrderPaymentSummary } from "./OrderPaymentSummary";
import { OrderReturnDialog } from "./OrderReturnDialog";
import { OrderStatusStepper } from "./OrderStatusStepper";
import { OrderTrackingModal } from "./OrderTrackingModal";
import { useOrderInvoice } from "./hooks/useOrderInvoice";
import { useOrderReturn } from "./hooks/useOrderReturn";
import { Order } from "./types";

interface OrderCardProps {
  order: Order;
  onOrderUpdated?: () => void | Promise<void>;
}

const orderCardVariants: Variants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] },
  },
};

export function OrderCard({ order, onOrderUpdated }: OrderCardProps) {
  const [detailOpen, setDetailOpen] = useState(false);
  const [trackingOpen, setTrackingOpen] = useState(false);
  const { loading: invoiceLoading, downloadInvoice } = useOrderInvoice(
    order.id,
    order.orderNumber,
  );
  const {
    returnDialogOpen,
    isSubmittingReturn,
    returnableItems,
    requestReturn,
    handleReturnDialogOpenChange,
    submitReturn,
  } = useOrderReturn(order, onOrderUpdated);
  const { retryPayment, retryingOrderId, isRedirecting } = useRetryPayment({
    source: "profile",
  });

  const handleNotImplemented = () =>
    toast.info("Bu özellik yakında eklenecektir.");

  const handleRetryPayment = () => {
    void retryPayment(order.id);
  };

  return (
    <>
      <OrderDetailModal
        order={order}
        isOpen={detailOpen}
        onClose={() => setDetailOpen(false)}
      />
      <OrderTrackingModal
        order={order}
        isOpen={trackingOpen}
        onClose={() => setTrackingOpen(false)}
      />
      <OrderReturnDialog
        open={returnDialogOpen}
        orderNumber={order.orderNumber}
        items={returnableItems}
        isSubmitting={isSubmittingReturn}
        onOpenChange={handleReturnDialogOpenChange}
        onSubmit={submitReturn}
      />
      <motion.div
        variants={orderCardVariants}
        initial="hidden"
        animate="visible"
        className="mb-6 overflow-hidden rounded-xl border border-stone-200 bg-white transition-shadow duration-300 hover:shadow-md"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-100 bg-stone-50/80 p-4">
          <div className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
            <div>
              <span className="mb-0.5 block text-xs text-stone-500">
                Sipariş Tarihi
              </span>
              <span className="font-medium text-stone-700">{order.date}</span>
            </div>
            <div>
              <span className="mb-0.5 block text-xs text-stone-500">
                Sipariş Özeti
              </span>
              <span className="font-medium text-stone-700">
                {order.items.length} Ürün | {formatPrice(order.total)}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold tracking-wider text-stone-500">
              #{order.orderNumber}
            </span>
            <InvoiceButton loading={invoiceLoading} onClick={downloadInvoice} />
          </div>
        </div>

        <div className="p-6">
          <div className="mb-8">
            <div className="mb-4 flex items-center gap-2 sm:hidden">
              <Badge className="bg-stone-900">{order.status}</Badge>
            </div>
            {order.returnInfo?.hasReturn && (
              <Badge
                variant="outline"
                className="mb-4 border-amber-200 bg-amber-50 text-amber-700"
              >
                {getReturnRequestStatusLabel(order.returnInfo.latestStatus)}
              </Badge>
            )}
            <OrderStatusStepper
              currentStep={order.stepIndex}
              status={order.statusCode}
            />
          </div>

          <OrderItemsList
            orderId={order.id}
            items={order.items}
            showReviewButton={isOrderReturnEligible(order.statusCode)}
            onReviewClick={handleNotImplemented}
          />

          <Separator className="my-6" />

          <OrderPaymentSummary
            compact
            subtotal={order.subtotal}
            discountAmount={order.discountAmount}
            shippingCost={order.shippingCost}
            total={order.total}
            paidAmount={order.paidAmount}
            remainingAmount={order.remainingAmount}
            paymentStatus={order.paymentStatus}
          />

          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="flex gap-8 text-sm text-stone-500">
              <div className="flex max-w-[200px] items-start gap-2">
                <MapPin
                  className="mt-0.5 h-4 w-4 flex-shrink-0"
                  aria-hidden="true"
                />
                <span className="line-clamp-2">{order.address}</span>
              </div>
              <div className="flex items-center gap-2">
                <CreditCard
                  className="h-4 w-4 flex-shrink-0"
                  aria-hidden="true"
                />
                <span>{order.paymentMethod}</span>
              </div>
            </div>

            <OrderActions
              order={order}
              retryingPayment={retryingOrderId === order.id || isRedirecting}
              onRetryPaymentClick={handleRetryPayment}
              onDetailClick={() => setDetailOpen(true)}
              onTrackingClick={() => setTrackingOpen(true)}
              onReturnClick={requestReturn}
              onNotImplementedClick={handleNotImplemented}
            />
          </div>
        </div>
      </motion.div>
    </>
  );
}
