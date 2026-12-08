import { clampCartQuantity, MAX_CART_LINE_QUANTITY } from "./availability";
import { CartItem, CouponData } from "./types";

export const CART_STORAGE_KEY = "peyker-cart";
export const COUPON_STORAGE_KEY = "peyker-coupon";
const PENDING_PAYMENT_ORDER_ID_KEY = "pendingPaymentOrderId";

const canUseStorage = () => typeof window !== "undefined";

export interface CartStorageReadResult {
  items: CartItem[];
  droppedLegacyCount: number;
}

function normalizeStoredCartItem(raw: unknown): CartItem | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;

  const variantId =
    typeof record.variantId === "string" ? record.variantId.trim() : "";
  if (!variantId) {
    return null;
  }

  const productId =
    typeof record.productId === "string" && record.productId.trim()
      ? record.productId.trim()
      : "";
  const id =
    typeof record.id === "string" && record.id.trim()
      ? record.id.trim()
      : productId
        ? `${productId}-${variantId}`
        : variantId;
  const name = typeof record.name === "string" ? record.name : "";
  const price = Number(record.price);
  const image = typeof record.image === "string" ? record.image : "";
  const rawMaxStock =
    typeof record.maxStock === "number" &&
    Number.isFinite(record.maxStock) &&
    record.maxStock >= 1
      ? Math.min(Math.floor(record.maxStock), MAX_CART_LINE_QUANTITY)
      : undefined;
  const quantity = clampCartQuantity(Number(record.quantity ?? 1), rawMaxStock);
  const variant =
    typeof record.variant === "string" && record.variant.trim()
      ? record.variant.trim()
      : undefined;

  return {
    id,
    productId: productId || id,
    variantId,
    name,
    price: Number.isFinite(price) ? price : 0,
    image,
    quantity,
    ...(rawMaxStock !== undefined ? { maxStock: rawMaxStock } : {}),
    ...(variant !== undefined ? { variant } : {}),
  };
}

function mergeStoredCartItem(existing: CartItem, incoming: CartItem): CartItem {
  const mergedMaxStock =
    existing.maxStock !== undefined && incoming.maxStock !== undefined
      ? Math.min(existing.maxStock, incoming.maxStock, MAX_CART_LINE_QUANTITY)
      : existing.maxStock ?? incoming.maxStock;

  const mergedQuantity = clampCartQuantity(
    existing.quantity + incoming.quantity,
    mergedMaxStock,
  );

  return {
    ...existing,
    productId: existing.productId || incoming.productId,
    name: existing.name || incoming.name,
    price: existing.price > 0 ? existing.price : incoming.price,
    image: existing.image || incoming.image,
    quantity: mergedQuantity,
    ...(mergedMaxStock !== undefined ? { maxStock: mergedMaxStock } : {}),
    ...(existing.variant || incoming.variant
      ? { variant: existing.variant || incoming.variant }
      : {}),
  };
}

export const readCartItemsWithMigration = (): CartStorageReadResult => {
  if (!canUseStorage()) {
    return { items: [], droppedLegacyCount: 0 };
  }

  let saved: string | null = null;
  try {
    saved = window.localStorage.getItem(CART_STORAGE_KEY);
  } catch {
    return { items: [], droppedLegacyCount: 0 };
  }

  if (!saved) {
    return { items: [], droppedLegacyCount: 0 };
  }

  try {
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) {
      return { items: [], droppedLegacyCount: 0 };
    }

    const validItems: CartItem[] = [];
    const indexByVariantId = new Map<string, number>();
    let droppedLegacyCount = 0;
    let mergedDuplicates = false;

    for (const entry of parsed) {
      const normalized = normalizeStoredCartItem(entry);
      if (!normalized) {
        droppedLegacyCount += 1;
        continue;
      }

      const existingIndex = indexByVariantId.get(normalized.variantId);
      if (existingIndex !== undefined) {
        validItems[existingIndex] = mergeStoredCartItem(
          validItems[existingIndex],
          normalized,
        );
        mergedDuplicates = true;
      } else {
        indexByVariantId.set(normalized.variantId, validItems.length);
        validItems.push(normalized);
      }
    }

    if (droppedLegacyCount > 0 || mergedDuplicates) {
      writeCartItems(validItems);
    }

    return { items: validItems, droppedLegacyCount };
  } catch (error) {
    console.error("Cart parse error:", error);
    return { items: [], droppedLegacyCount: 0 };
  }
};

