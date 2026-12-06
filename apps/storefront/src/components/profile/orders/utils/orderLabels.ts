export {
  ORDER_PROGRESS_STEPS,
  ORDER_STATUS_META,
  getOrderStatusCode as getStatusCode,
  getOrderStatusLabel as getStatusLabel,
  getOrderStatusMeta,
  getOrderStepIndex as getStepIndex,
  getPaymentMethodLabel,
  getPaymentStatusLabel,
  isOrderActiveStatus,
  isOrderCompletedStatus,
  isOrderReturnEligible,
  normalizeOrderStatus,
} from "@/lib/orders/orderStatus";
