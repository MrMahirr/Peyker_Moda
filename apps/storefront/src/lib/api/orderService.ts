import { redirectToLogin } from "@/lib/auth/navigation";
import { getAccessToken } from "@/lib/auth/tokenStore";
import {
  clearPaymentSessionToken,
  getPaymentSessionToken,
} from "@/lib/payment/paymentSession";
import {
  ApiError,
  createApiErrorFromPayload,
  extractApiErrorMessage,
} from "./apiError";
import { API_BASE_URL } from "./config";
import {
  assertResponseOk,
  authFetch,
  safeParseJson,
  unwrapApiData,
} from "./http";
import { getOrderContract as fetchOrderContract } from "./legalService";
import {
  CancelPendingOrderResult,
  InvoiceDownloadResult,
  Order,
  OrderContractResponse,
  PaymentAuthOptions,
  PaymentState,
  PaymentStatusInfo,
  RequestOrderTrackingCodePayload,
  ReturnRequestPayload,
  ReturnResponse,
  TrackedOrder,
  TrackedOrderItem,
  VerifyOrderTrackingCodePayload,
} from "./types";

export const ORDER_TRACK_VERIFY_FAILED_MESSAGE =
  "Doğrulama kodu geçersiz veya süresi dolmuş.";
export const ORDER_TRACK_RATE_LIMIT_MESSAGE =
  "Çok fazla deneme yaptınız. Lütfen biraz sonra tekrar deneyin.";
export const ORDER_TRACK_UNAVAILABLE_MESSAGE =
  "Sipariş takibi şu anda kullanılamıyor. Lütfen daha sonra tekrar deneyin.";
