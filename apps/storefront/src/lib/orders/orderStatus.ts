export type ApiOrderStatus =
  | "PENDING"
  | "CONFIRMED"
  | "PROCESSING"
  | "SHIPPED"
  | "DELIVERED"
  | "COMPLETED"
  | "CANCELLED"
  | "RETURNED";

export type OrderStatusCode =
  | "pending"
  | "confirmed"
  | "processing"
  | "shipped"
  | "delivered"
  | "completed"
  | "cancelled"
  | "returned"
  | "unknown";

export type OrderStatusIconKey =
  | "clock"
  | "check-circle-2"
  | "package"
  | "truck"
  | "check-circle"
  | "x-circle"
  | "rotate-ccw";

export interface OrderStatusMeta {
  apiStatus: ApiOrderStatus | null;
  code: OrderStatusCode;
  label: string;
  shortLabel: string;
  stepIndex: number;
  iconKey: OrderStatusIconKey;
  badgeTextClassName: string;
  badgeBgClassName: string;
  isActive: boolean;
  isCompleted: boolean;
  isReturnEligible: boolean;
}

export const UNKNOWN_ORDER_STATUS_LABEL = "Durum bilinmiyor";

export const UNKNOWN_ORDER_STATUS_META: OrderStatusMeta = {
  apiStatus: null,
  code: "unknown",
  label: UNKNOWN_ORDER_STATUS_LABEL,
  shortLabel: "Bilinmiyor",
  stepIndex: -1,
  iconKey: "clock",
  badgeTextClassName: "text-stone-600",
  badgeBgClassName: "bg-stone-100",
  isActive: false,
  isCompleted: false,
  isReturnEligible: false,
};

export const ORDER_STATUS_META: Record<ApiOrderStatus, OrderStatusMeta> = {
  PENDING: {
    apiStatus: "PENDING",
    code: "pending",
    label: "Sipariş Alındı",
    shortLabel: "Beklemede",
    stepIndex: 0,
    iconKey: "clock",
    badgeTextClassName: "text-amber-700",
    badgeBgClassName: "bg-amber-100",
    isActive: true,
    isCompleted: false,
    isReturnEligible: false,
  },
  CONFIRMED: {
    apiStatus: "CONFIRMED",
    code: "confirmed",
    label: "Onaylandı",
    shortLabel: "Onaylandı",
    stepIndex: 1,
    iconKey: "check-circle-2",
    badgeTextClassName: "text-amber-800",
    badgeBgClassName: "bg-amber-100",
    isActive: true,
    isCompleted: false,
    isReturnEligible: false,
  },
  PROCESSING: {
    apiStatus: "PROCESSING",
    code: "processing",
    label: "Hazırlanıyor",
    shortLabel: "Hazırlanıyor",
    stepIndex: 2,
    iconKey: "package",
    badgeTextClassName: "text-blue-700",
    badgeBgClassName: "bg-blue-100",
    isActive: true,
    isCompleted: false,
    isReturnEligible: false,
  },
  SHIPPED: {
    apiStatus: "SHIPPED",
    code: "shipped",
    label: "Kargoya Verildi",
    shortLabel: "Kargoda",
    stepIndex: 3,
    iconKey: "truck",
    badgeTextClassName: "text-purple-700",
    badgeBgClassName: "bg-purple-100",
    isActive: true,
    isCompleted: false,
    isReturnEligible: false,
  },
  DELIVERED: {
    apiStatus: "DELIVERED",
    code: "delivered",
    label: "Teslim Edildi",
    shortLabel: "Teslim Edildi",
    stepIndex: 4,
    iconKey: "check-circle",
    badgeTextClassName: "text-emerald-700",
    badgeBgClassName: "bg-emerald-100",
    isActive: false,
    isCompleted: true,
    isReturnEligible: true,
  },
  COMPLETED: {
    apiStatus: "COMPLETED",
    code: "completed",
    label: "Tamamlandı",
    shortLabel: "Tamamlandı",
    stepIndex: 4,
    iconKey: "check-circle",
    badgeTextClassName: "text-emerald-800",
    badgeBgClassName: "bg-emerald-100",
    isActive: false,
    isCompleted: true,
    isReturnEligible: true,
  },
  CANCELLED: {
    apiStatus: "CANCELLED",
    code: "cancelled",
    label: "İptal Edildi",
    shortLabel: "İptal Edildi",
    stepIndex: -1,
    iconKey: "x-circle",
    badgeTextClassName: "text-rose-700",
    badgeBgClassName: "bg-rose-100",
    isActive: false,
    isCompleted: true,
    isReturnEligible: false,
  },
  RETURNED: {
    apiStatus: "RETURNED",
    code: "returned",
    label: "İade Edildi",
    shortLabel: "İade Edildi",
    stepIndex: 4,
    iconKey: "rotate-ccw",
    badgeTextClassName: "text-stone-700",
    badgeBgClassName: "bg-stone-200",
    isActive: false,
    isCompleted: true,
    isReturnEligible: false,
  },
};

export const ORDER_PROGRESS_STEPS: ReadonlyArray<{
  status: ApiOrderStatus;
  label: string;
}> = [
  { status: "PENDING", label: "Sipariş Alındı" },
  { status: "CONFIRMED", label: "Onaylandı" },
  { status: "PROCESSING", label: "Hazırlanıyor" },
  { status: "SHIPPED", label: "Kargoda" },
  { status: "DELIVERED", label: "Teslim Edildi" },
];

