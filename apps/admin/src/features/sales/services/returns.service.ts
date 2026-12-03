import api from "../../../lib/axios";

export type ReturnStatus = "PENDING" | "APPROVED" | "REJECTED" | "COMPLETED";
export type ReturnSource = "POS" | "ONLINE" | "PHONE";
export type ReturnPaymentMethod =
  | "CASH"
  | "CREDIT_CARD"
  | "DEBIT_CARD"
  | "BANK_TRANSFER"
  | "OTHER"
  | "STORE_CREDIT";

export interface ReturnQueryParams {
  page?: number;
  limit?: number;
  status?: ReturnStatus;
  source?: ReturnSource;
  paymentMethod?: ReturnPaymentMethod;
  search?: string;
  orderNumber?: string;
  customerId?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface ReturnRequestItem {
  id: string;
  variantId: string;
  productName: string;
  variantLabel?: string;
  quantity: number;
  refundAmount: number;
  reason?: string | null;
}

export interface ReturnRequest {
  id: string;
  orderId: string;
  orderNumber: string;
  source: ReturnSource;
  customer: string;
  customerPhone?: string;
  date: string;
  amount: number;
  itemCount: number;
  items: ReturnRequestItem[];
  status: ReturnStatus;
  reason: string;
  notes?: string | null;
  originalPaymentMethods: ReturnPaymentMethod[];
  paidByCard: boolean;
  refundMethod?: ReturnPaymentMethod | null;
  createdByName: string;
  approvedByName?: string | null;
  approvedAt?: string | null;
  cashRefundApprovedById?: string | null;
  cashRefundApprovedByName?: string | null;
  creditedOrderId?: string | null;
  needsAdminCashApproval: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ReturnListResponse {
  data: ReturnRequest[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

interface ApiUserSummary {
  id: string;
  firstName?: string | null;
  lastName?: string | null;
}

interface ApiReturnItem {
  id: string;
  variantId: string;
  quantity: number;
  refundAmount?: number | string | null;
  reason?: string | null;
  variant?: {
    size?: string | null;
    color?: string | null;
    product?: {
      name?: string | null;
    } | null;
  } | null;
}

interface ApiOrderPayment {
  id: string;
  method: ReturnPaymentMethod;
  kind?: "CHARGE" | "REFUND";
  status?: string;
  amount?: number | string;
}

interface ApiReturn {
  id: string;
  orderId: string;
  reason: string;
  refundAmount: number | string;
  refundMethod?: ReturnPaymentMethod | null;
  status: ReturnStatus;
  notes?: string | null;
  createdById?: string | null;
  approvedById?: string | null;
  approvedAt?: string | null;
  cashRefundApprovedById?: string | null;
  creditedOrderId?: string | null;
  createdBy?: ApiUserSummary | null;
  approvedBy?: ApiUserSummary | null;
  cashRefundApprovedBy?: ApiUserSummary | null;
  createdAt: string;
  updatedAt: string;
  items?: ApiReturnItem[];
  order?: {
    id: string;
    orderNumber: string;
    source: ReturnSource;
    customer?: {
      firstName?: string | null;
      lastName?: string | null;
      phone?: string | null;
      email?: string | null;
    } | null;
    payments?: ApiOrderPayment[];
  } | null;
}

const STATUS_LABELS: Record<ReturnStatus, string> = {
  PENDING: "Bekliyor",
  APPROVED: "Onaylandı",
  REJECTED: "Reddedildi",
  COMPLETED: "Tamamlandı",
};

const SOURCE_LABELS: Record<ReturnSource, string> = {
  POS: "POS",
  ONLINE: "Online",
  PHONE: "Telefon",
};

const PAYMENT_METHOD_LABELS: Record<ReturnPaymentMethod, string> = {
  CASH: "Nakit",
  CREDIT_CARD: "Kredi Kartı",
  DEBIT_CARD: "Banka Kartı",
  BANK_TRANSFER: "Havale / EFT",
  OTHER: "Diğer",
  STORE_CREDIT: "Mağaza Kredisi",
};

const DEFAULT_META = {
  total: 0,
  page: 1,
  limit: 20,
  totalPages: 1,
};

const formatPersonName = (
  person?: { firstName?: string | null; lastName?: string | null } | null,
  fallback = "Sistem",
): string => {
  const fullName = [person?.firstName, person?.lastName]
    .filter(Boolean)
    .join(" ")
    .trim();
  return fullName || fallback;
};

const extractOriginalPaymentMethods = (
  payments?: ApiOrderPayment[],
): ReturnPaymentMethod[] => {
  const list = payments || [];
  const chargePayments = list.filter((p) => p.kind !== "REFUND");
  const completedCharges = chargePayments.filter(
    (p) => p.status === "COMPLETED",
  );
  const source =
    completedCharges.length > 0 ? completedCharges : chargePayments;
  return Array.from(new Set(source.map((p) => p.method)));
};

const mapReturn = (ret: ApiReturn): ReturnRequest => {
  const originalPaymentMethods = extractOriginalPaymentMethods(
    ret.order?.payments,
  );
  const paidByCard = originalPaymentMethods.some(
    (method) => method === "CREDIT_CARD" || method === "DEBIT_CARD",
  );
  const refundMethod = ret.refundMethod ?? null;
  const cashRefundApprovedById = ret.cashRefundApprovedById ?? null;
  const needsAdminCashApproval =
    paidByCard && refundMethod === "CASH" && !cashRefundApprovedById;

  const items: ReturnRequestItem[] = (ret.items || []).map((item) => {
    const variantLabel = [item.variant?.size, item.variant?.color]
      .filter(Boolean)
      .join(" / ");
    return {
      id: item.id,
      variantId: item.variantId,
      productName: item.variant?.product?.name || "Ürün",
      variantLabel: variantLabel || undefined,
      quantity: item.quantity,
      refundAmount: Number(item.refundAmount || 0),
      reason: item.reason,
    };
  });

  return {
    id: ret.id,
    orderId: ret.order?.id || ret.orderId,
    orderNumber: ret.order?.orderNumber || ret.orderId,
    source: ret.order?.source || "POS",
    customer: formatPersonName(ret.order?.customer, "Bilinmeyen Müşteri"),
    customerPhone: ret.order?.customer?.phone || undefined,
    date: ret.createdAt,
    amount: Number(ret.refundAmount || 0),
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
    items,
    status: ret.status,
    reason: ret.reason,
    notes: ret.notes,
    originalPaymentMethods,
    paidByCard,
    refundMethod,
    createdByName: ret.createdBy
      ? formatPersonName(ret.createdBy, "Sistem")
      : ret.order?.source === "ONLINE"
        ? "Müşteri"
        : "Sistem",
    approvedByName: ret.approvedBy
      ? formatPersonName(ret.approvedBy, "Yönetici")
      : null,
    approvedAt: ret.approvedAt ?? null,
    cashRefundApprovedById,
    cashRefundApprovedByName: ret.cashRefundApprovedBy
      ? formatPersonName(ret.cashRefundApprovedBy, "Admin")
      : null,
    creditedOrderId: ret.creditedOrderId ?? null,
    needsAdminCashApproval,
    createdAt: ret.createdAt,
    updatedAt: ret.updatedAt,
  };
};

const buildQueryString = (params?: ReturnQueryParams): string => {
  const queryParams = new URLSearchParams();
  if (params?.page) queryParams.append("page", String(params.page));
  if (params?.limit) queryParams.append("limit", String(params.limit));
  if (params?.status) queryParams.append("status", params.status);
  if (params?.source) queryParams.append("source", params.source);
  if (params?.paymentMethod)
    queryParams.append("paymentMethod", params.paymentMethod);
  if (params?.search) queryParams.append("search", params.search);
  if (params?.orderNumber)
    queryParams.append("orderNumber", params.orderNumber);
  if (params?.customerId) queryParams.append("customerId", params.customerId);
  if (params?.dateFrom) queryParams.append("dateFrom", params.dateFrom);
  if (params?.dateTo) queryParams.append("dateTo", params.dateTo);
  return queryParams.toString();
};

export const returnsService = {
  async getAll(params?: ReturnQueryParams): Promise<ReturnListResponse> {
    const qs = buildQueryString(params);
    const response = await api.get(`/returns${qs ? `?${qs}` : ""}`);
    const records = (response.data?.data || []) as ApiReturn[];
    return {
      data: records.map(mapReturn),
      meta: response.data?.meta || {
        ...DEFAULT_META,
        total: records.length,
        limit: params?.limit || DEFAULT_META.limit,
      },
    };
  },

  async getApprovals(params?: ReturnQueryParams): Promise<ReturnListResponse> {
    const qs = buildQueryString(params);
    const response = await api.get(`/returns/approvals${qs ? `?${qs}` : ""}`);
    const records = (response.data?.data || []) as ApiReturn[];
    return {
      data: records.map(mapReturn),
      meta: response.data?.meta || {
        ...DEFAULT_META,
        total: records.length,
        limit: params?.limit || DEFAULT_META.limit,
      },
    };
  },

  async approve(returnId: string, notes?: string): Promise<void> {
    await api.patch(`/returns/${returnId}/approve`, {
      restock: true,
      notes: notes || "İade Onayları ekranından onaylandı",
    });
  },

  async approveCashRefund(returnId: string, notes?: string): Promise<void> {
    await api.patch(`/returns/${returnId}/approve-cash-refund`, {
      notes: notes || "İade Onayları ekranından admin nakit iade onayı verildi",
    });
  },

  async reject(returnId: string, reason: string): Promise<void> {
    await api.patch(`/returns/${returnId}/reject`, { reason });
  },

  async refund(
    returnId: string,
    payload: {
      method?: ReturnPaymentMethod;
      reference?: string;
      notes?: string;
      restock?: boolean;
    },
  ): Promise<void> {
    await api.post(`/returns/${returnId}/refund`, {
      restock: true,
      ...payload,
    });
  },

  getStatusLabel(status: ReturnStatus): string {
    return STATUS_LABELS[status] || status;
  },

  getSourceLabel(source: ReturnSource): string {
    return SOURCE_LABELS[source] || source;
  },

  getPaymentMethodLabel(method?: ReturnPaymentMethod | null): string {
    if (!method) return "Belirtilmedi";
    return PAYMENT_METHOD_LABELS[method] || method;
  },
};
