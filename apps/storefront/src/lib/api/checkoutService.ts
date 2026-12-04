import { getAccessToken, getAuthHeaders } from "./authStorage";
import { API_BASE_URL } from "./config";
import { CheckoutData, OrderResult, PaymentConfig } from "./types";

const extractApiErrorMessage = (
  payload: { message?: string | string[] } | null | undefined,
  fallback: string,
): string => {
  if (!payload?.message) return fallback;
  if (Array.isArray(payload.message)) {
    return payload.message[0] || fallback;
  }
  return payload.message;
};

export const checkoutService = {
  async getPaymentConfig(): Promise<PaymentConfig> {
    try {
      const response = await fetch(`${API_BASE_URL}/payments/config`, {
        cache: "no-store",
      });
      if (!response.ok) {
        return { cardPaymentEnabled: false };
      }
      const result = await response.json();
      const payload = result?.data ?? result;
      return {
        cardPaymentEnabled: Boolean(payload?.cardPaymentEnabled),
      };
    } catch (error) {
      console.error("Failed to fetch payment config:", error);
      return { cardPaymentEnabled: false };
    }
  },

  async createOrder(checkoutData: CheckoutData): Promise<OrderResult> {
    try {
      const headers = getAuthHeaders(true);

      const response = await fetch(`${API_BASE_URL}/store/checkout`, {
        method: "POST",
        headers,
        body: JSON.stringify(checkoutData),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(
          extractApiErrorMessage(data, "Sipariş oluşturulamadı"),
        );
      }
      const payload = data?.data ?? data;
      const order = payload?.order ?? payload;
      return {
        id: String(order?.id ?? ""),
        orderNumber: String(order?.orderNumber ?? ""),
        total: Number(order?.total ?? order?.totalAmount ?? 0),
        status: String(order?.status ?? "PENDING"),
        reservationExpiresAt: order?.reservationExpiresAt ?? null,
        createdAt: String(order?.createdAt ?? new Date().toISOString()),
      };
    } catch (error) {
      console.error("Failed to create order:", error);
      throw error;
    }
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
    const result = await response.json();
    if (!response.ok) {
      throw new Error(
        extractApiErrorMessage(result, "Ödeme başlatılamadı"),
      );
    }
    return (result.data ?? result) as { token: string; paymentPageUrl: string };
  },
};
