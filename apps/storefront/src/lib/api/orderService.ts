import { createApiErrorFromPayload } from "./apiError";
import {
  clearAuthStorage,
  getAccessToken,
  getAuthHeaders,
  redirectToLogin,
} from "./authStorage";
import { API_BASE_URL } from "./config";
import { getOrderContract as fetchOrderContract } from "./legalService";
import {
  InvoiceDownloadResult,
  Order,
  OrderContractResponse,
  PaymentState,
  PaymentStatusInfo,
  ReturnRequestPayload,
  ReturnResponse,
  TrackedOrder,
} from "./types";

function parseInvoiceFilename(
  contentDisposition: string | null,
  orderNumber?: string,
  orderId?: string,
): string {
  if (contentDisposition) {
    const utf8Match = contentDisposition.match(
      /filename\*\s*=\s*UTF-8''([^;\r\n]+)/i,
    );
    if (utf8Match?.[1]) {
      try {
        const decoded = decodeURIComponent(utf8Match[1].trim());
        if (decoded) return decoded;
      } catch {
        // Fallback to standard filename parsing
      }
    }

    const standardMatch = contentDisposition.match(
      /filename\s*=\s*(?:"([^"]+)"|([^;\r\n]+))/i,
    );
    const extracted = (standardMatch?.[1] || standardMatch?.[2])?.trim();
    if (extracted) {
      return extracted;
    }
  }

  const fallbackSuffix = orderNumber?.trim() || orderId?.trim() || "siparis";
  return `fatura-${fallbackSuffix}.pdf`;
}

async function extractApiErrorMessage(
  response: Response,
  fallback: string,
): Promise<string> {
  try {
    const data = await response.json();
    const rawMessage = data?.message ?? data?.data?.message;
    if (Array.isArray(rawMessage) && rawMessage.length > 0) {
      return String(rawMessage[0]);
    }
    if (typeof rawMessage === "string" && rawMessage.trim()) {
      return rawMessage;
    }
  } catch {
    // Non-JSON error response
  }
  return fallback;
}

export const orderService = {
  async trackOrder(
    orderNumber: string,
    phone: string,
  ): Promise<TrackedOrder | null> {
    try {
      const response = await fetch(`${API_BASE_URL}/store/orders/track`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber, phone }),
      });
      const data = await response.json();
      if (!response.ok || !data.data) return null;
      return {
        ...data.data,
        total: data.data.totalAmount,
      };
    } catch (error) {
      console.error("Failed to track order:", error);
      return null;
    }
  },

  async getOrders(): Promise<Order[]> {
    try {
      const token = getAccessToken();
      if (!token) return [];

      const response = await fetch(`${API_BASE_URL}/store/orders`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const data = await response.json();
      return data.data || [];
    } catch (error) {
      console.error("Failed to fetch orders:", error);
      return [];
    }
  },

  async getPaymentStatus(orderId: string): Promise<PaymentStatusInfo | null> {
    const token = getAccessToken();
    if (!token) {
      return null;
    }

    const response = await fetch(
      `${API_BASE_URL}/store/orders/${encodeURIComponent(orderId)}/payment-status`,
      {
        method: "GET",
        headers: getAuthHeaders(),
        cache: "no-store",
      },
    );

    if (response.status === 401) {
      clearAuthStorage();
      redirectToLogin();
      return null;
    }

    let data: unknown = null;
    try {
      data = await response.json();
    } catch {
      // Non-JSON response
    }

    if (!response.ok) {
      throw createApiErrorFromPayload(
        response.status,
        data,
        "Ödeme durumu sorgulanamadı.",
      );
    }

    const envelope = data as { data?: unknown } | null;
    const payload = (envelope?.data ?? data ?? {}) as Partial<PaymentStatusInfo>;

    return {
      orderId: String(payload.orderId ?? orderId),
      orderNumber: String(payload.orderNumber ?? ""),
      paymentMethod: String(payload.paymentMethod ?? ""),
      totalAmount: Number(payload.totalAmount ?? 0),
      paymentState: (payload.paymentState ?? "PENDING") as PaymentState,
      canRetryPayment: Boolean(payload.canRetryPayment),
      reservationExpiresAt:
        typeof payload.reservationExpiresAt === "string"
          ? payload.reservationExpiresAt
          : null,
    };
  },

  async createReturn(
    orderId: string,
    payload: ReturnRequestPayload,
  ): Promise<ReturnResponse> {
    const token = getAccessToken();
    if (!token) throw new Error("Not authenticated");

    const response = await fetch(
      `${API_BASE_URL}/store/orders/${orderId}/return`,
      {
        method: "POST",
        headers: getAuthHeaders(true),
        body: JSON.stringify(payload),
      },
    );
    return response.json();
  },

  async downloadInvoicePdf(
    orderId: string,
    orderNumber?: string,
  ): Promise<InvoiceDownloadResult | null> {
    const token = getAccessToken();
    if (!token) {
      clearAuthStorage();
      redirectToLogin();
      return null;
    }

    const response = await fetch(
      `${API_BASE_URL}/store/orders/${encodeURIComponent(orderId)}/invoice/pdf`,
      {
        method: "GET",
        headers: getAuthHeaders(),
      },
    );

    if (response.status === 401) {
      clearAuthStorage();
      redirectToLogin();
      return null;
    }

    if (!response.ok) {
      const message = await extractApiErrorMessage(
        response,
        "Fatura indirilemedi.",
      );
      throw new Error(message);
    }

    const blob = await response.blob();
    const filename = parseInvoiceFilename(
      response.headers.get("content-disposition"),
      orderNumber,
      orderId,
    );

    return { blob, filename };
  },

  async getOrderContract(
    orderId: string,
  ): Promise<OrderContractResponse | null> {
    return fetchOrderContract(orderId);
  },
};
