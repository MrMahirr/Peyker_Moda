import {
  ApiError,
  createApiErrorFromPayload,
  extractApiErrorMessage,
} from "./apiError";
import {
  clearAuthSession,
  getAccessToken,
  getAuthHeaders,
  redirectToLogin,
} from "./authStorage";
import { API_BASE_URL } from "./config";
import { assertResponseOk, safeParseJson, unwrapApiData } from "./http";
import { getOrderContract as fetchOrderContract } from "./legalService";
import {
  CancelPendingOrderResult,
  InvoiceDownloadResult,
  Order,
  OrderContractResponse,
  PaymentState,
  PaymentStatusInfo,
  ReturnRequestPayload,
  ReturnResponse,
  TrackedOrder,
} from "./types";

const ORDER_TRACK_NOT_FOUND_MESSAGE =
  "Sipariş bulunamadı. Sipariş numarası ve telefonu kontrol edin.";
const ORDER_TRACK_UNAVAILABLE_MESSAGE =
  "Şu anda sorgulanamıyor, lütfen tekrar deneyin.";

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

export const orderService = {
  async trackOrder(orderNumber: string, phone: string): Promise<TrackedOrder> {
    let response: Response;
    try {
      response = await fetch(`${API_BASE_URL}/store/orders/track`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber, phone }),
        cache: "no-store",
      });
    } catch {
      throw new ApiError({
        status: 0,
        message: ORDER_TRACK_UNAVAILABLE_MESSAGE,
      });
    }

    const raw = await safeParseJson(response);

    if (response.status === 404) {
      throw createApiErrorFromPayload(
        404,
        raw,
        ORDER_TRACK_NOT_FOUND_MESSAGE,
      );
    }

    if (!response.ok) {
      throw new ApiError({
        status: response.status,
        message: ORDER_TRACK_UNAVAILABLE_MESSAGE,
      });
    }

    const payload = unwrapApiData<
      TrackedOrder & { totalAmount?: number | string }
    >(raw);

    if (!payload) {
      throw new ApiError({
        status: 404,
        message: ORDER_TRACK_NOT_FOUND_MESSAGE,
      });
    }

    return {
      ...payload,
      total: Number(payload.totalAmount ?? payload.total ?? 0),
    };
  },

  async getOrders(): Promise<Order[]> {
    const token = getAccessToken();
    if (!token) return [];

    const response = await fetch(`${API_BASE_URL}/store/orders`, {
      headers: getAuthHeaders(),
      cache: "no-store",
    });

    if (response.status === 401) {
      clearAuthSession();
      redirectToLogin();
      return [];
    }

    const raw = await safeParseJson(response);
    assertResponseOk(response, raw, "Siparişler yüklenemedi.");

    const data = unwrapApiData<Order[]>(raw);
    return Array.isArray(data) ? data : [];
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
      clearAuthSession();
      redirectToLogin();
      return null;
    }

    const data = await safeParseJson(response);
    assertResponseOk(response, data, "Ödeme durumu sorgulanamadı.");

    const payload =
      unwrapApiData<Partial<PaymentStatusInfo>>(data) ??
      ({} as Partial<PaymentStatusInfo>);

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

  async cancelPendingOrder(
    orderId: string,
  ): Promise<CancelPendingOrderResult | null> {
    const token = getAccessToken();
    if (!token) {
      clearAuthSession();
      redirectToLogin("/odeme");
      return null;
    }

    let response: Response;
    try {
      response = await fetch(
        `${API_BASE_URL}/store/orders/${encodeURIComponent(orderId)}/cancel-pending`,
        {
          method: "POST",
          headers: getAuthHeaders(),
          cache: "no-store",
        },
      );
    } catch {
      throw new ApiError({
        status: 0,
        message:
          "Sipariş iptal edilemedi. Lütfen internet bağlantınızı kontrol edip tekrar deneyin.",
      });
    }

    if (response.status === 401) {
      clearAuthSession();
      redirectToLogin("/odeme");
      return null;
    }

    const raw = await safeParseJson(response);
    assertResponseOk(response, raw, "Bekleyen sipariş iptal edilemedi.");

    const payload =
      unwrapApiData<Partial<CancelPendingOrderResult>>(raw) ?? {};

    return {
      id: String(payload.id ?? orderId),
      status: String(payload.status ?? "CANCELLED"),
    };
  },

  async createReturn(
    orderId: string,
    payload: ReturnRequestPayload,
  ): Promise<ReturnResponse> {
    const token = getAccessToken();
    if (!token) {
      throw new Error("İade talebi oluşturmak için giriş yapmalısınız.");
    }

    const response = await fetch(
      `${API_BASE_URL}/store/orders/${encodeURIComponent(orderId)}/return`,
      {
        method: "POST",
        headers: getAuthHeaders(true),
        body: JSON.stringify(payload),
      },
    );

    if (response.status === 401) {
      clearAuthSession();
      redirectToLogin();
      throw new Error("Oturumunuz sona erdi. Lütfen tekrar giriş yapın.");
    }

    const raw = await safeParseJson(response);
    assertResponseOk(response, raw, "İade talebi oluşturulamadı.");

    return (unwrapApiData<ReturnResponse>(raw) ?? {}) as ReturnResponse;
  },

  async downloadInvoicePdf(
    orderId: string,
    orderNumber?: string,
  ): Promise<InvoiceDownloadResult | null> {
    const token = getAccessToken();
    if (!token) {
      clearAuthSession();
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
      clearAuthSession();
      redirectToLogin();
      return null;
    }

    if (!response.ok) {
      const payload = await safeParseJson(response);
      throw new Error(
        extractApiErrorMessage(payload, "Fatura indirilemedi."),
      );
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