export const readCartItems = (): CartItem[] =>
  readCartItemsWithMigration().items;

export const writeCartItems = (items: CartItem[]): void => {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
};

export const readCoupon = (): CouponData | null => {
  if (!canUseStorage()) return null;

  try {
    const saved = window.localStorage.getItem(COUPON_STORAGE_KEY);
    if (!saved) return null;
    const parsed = JSON.parse(saved) as CouponData | null;
    if (!parsed || typeof parsed.code !== "string" || !parsed.code.trim()) {
      return null;
    }
    return parsed;
  } catch (error) {
    console.error("Coupon parse error:", error);
    return null;
  }
};

export const writeCoupon = (coupon: CouponData | null): void => {
  if (!canUseStorage()) return;

  try {
    if (coupon) {
      window.localStorage.setItem(COUPON_STORAGE_KEY, JSON.stringify(coupon));
      return;
    }

    window.localStorage.removeItem(COUPON_STORAGE_KEY);
  } catch {
    // Ignore storage write errors
  }
};

export const clearCartStorage = (): void => {
  if (!canUseStorage()) return;
  try {
    window.localStorage.removeItem(CART_STORAGE_KEY);
    window.localStorage.removeItem(COUPON_STORAGE_KEY);
  } catch {
    // Ignore storage remove errors
  }
  clearPendingPaymentOrderId();
};

export type PendingPaymentOrderSource = "checkout" | "track";

export interface PendingPaymentOrderRecord {
  orderId: string;
  cartSignature: string | null;
  source: PendingPaymentOrderSource;
}

export const readPendingPaymentOrder = (): PendingPaymentOrderRecord | null => {
  if (!canUseStorage()) return null;

  try {
    const raw = window.sessionStorage.getItem(PENDING_PAYMENT_ORDER_ID_KEY);
    if (!raw) return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;

    if (trimmed.startsWith("{")) {
      try {
        const parsed = JSON.parse(trimmed) as {
          orderId?: unknown;
          cartSignature?: unknown;
          source?: unknown;
        } | null;
        if (
          parsed &&
          typeof parsed.orderId === "string" &&
          parsed.orderId.trim()
        ) {
          const source: PendingPaymentOrderSource =
            parsed.source === "track" ? "track" : "checkout";
          return {
            orderId: parsed.orderId.trim(),
            cartSignature:
              typeof parsed.cartSignature === "string" &&
              parsed.cartSignature.length > 0
                ? parsed.cartSignature
                : null,
            source,
          };
        }
        return null;
      } catch {
        return null;
      }
    }

    return {
      orderId: trimmed,
      cartSignature: null,
      source: "checkout",
    };
  } catch {
    return null;
  }
};

export const writePendingPaymentOrder = (
  orderId: string,
  cartSignature?: string | null,
  source?: PendingPaymentOrderSource,
): void => {
  if (!canUseStorage()) return;
  const normalizedOrderId = orderId.trim();
  if (!normalizedOrderId) return;

  const existing = readPendingPaymentOrder();
  const isSameExisting = Boolean(
    existing && existing.orderId === normalizedOrderId,
  );

  let resolvedSignature: string | null =
    typeof cartSignature === "string" && cartSignature.length > 0
      ? cartSignature
      : null;

  if (cartSignature === undefined && isSameExisting && existing) {
    resolvedSignature = existing.cartSignature;
  }

  const resolvedSource: PendingPaymentOrderSource =
    source ?? (isSameExisting && existing ? existing.source : "checkout");

  try {
    const record: PendingPaymentOrderRecord = {
      orderId: normalizedOrderId,
      cartSignature: resolvedSignature,
      source: resolvedSource,
    };
    window.sessionStorage.setItem(
      PENDING_PAYMENT_ORDER_ID_KEY,
      JSON.stringify(record),
    );
  } catch {
    // Ignore storage access errors
  }
};

export const readPendingPaymentOrderId = (): string | null =>
  readPendingPaymentOrder()?.orderId ?? null;

export const writePendingPaymentOrderId = (
  orderId: string,
  cartSignature?: string | null,
  source?: PendingPaymentOrderSource,
): void => {
  writePendingPaymentOrder(orderId, cartSignature, source);
};

export const clearPendingPaymentOrderId = (): void => {
  if (!canUseStorage()) return;

  try {
    window.sessionStorage.removeItem(PENDING_PAYMENT_ORDER_ID_KEY);
  } catch {
    // Ignore storage access errors
  }
};