const PAYMENT_STATUS_LABEL_MAP: Record<string, string> = {
  PENDING: "Bekliyor",
  PARTIAL: "Kısmi Ödendi",
  COMPLETED: "Ödendi",
  FAILED: "Başarısız",
  REFUNDED: "İade Edildi",
};

const PAYMENT_METHOD_LABEL_MAP: Record<string, string> = {
  CASH: "Kapıda Ödeme",
  CREDIT_CARD: "Kredi Kartı",
  DEBIT_CARD: "Banka Kartı",
  BANK_TRANSFER: "Banka Transferi",
  STORE_CREDIT: "Mağaza Kredisi",
  OTHER: "Diğer",
};

export const RETURN_REQUEST_STATUS_LABELS: Record<string, string> = {
  PENDING: "İade İncelemede",
  APPROVED: "İade Onaylandı",
  REJECTED: "İade Reddedildi",
  COMPLETED: "İade Tamamlandı",
};

export function normalizeOrderStatus(
  status?: string | null,
): ApiOrderStatus | null {
  if (!status) return null;
  const upper = status.trim().toUpperCase() as ApiOrderStatus;
  return upper in ORDER_STATUS_META ? upper : null;
}

export function getOrderStatusMeta(status?: string | null): OrderStatusMeta {
  const normalized = normalizeOrderStatus(status);
  if (normalized) {
    return ORDER_STATUS_META[normalized];
  }
  return UNKNOWN_ORDER_STATUS_META;
}

export function getOrderStatusCode(status?: string | null): OrderStatusCode {
  return getOrderStatusMeta(status).code;
}

export function getOrderStatusLabel(status?: string | null): string {
  const normalized = normalizeOrderStatus(status);
  if (normalized) {
    return ORDER_STATUS_META[normalized].label;
  }
  return UNKNOWN_ORDER_STATUS_LABEL;
}

export function getOrderStepIndex(status?: string | null): number {
  return getOrderStatusMeta(status).stepIndex;
}

export function isOrderReturnEligible(
  status?: string | null,
  canReturn?: boolean | null,
): boolean {
  if (typeof canReturn === "boolean") {
    return canReturn;
  }
  const normalized = normalizeOrderStatus(status);
  return normalized ? ORDER_STATUS_META[normalized].isReturnEligible : false;
}

export interface OrderReturnEligibilityInput {
  status?: string | null;
  canReturn?: boolean | null;
  returnDeadline?: string | null;
  totalReturnableQuantity?: number | null;
}

export interface OrderReturnEligibility {
  isStatusEligible: boolean;
  canRequestReturn: boolean;
  isReturnWindowExpired: boolean;
  returnDeadline: string | null;
}

export function evaluateOrderReturnEligibility(
  input: OrderReturnEligibilityInput,
): OrderReturnEligibility {
  const normalizedStatus = normalizeOrderStatus(input.status);
  const statusAllowsReturn = normalizedStatus
    ? ORDER_STATUS_META[normalizedStatus].isReturnEligible
    : false;
  const returnDeadline =
    typeof input.returnDeadline === "string" && input.returnDeadline.trim()
      ? input.returnDeadline
      : null;

  const deadlineMs = returnDeadline ? Date.parse(returnDeadline) : Number.NaN;
  const isDeadlinePassed =
    Number.isFinite(deadlineMs) && deadlineMs < Date.now();

  const hasReturnableItems =
    typeof input.totalReturnableQuantity === "number"
      ? input.totalReturnableQuantity > 0
      : true;

  if (typeof input.canReturn === "boolean") {
    const isReturnWindowExpired = !input.canReturn && isDeadlinePassed;
    return {
      isStatusEligible: statusAllowsReturn || input.canReturn,
      canRequestReturn: input.canReturn && hasReturnableItems,
      isReturnWindowExpired,
      returnDeadline,
    };
  }

  return {
    isStatusEligible: statusAllowsReturn,
    canRequestReturn: statusAllowsReturn && hasReturnableItems && !isDeadlinePassed,
    isReturnWindowExpired: statusAllowsReturn && isDeadlinePassed,
    returnDeadline,
  };
}

export function isOrderActiveStatus(status?: string | null): boolean {
  const normalized = normalizeOrderStatus(status);
  return normalized ? ORDER_STATUS_META[normalized].isActive : false;
}

export function isOrderCompletedStatus(status?: string | null): boolean {
  const normalized = normalizeOrderStatus(status);
  return normalized ? ORDER_STATUS_META[normalized].isCompleted : false;
}

export function getPaymentStatusLabel(status?: string | null): string {
  if (!status) return UNKNOWN_ORDER_STATUS_LABEL;
  return PAYMENT_STATUS_LABEL_MAP[status.toUpperCase()] || UNKNOWN_ORDER_STATUS_LABEL;
}

export function getPaymentMethodLabel(method?: string | null): string {
  return method
    ? PAYMENT_METHOD_LABEL_MAP[method.toUpperCase()] || "Belirtilmedi"
    : "Belirtilmedi";
}

export function getReturnRequestStatusLabel(status?: string | null): string {
  if (!status) return "İade Talebi";
  return RETURN_REQUEST_STATUS_LABELS[status.toUpperCase()] || "İade Talebi";
}
