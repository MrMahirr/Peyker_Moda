import { getAccessToken } from "@/lib/auth/tokenStore";
import {
  clearPaymentSessionToken,
  getPaymentSessionToken,
} from "@/lib/payment/paymentSession";
import { ApiError, createApiErrorFromPayload } from "./apiError";
import { API_BASE_URL } from "./config";
import { parsePaymentPresentation, type PaymentPresentation } from "@/lib/payment/presentation";
import { authFetch, safeParseJson } from "./http";
import {
  CheckoutData,
  OrderResult,
  PaymentAuthOptions,
  PaymentConfig,
} from "./types";

export const PAYMENT_SESSION_EXPIRED_CODE = "PAYMENT_SESSION_EXPIRED";
export const PAYMENT_SESSION_EXPIRED_MESSAGE =
  "Ödeme oturumunuzun süresi doldu. Sipariş takibi üzerinden doğrulama kodu alarak ödemenize devam edebilirsiniz.";

export interface CreateOrderOptions {
  idempotencyKey?: string;
  isGuest?: boolean;
}

export interface InitializePaymentInput extends PaymentAuthOptions {
  orderId: string;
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
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (options?.idempotencyKey) {
      headers["Idempotency-Key"] = options.idempotencyKey;
    }

    const useGuestFetch = Boolean(options?.isGuest) || !getAccessToken();
    const response = useGuestFetch
      ? await fetch(`${API_BASE_URL}/store/checkout`, {
          method: "POST",
          headers,
          body: JSON.stringify(checkoutData),
          cache: "no-store",
        })
      : await authFetch(`${API_BASE_URL}/store/checkout`, {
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
      accountExists?: unknown;
      paymentSessionToken?: unknown;
    } | null;
    const payload = record?.data ?? record;
    const order = (payload?.order ?? payload ?? {}) as Record<string, unknown>;

    const accountExists = payload?.accountExists === true;
    const paymentSessionToken =
      typeof payload?.paymentSessionToken === "string" &&
      payload.paymentSessionToken.trim().length > 0
        ? payload.paymentSessionToken.trim()
        : undefined;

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
      ...(accountExists ? { accountExists: true } : {}),
      ...(paymentSessionToken ? { paymentSessionToken } : {}),
    };
  },

  async initializePayment(
    data: InitializePaymentInput,
  ): Promise<{ token: string; presentation: PaymentPresentation }> {
    const hasAccessToken = Boolean(getAccessToken());
    const explicitGuestToken = data.paymentSessionToken?.trim() || null;
    const shouldUsePaymentSession =
      Boolean(explicitGuestToken) ||
      Boolean(data.isGuest) ||
      (!hasAccessToken && Boolean(getPaymentSessionToken(data.orderId)));

    let response: Response;

    if (shouldUsePaymentSession) {
      const sessionToken =
        explicitGuestToken || getPaymentSessionToken(data.orderId);
      if (!sessionToken) {
        throw new ApiError({
          status: 401,
          code: PAYMENT_SESSION_EXPIRED_CODE,
          message: PAYMENT_SESSION_EXPIRED_MESSAGE,
        });
      }

      // Guest payment calls MUST send X-Payment-Session and NO Authorization header.
      response = await fetch(`${API_BASE_URL}/payments/initialize`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Payment-Session": sessionToken,
        },
        body: JSON.stringify({ orderId: data.orderId }),
        cache: "no-store",
      });
    } else {
      response = await authFetch(`${API_BASE_URL}/payments/initialize`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ orderId: data.orderId }),
      });
    }

    const result = await safeParseJson(response);

    if (!response.ok) {
      if (shouldUsePaymentSession && response.status === 401) {
        clearPaymentSessionToken(data.orderId);
        throw createApiErrorFromPayload(
          401,
          {
            ...(result && typeof result === "object" ? result : {}),
            code: PAYMENT_SESSION_EXPIRED_CODE,
          },
          PAYMENT_SESSION_EXPIRED_MESSAGE,
        );
      }

      throw createApiErrorFromPayload(
        response.status,
        result,
        "Ödeme başlatılamadı.",
      );
    }

    const record = result as {
      data?: { token?: unknown; paymentPageUrl?: unknown; presentation?: unknown };
      token?: string;
      paymentPageUrl?: unknown;
      presentation?: unknown;
    } | null;
    const payload = record?.data ?? record;
    const paymentPageUrl =
      typeof payload?.paymentPageUrl === "string" ? payload.paymentPageUrl : "";
    const presentation = parsePaymentPresentation(
      payload?.presentation,
      paymentPageUrl,
    );

    return {
      token: String(payload?.token ?? ""),
      presentation,
    };
  },
};
