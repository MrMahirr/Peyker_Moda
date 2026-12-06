import { createApiErrorFromPayload } from "./apiError";
import { getAccessToken, getAuthHeaders } from "./authStorage";
import { API_BASE_URL } from "./config";
import { CheckoutData, OrderResult, PaymentConfig } from "./types";

async function safeParseJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export interface CreateOrderOptions {
  idempotencyKey?: string;
}

export const checkoutService = {
  async getPaymentConfig(): Promise<PaymentConfig> {
    try {
      const response = await fetch(`${API_BASE_URL}/payments/config`, {
        cache: "no-store",
      });
      if (!response.ok) {
        return { cardPaymentEnabled: false };
      }
      const result = (await safeParseJson(response)) as {
        data?: { cardPaymentEnabled?: unknown };
        cardPaymentEnabled?: unknown;
      } | null;
      const payload = result?.data ?? result;
      return {
        cardPaymentEnabled: Boolean(payload?.cardPaymentEnabled),
      };
    } catch (error) {
      console.error("Failed to fetch payment config:", error);
      return { cardPaymentEnabled: false };
    }
  },

  async createOrder(
    checkoutData: CheckoutData,
    options?: CreateOrderOptions,
  ): Promise<OrderResult> {
    const headers = getAuthHeaders(true);
    if (options?.idempotencyKey) {
      headers["Idempotency-Key"] = options.idempotencyKey;
    }

    const response = await fetch(`${API_BASE_URL}/store/checkout`, {
      method: "POST",
      headers,
      body: JSON.stringify(checkoutData),
    });

    const data = await safeParseJson(response);

    if (!response.ok) {
      throw createApiErrorFromPayload(
        response.status,
        data,
        "Sipariş oluşturulamadı.",
      );
    }

    const record = data as {
      data?: { order?: Record<string, unknown> } & Record<string, unknown>;
      order?: Record<string, unknown>;
    } | null;
    const payload = record?.data ?? record;
    const order = (payload?.order ?? payload ?? {}) as Record<string, unknown>;

    return {
      id: String(order.id ?? ""),
      orderNumber: String(order.orderNumber ?? ""),
      total: Number(order.total ?? order.totalAmount ?? 0),
      status: String(order.status ?? "PENDING"),
      reservationExpiresAt:
        typeof order.reservationExpiresAt === "string"
          ? order.reservationExpiresAt
          : null,
      createdAt: String(order.createdAt ?? new Date().toISOString()),
    };
  },

  async initializePayment(data: {
    orderId: string;
  }): Promise<{ token: string; paymentPageUrl: string }> {
    const token = getAccessToken();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (token) headers.Authorization = `Bearer ${token}`;

    const response = await fetch(`${API_BASE_URL}/payments/initialize`, {
      method: "POST",
      headers,
      body: JSON.stringify({ orderId: data.orderId }),
    });

    const result = await safeParseJson(response);

    if (!response.ok) {
      throw createApiErrorFromPayload(
        response.status,
        result,
        "Ödeme başlatılamadı.",
      );
    }

    const record = result as {
      data?: { token?: string; paymentPageUrl?: string };
      token?: string;
      paymentPageUrl?: string;
    } | null;
    const payload = record?.data ?? record;

    return {
      token: String(payload?.token ?? ""),
      paymentPageUrl: String(payload?.paymentPageUrl ?? ""),
    };
  },
};