export const ORDER_TRACK_TURNSTILE_FAILED_MESSAGE =
  "Güvenlik doğrulaması başarısız oldu. Lütfen tekrar deneyin.";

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
  async requestTrackingCode(
    payload: RequestOrderTrackingCodePayload,
  ): Promise<{ ok: true }> {
    const body: Record<string, string> = {
      orderNumber: payload.orderNumber.trim().toUpperCase(),
      email: payload.email.trim(),
    };
    if (payload.turnstileToken?.trim()) {
      body.turnstileToken = payload.turnstileToken.trim();
    }

    let response: Response;
    try {
      response = await fetch(`${API_BASE_URL}/store/orders/track/request-code`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        cache: "no-store",
      });
    } catch {
      throw new ApiError({
        status: 0,
        message: ORDER_TRACK_UNAVAILABLE_MESSAGE,
      });
    }

    const raw = await safeParseJson(response);

    if (!response.ok) {
      if (response.status === 403) {
        throw createApiErrorFromPayload(
          403,
          raw,
          ORDER_TRACK_TURNSTILE_FAILED_MESSAGE,
        );
      }
      if (response.status === 429) {
        throw createApiErrorFromPayload(
          429,
          raw,
          ORDER_TRACK_RATE_LIMIT_MESSAGE,
        );
      }
      if (response.status === 503) {
        throw createApiErrorFromPayload(
          503,
          raw,
          ORDER_TRACK_UNAVAILABLE_MESSAGE,
        );
      }
      throw createApiErrorFromPayload(
        response.status,
        raw,
        ORDER_TRACK_UNAVAILABLE_MESSAGE,
      );
    }

    return { ok: true };
  },

  async verifyTrackingCode(
    payload: VerifyOrderTrackingCodePayload,
  ): Promise<TrackedOrder> {
    let response: Response;
    try {
      response = await fetch(`${API_BASE_URL}/store/orders/track/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderNumber: payload.orderNumber.trim().toUpperCase(),
          email: payload.email.trim(),
          code: payload.code.trim(),
        }),
        cache: "no-store",
      });
    } catch {
      throw new ApiError({
        status: 0,
        message: ORDER_TRACK_UNAVAILABLE_MESSAGE,
      });
    }

    const raw = await safeParseJson(response);

    if (!response.ok) {
      if (response.status === 400) {
        throw createApiErrorFromPayload(
          400,
          raw,
          ORDER_TRACK_VERIFY_FAILED_MESSAGE,
        );
      }
      if (response.status === 429) {
        throw createApiErrorFromPayload(
          429,
          raw,
          ORDER_TRACK_RATE_LIMIT_MESSAGE,
        );
      }
      if (response.status === 503) {
        throw createApiErrorFromPayload(
          503,
          raw,
          ORDER_TRACK_UNAVAILABLE_MESSAGE,
        );
      }
      throw createApiErrorFromPayload(
        response.status,
        raw,
        ORDER_TRACK_UNAVAILABLE_MESSAGE,
      );
    }

    const data = unwrapApiData<
      TrackedOrder & {
        totalAmount?: number | string;
        items?: Array<
          TrackedOrderItem & { price?: number | string; product?: string | null }
        >;
      }
    >(raw);

    if (!data || !data.id) {
      throw new ApiError({
        status: 400,
        message: ORDER_TRACK_VERIFY_FAILED_MESSAGE,
      });
    }

    const normalizedItems: TrackedOrderItem[] | undefined = Array.isArray(
      data.items,
    )
      ? data.items.map((item) => ({
          ...item,
          name: item.name ?? item.product ?? undefined,
          price: Number(item.price ?? 0),
          quantity: Number(item.quantity ?? 0),
        }))
      : undefined;

    const paymentSessionToken =
      typeof data.paymentSessionToken === "string" &&
      data.paymentSessionToken.trim().length > 0
        ? data.paymentSessionToken.trim()
        : undefined;

    return {
      ...data,
      total: Number(data.totalAmount ?? data.total ?? 0),
      trackingNumber: data.trackingNumber ?? data.cargoTrackingCode ?? null,
      items: normalizedItems,
      ...(paymentSessionToken ? { paymentSessionToken } : {}),
    };
  },

  async getOrders(): Promise<Order[]> {
    const response = await authFetch(`${API_BASE_URL}/store/orders`, {
      cache: "no-store",
    });

    if (response.status === 401) {
      return [];
    }

    const raw = await safeParseJson(response);
    assertResponseOk(response, raw, "Siparişler yüklenemedi.");

    const data = unwrapApiData<Order[]>(raw);
    return Array.isArray(data) ? data : [];
  },

  async getPaymentStatus(
    orderId: string,
    options?: PaymentAuthOptions,
  ): Promise<PaymentStatusInfo | null> {
    const hasAccessToken = Boolean(getAccessToken());
    const explicitGuestToken = options?.paymentSessionToken?.trim() || null;
    const shouldUsePaymentSession =
      Boolean(explicitGuestToken) ||
      Boolean(options?.isGuest) ||
      (!hasAccessToken && Boolean(getPaymentSessionToken(orderId)));

    let response: Response;

    if (shouldUsePaymentSession) {
      const sessionToken =
        explicitGuestToken || getPaymentSessionToken(orderId);
      if (!sessionToken) {
        return null;
      }

      // Guest payment status calls MUST send X-Payment-Session and NO Authorization header.
      response = await fetch(
        `${API_BASE_URL}/store/orders/${encodeURIComponent(orderId)}/payment-status`,
        {
          method: "GET",
          headers: {
            "X-Payment-Session": sessionToken,
          },
          cache: "no-store",
        },
      );
    } else {
      response = await authFetch(
        `${API_BASE_URL}/store/orders/${encodeURIComponent(orderId)}/payment-status`,
        {
          method: "GET",
          cache: "no-store",
        },
      );
    }

    if (response.status === 401) {
      if (shouldUsePaymentSession) {
        clearPaymentSessionToken(orderId);
      }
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
    let response: Response;
    try {
      response = await authFetch(
        `${API_BASE_URL}/store/orders/${encodeURIComponent(orderId)}/cancel-pending`,
        {
          method: "POST",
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
    const response = await authFetch(
      `${API_BASE_URL}/store/orders/${encodeURIComponent(orderId)}/return`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
    );

    const raw = await safeParseJson(response);
    assertResponseOk(response, raw, "İade talebi oluşturulamadı.");

    return (unwrapApiData<ReturnResponse>(raw) ?? {}) as ReturnResponse;
  },

  async downloadInvoicePdf(
    orderId: string,
    orderNumber?: string,
  ): Promise<InvoiceDownloadResult | null> {
    const response = await authFetch(
      `${API_BASE_URL}/store/orders/${encodeURIComponent(orderId)}/invoice/pdf`,
      {
        method: "GET",
      },
    );

    if (response.status === 401) {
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
