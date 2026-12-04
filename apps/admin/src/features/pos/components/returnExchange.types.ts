export type ReturnType = "REFUND" | "EXCHANGE";

export interface OrderItem {
  id: string;
  variantId: string;
  quantity: number;
  unitPrice: number | string;
  total: number | string;
  variant?: {
    id?: string;
    size?: string | null;
    color?: string | null;
    product?: {
      name?: string;
    };
  };
}

export interface OrderDetail {
  id: string;
  orderNumber: string;
  status: string;
  createdAt: string;
  customer?: {
    firstName?: string;
    lastName?: string;
    phone?: string;
  };
  items?: OrderItem[];
  payments?: Array<{
    id: string;
    method: string;
    kind?: "CHARGE" | "REFUND";
    status?: string;
    amount?: number | string;
    reference?: string | null;
  }>;
}

export interface SelectedReturnLine {
  item: OrderItem;
  quantity: number;
  price: number;
  reason: string;
}

export const RETURN_REASONS = [
  "Müşteri talebi",
  "Beden uymadı",
  "Renk/model değişimi",
  "Kusurlu ürün",
  "Yanlış ürün",
] as const;

export const RETURN_TYPE_LABELS: Record<ReturnType, string> = {
  REFUND: "Para iadesi",
  EXCHANGE: "Değişim",
};

export const REFUNDABLE_STATUSES = new Set([
  "COMPLETED",
  "DELIVERED",
  "RETURNED",
]);

export const getOrderItemName = (item: OrderItem): string => {
  const base = item.variant?.product?.name || "Ürün";
  const variantInfo = [item.variant?.size, item.variant?.color]
    .filter(Boolean)
    .join(" / ");
  return variantInfo ? `${base} (${variantInfo})` : base;
};

export const getOrderItemPrice = (item: OrderItem): number => {
  const unitPrice = Number(item.unitPrice ?? 0);
  if (Number.isFinite(unitPrice) && unitPrice > 0) {
    return unitPrice;
  }
  const total = Number(item.total ?? 0);
  return total && item.quantity ? total / item.quantity : 0;
};
