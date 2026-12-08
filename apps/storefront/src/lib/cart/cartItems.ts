import type { CartCalculationItem } from "@/lib/api";
import {
  clampCartQuantity,
  MAX_CART_LINE_QUANTITY,
  MAX_CART_LINES,
} from "./availability";
import { AddCartItemInput, CartItem } from "./types";

export interface AddCartItemResult {
  items: CartItem[];
  added: boolean;
  clampedToLimit: boolean;
  limitReachedReason?: "INVALID_VARIANT" | "MAX_LINES" | "MAX_QUANTITY";
}

const resolveMaxStock = (
  incoming?: number,
  existing?: number,
): number | undefined => {
  if (typeof incoming === "number" && Number.isFinite(incoming) && incoming >= 1) {
    return Math.min(Math.floor(incoming), MAX_CART_LINE_QUANTITY);
  }
  if (typeof existing === "number" && Number.isFinite(existing) && existing >= 1) {
    return Math.min(Math.floor(existing), MAX_CART_LINE_QUANTITY);
  }
  return undefined;
};

export const addCartItemWithResult = (
  items: CartItem[],
  item: AddCartItemInput,
): AddCartItemResult => {
  const variantId = typeof item.variantId === "string" ? item.variantId.trim() : "";
  if (!variantId) {
    return {
      items,
      added: false,
      clampedToLimit: false,
      limitReachedReason: "INVALID_VARIANT",
    };
  }

  const quantityToAdd = Math.max(1, Math.floor(Number(item.quantity ?? 1)));
  const existingItem = items.find(
    (currentItem) =>
      currentItem.variantId === variantId || currentItem.id === item.id,
  );

  if (existingItem) {
    const effectiveMaxStock = resolveMaxStock(
      item.maxStock,
      existingItem.maxStock,
    );
    const maxAllowed = effectiveMaxStock ?? MAX_CART_LINE_QUANTITY;
    const requestedTotal = existingItem.quantity + quantityToAdd;
    const clampedQuantity = clampCartQuantity(requestedTotal, effectiveMaxStock);
    const clampedToLimit = requestedTotal > clampedQuantity;

    if (
      clampedQuantity === existingItem.quantity &&
      effectiveMaxStock === existingItem.maxStock
    ) {
      return {
        items,
        added: false,
        clampedToLimit: true,
        limitReachedReason: "MAX_QUANTITY",
      };
    }

    return {
      items: items.map((currentItem) =>
        currentItem.id === existingItem.id
          ? {
              ...currentItem,
              variantId,
              price: item.price,
              quantity: clampedQuantity,
              maxStock: Math.min(maxAllowed, MAX_CART_LINE_QUANTITY),
            }
          : currentItem,
      ),
      added: true,
      clampedToLimit,
      ...(clampedToLimit ? { limitReachedReason: "MAX_QUANTITY" } : {}),
    };
  }

  if (items.length >= MAX_CART_LINES) {
    return {
      items,
      added: false,
      clampedToLimit: true,
      limitReachedReason: "MAX_LINES",
    };
  }

  const effectiveMaxStock = resolveMaxStock(item.maxStock);
  const clampedQuantity = clampCartQuantity(quantityToAdd, effectiveMaxStock);
  const clampedToLimit = quantityToAdd > clampedQuantity;

  return {
    items: [
      ...items,
      {
        ...item,
        variantId,
        quantity: clampedQuantity,
        ...(effectiveMaxStock !== undefined
          ? { maxStock: effectiveMaxStock }
          : {}),
      },
    ],
    added: true,
    clampedToLimit,
    ...(clampedToLimit ? { limitReachedReason: "MAX_QUANTITY" } : {}),
  };
};

export const addCartItem = (
  items: CartItem[],
  item: AddCartItemInput,
): CartItem[] => addCartItemWithResult(items, item).items;

export const removeCartItem = (items: CartItem[], id: string): CartItem[] =>
  items.filter((item) => item.id !== id);

export const updateCartItemQuantity = (
  items: CartItem[],
  id: string,
  quantity: number,
  maxStockOverride?: number,
): CartItem[] => {
  if (quantity <= 0) {
    return removeCartItem(items, id);
  }

  return items.map((item) => {
    if (item.id !== id) return item;
    const effectiveMaxStock = resolveMaxStock(maxStockOverride, item.maxStock);
    const clampedQuantity = clampCartQuantity(quantity, effectiveMaxStock);
    return {
      ...item,
      quantity: clampedQuantity,
      ...(effectiveMaxStock !== undefined
        ? { maxStock: effectiveMaxStock }
        : {}),
    };
  });
};

export const syncCartItemsFromServer = (
  items: CartItem[],
  serverItems: CartCalculationItem[],
): CartItem[] => {
  if (serverItems.length === 0) return items;

  const byVariantId = new Map<string, CartCalculationItem>();
  for (const serverItem of serverItems) {
    if (serverItem.variantId) {
      byVariantId.set(serverItem.variantId, serverItem);
    }
  }

  let changed = false;
  const nextItems = items.map((item) => {
    const serverItem = byVariantId.get(item.variantId);
    if (!serverItem) {
      return item;
    }

    const nextPrice =
      typeof serverItem.unitPrice === "number" &&
      Number.isFinite(serverItem.unitPrice)
        ? serverItem.unitPrice
        : item.price;

    const nextMaxStock =
      typeof serverItem.availableStock === "number" &&
      Number.isFinite(serverItem.availableStock) &&
      serverItem.availableStock > 0
        ? Math.min(Math.floor(serverItem.availableStock), MAX_CART_LINE_QUANTITY)
        : item.maxStock;

    if (nextPrice !== item.price || nextMaxStock !== item.maxStock) {
      changed = true;
      return {
        ...item,
        price: nextPrice,
        ...(nextMaxStock !== undefined ? { maxStock: nextMaxStock } : {}),
      };
    }

    return item;
  });

  return changed ? nextItems : items;
};
