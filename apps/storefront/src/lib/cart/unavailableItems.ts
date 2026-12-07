import type { ApiError } from "@/lib/api/apiError";
import type { CartUnavailableItem, CartUnavailableReason } from "@/lib/api/types";

export const CART_ITEMS_UNAVAILABLE_CODE = "CART_ITEMS_UNAVAILABLE";

export const VALID_UNAVAILABLE_REASONS: ReadonlySet<CartUnavailableReason> =
  new Set<CartUnavailableReason>([
    "NOT_FOUND",
    "INACTIVE",
    "OUT_OF_STOCK",
    "INSUFFICIENT_STOCK",
  ]);

function isValidUnavailableReason(
  value: unknown,
): value is CartUnavailableReason {
  return (
    typeof value === "string" &&
    VALID_UNAVAILABLE_REASONS.has(value as CartUnavailableReason)
  );
}

function toNonNegativeInt(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
}

export function normalizeUnavailableItems(
  raw: unknown,
  fallbackMessage = "Bu ürün şu anda satın alınamıyor.",
): CartUnavailableItem[] {
  if (!Array.isArray(raw)) return [];

  return raw
    .map((entry): CartUnavailableItem | null => {
      if (!entry || typeof entry !== "object") return null;
      const record = entry as Record<string, unknown>;
      const variantId =
        typeof record.variantId === "string" ? record.variantId.trim() : "";
      if (!variantId) return null;

      const reason: CartUnavailableReason = isValidUnavailableReason(
        record.reason,
      )
        ? record.reason
        : "NOT_FOUND";

      return {
        variantId,
        reason,
        requestedQuantity: toNonNegativeInt(record.requestedQuantity),
        availableStock: toNonNegativeInt(record.availableStock),
        productName:
          typeof record.productName === "string" ? record.productName : null,
        message:
          typeof record.message === "string" && record.message.trim()
            ? record.message.trim()
            : fallbackMessage,
      };
    })
    .filter((item): item is CartUnavailableItem => item !== null);
}

export function extractUnavailableItemsFromApiError(
  error: ApiError,
): CartUnavailableItem[] {
  return normalizeUnavailableItems(
    error.data?.unavailableItems,
    "Bu ürün artık satın alınamıyor.",
  );
}
