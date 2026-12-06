import { getAuthHeaders } from "./authStorage";
import { API_BASE_URL } from "./config";
import {
  CartCalculation,
  CartCalculationRequestItem,
  ShippingInfo,
} from "./types";

export async function getShippingInfoServer(): Promise<ShippingInfo | null> {
  try {
    const response = await fetch(`${API_BASE_URL}/store/shipping-info`, {
      next: { revalidate: 300 },
    });
    if (!response.ok) {
      return null;
    }
    const data = await response.json();
    const payload = data?.data ?? data;
    const freeShippingThreshold = Number(payload?.freeShippingThreshold);
    const shippingCost = Number(payload?.shippingCost);
    if (
      !Number.isFinite(freeShippingThreshold) ||
      !Number.isFinite(shippingCost)
    ) {
      return null;
    }
    return {
      freeShippingThreshold,
      shippingCost,
    };
  } catch {
    return null;
  }
}

export const cartService = {
  getShippingInfoServer,
  async getShippingInfo(): Promise<ShippingInfo | null> {
    try {
      const response = await fetch(`${API_BASE_URL}/store/shipping-info`, {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      if (!response.ok) {
        return null;
      }
      const data = await response.json();
      const payload = data?.data ?? data;
      const freeShippingThreshold = Number(payload?.freeShippingThreshold);
      const shippingCost = Number(payload?.shippingCost);
      if (
        !Number.isFinite(freeShippingThreshold) ||
        !Number.isFinite(shippingCost)
      ) {
        return null;
      }
      return {
        freeShippingThreshold,
        shippingCost,
      };
    } catch (error) {
      console.error("Failed to fetch shipping info:", error);
      return null;
    }
  },

  async calculateCart(
    items: CartCalculationRequestItem[],
    couponCode?: string,
  ): Promise<CartCalculation> {
    try {
      const query = couponCode
        ? `?coupon=${encodeURIComponent(couponCode)}`
        : "";
      const response = await fetch(
        `${API_BASE_URL}/store/cart/calculate${query}`,
        {
          method: "POST",
          headers: getAuthHeaders(true),
          body: JSON.stringify({
            items: items.map((item) => ({
              variantId: item.variantId,
              quantity: item.quantity,
            })),
            ...(couponCode ? { couponCode } : {}),
          }),
          cache: "no-store",
        },
      );
      const data = await response.json();
      if (!response.ok) {
        const rawMessage = data?.message;
        const message = Array.isArray(rawMessage)
          ? rawMessage[0]
          : rawMessage;
        throw new Error(message || "Sepet hesaplanamadı");
      }
      const payload = data?.data ?? data;
      return {
        items: Array.isArray(payload?.items) ? payload.items : [],
        subtotal: Number(payload?.subtotal ?? 0),
        discount: Number(payload?.discount ?? 0),
        coupon: payload?.coupon ?? null,
        couponError:
          typeof payload?.couponError === "string" && payload.couponError.trim()
            ? payload.couponError
            : null,
        shippingCost: Number(payload?.shippingCost ?? 0),
        total: Number(payload?.total ?? 0),
        freeShippingThreshold: Number(payload?.freeShippingThreshold ?? 0),
        remainingForFreeShipping: Number(
          payload?.remainingForFreeShipping ?? 0,
        ),
      };
    } catch (error) {
      console.error("Failed to calculate cart:", error);
      throw error;
    }
  },
};
