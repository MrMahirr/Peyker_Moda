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
  | "returned";

export type OrderStatusIconKey =
  | "clock"
  | "check-circle-2"
  | "package"
  | "truck"
  | "check-circle"
  | "x-circle"
  | "rotate-ccw";

export interface OrderStatusMeta {
  apiStatus: ApiOrderStatus;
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

export function normalizeOrderStatus(status?: string | null): ApiOrderStatus | null {
  if (!status) return null;
  const upper = status.trim().toUpperCase() as ApiOrderStatus;
  return upper in ORDER_STATUS_META ? upper : null;
}

export function getOrderStatusMeta(status?: string | null): OrderStatusMeta {
  const normalized = normalizeOrderStatus(status);
  if (normalized) {
    return ORDER_STATUS_META[normalized];
  }
  return ORDER_STATUS_META.PENDING;
}

export function getOrderStatusCode(status?: string | null): OrderStatusCode {
  return getOrderStatusMeta(status).code;
}

export function getOrderStatusLabel(status?: string | null): string {
  const normalized = normalizeOrderStatus(status);
  if (normalized) {
    return ORDER_STATUS_META[normalized].label;
  }
  return status || ORDER_STATUS_META.PENDING.label;
}

export function getOrderStepIndex(status?: string | null): number {
  return getOrderStatusMeta(status).stepIndex;
}

export function isOrderReturnEligible(status?: string | null): boolean {
  const normalized = normalizeOrderStatus(status);
  return normalized ? ORDER_STATUS_META[normalized].isReturnEligible : false;
}

export function isOrderActiveStatus(status?: string | null): boolean {
  const normalized = normalizeOrderStatus(status);
  return normalized ? ORDER_STATUS_META[normalized].isActive : false;
}

export function isOrderCompletedStatus(status?: string | null): boolean {
  const normalized = normalizeOrderStatus(status);
  return normalized ? ORDER_STATUS_META[normalized].isCompleted : false;
}

export function getPaymentStatusLabel(status: string): string {
  return PAYMENT_STATUS_LABEL_MAP[status] || status;
}

export function getPaymentMethodLabel(method?: string): string {
  return method ? PAYMENT_METHOD_LABEL_MAP[method] || method : "Belirtilmedi";
}
