import { normalizeUnavailableItems } from "@/lib/cart/unavailableItems";
import { getAuthHeaders } from "./authStorage";
import { API_BASE_URL } from "./config";
import { assertResponseOk, safeParseJson, unwrapApiData } from "./http";
import {
  CartCalculation,
  CartCalculationItem,
  CartCalculationRequestItem,
  ShippingInfo,
} from "./types";

const MAX_CART_LINE_QUANTITY_FALLBACK = 20;

function normalizeCalculationItems(raw: unknown): CartCalculationItem[] {
  if (!Array.isArray(raw)) return [];

  return raw
    .map((entry): CartCalculationItem | null => {
      if (!entry || typeof entry !== "object") return null;
      const record = entry as Record<string, unknown>;
      const variantId =
        typeof record.variantId === "string" ? record.variantId : "";
      if (!variantId) return null;

      const parsedStock = Number(record.availableStock);
      const availableStock =
        Number.isFinite(parsedStock) && parsedStock >= 0
          ? Math.floor(parsedStock)
          : MAX_CART_LINE_QUANTITY_FALLBACK;

      return {
        variantId,
        quantity: Math.max(1, Math.floor(Number(record.quantity ?? 1))),
        unitPrice: Number(record.unitPrice ?? 0),
        total: Number(record.total ?? 0),
        availableStock,
        product: record.product as CartCalculationItem["product"],
        variant: record.variant as CartCalculationItem["variant"],
      };
    })
    .filter((item): item is CartCalculationItem => item !== null);
}

export async function getShippingInfoServer(): Promise<ShippingInfo | null> {
  try {
    const response = await fetch(`${API_BASE_URL}/store/shipping-info`, {
      next: { revalidate: 300 },
    });
    if (!response.ok) {
      return null;
    }
    const raw = await safeParseJson(response);
    const payload = unwrapApiData<Record<string, unknown>>(raw);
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
      const raw = await safeParseJson(response);
      const payload = unwrapApiData<Record<string, unknown>>(raw);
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
    options?: { signal?: AbortSignal },
  ): Promise<CartCalculation> {
    const trimmedCoupon = couponCode?.trim() || undefined;
    const query = trimmedCoupon
      ? `?coupon=${encodeURIComponent(trimmedCoupon)}`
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
          ...(trimmedCoupon ? { couponCode: trimmedCoupon } : {}),
        }),
        cache: "no-store",
        signal: options?.signal,
      },
    );

    const raw = await safeParseJson(response);
    assertResponseOk(response, raw, "Sepet tutarı hesaplanamadı.");

    const payload = unwrapApiData<Record<string, unknown>>(raw) ?? {};

    return {
      items: normalizeCalculationItems(payload.items),
      unavailableItems: normalizeUnavailableItems(payload.unavailableItems),
      subtotal: Number(payload.subtotal ?? 0),
      discount: Number(payload.discount ?? 0),
      coupon: (payload.coupon as CartCalculation["coupon"]) ?? null,
      couponError:
        typeof payload.couponError === "string" && payload.couponError.trim()
          ? payload.couponError.trim()
          : null,
      shippingCost: Number(payload.shippingCost ?? 0),
      total: Number(payload.total ?? 0),
      freeShippingThreshold: Number(payload.freeShippingThreshold ?? 0),
      remainingForFreeShipping: Number(payload.remainingForFreeShipping ?? 0),
    };
  },
};
