"use client";

import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import { toast } from "sonner";

import type { CartCalculationItem } from "@/lib/api";
import { MAX_CART_LINES } from "./cart/availability";
import {
  addCartItemWithResult,
  removeCartItem,
  syncCartItemsFromServer,
  updateCartItemQuantity,
} from "./cart/cartItems";
import { calculateItemCount, calculateSubtotal } from "./cart/calculations";
import {
  clearCartStore,
  consumeDroppedLegacyCartCount,
  getCartClientSnapshot,
  getCartServerSnapshot,
  mutateCartItems,
  setCartCoupon,
  subscribeCartStore,
} from "./cart/cartStore";
import { AddCartItemInput, CartContextValue, CouponData } from "./cart/types";

export type { CartItem, CouponData } from "./cart/types";

const CartContext = createContext<CartContextValue | undefined>(undefined);

export const CartProvider = ({ children }: { children: ReactNode }) => {
  const snapshot = useSyncExternalStore(
    subscribeCartStore,
    getCartClientSnapshot,
    getCartServerSnapshot,
  );

  useEffect(() => {
    if (!snapshot.hydrated) return;
    const droppedCount = consumeDroppedLegacyCartCount();
    if (droppedCount > 0) {
      toast.info(
        droppedCount === 1
          ? "Sepetinizdeki eksik varyant bilgisine sahip 1 eski ürün kaldırıldı."
          : `Sepetinizdeki eksik varyant bilgisine sahip ${droppedCount} eski ürün kaldırıldı.`,
      );
    }
  }, [snapshot.hydrated]);

  const addItem = useCallback((item: AddCartItemInput): boolean => {
    let wasAdded = false;
    let clampedToLimit = false;
    let limitReason: "INVALID_VARIANT" | "MAX_LINES" | "MAX_QUANTITY" | undefined;

    mutateCartItems((currentItems) => {
      const result = addCartItemWithResult(currentItems, item);
      wasAdded = result.added;
      clampedToLimit = result.clampedToLimit;
      limitReason = result.limitReachedReason;
      return result.items;
    });

    if (limitReason === "INVALID_VARIANT") {
      toast.error("Lütfen geçerli bir beden ve renk seçeneği belirleyin.");
      return false;
    }

    if (limitReason === "MAX_LINES") {
      toast.error(
        `Sepetinize en fazla ${MAX_CART_LINES} farklı ürün ekleyebilirsiniz.`,
      );
      return false;
    }

    if (!wasAdded && limitReason === "MAX_QUANTITY") {
      toast.info("Bu ürün için maksimum adet sınırına ulaştınız.");
      return false;
    }

    if (clampedToLimit) {
      toast.info(`${item.name} maksimum stok sınırına göre sepete eklendi.`, {
        description: item.variant ? `Varyant: ${item.variant}` : undefined,
      });
      return true;
    }

    toast.success(`${item.name} sepete eklendi`, {
      description: item.variant ? `Varyant: ${item.variant}` : undefined,
    });
    return true;
  }, []);

  const removeItem = useCallback((id: string) => {
    mutateCartItems((currentItems) => removeCartItem(currentItems, id));
  }, []);

  const updateQuantity = useCallback(
    (id: string, quantity: number, maxStockOverride?: number) => {
      mutateCartItems((currentItems) =>
        updateCartItemQuantity(currentItems, id, quantity, maxStockOverride),
      );
    },
    [],
  );

  const syncServerItems = useCallback((serverItems: CartCalculationItem[]) => {
    mutateCartItems((currentItems) =>
      syncCartItemsFromServer(currentItems, serverItems),
    );
  }, []);

  const clearCart = useCallback(() => {
    clearCartStore();
  }, []);

  const applyCoupon = useCallback((newCoupon: CouponData | null) => {
    setCartCoupon(newCoupon);
  }, []);

  const value = useMemo<CartContextValue>(
    () => ({
      items: snapshot.items,
      hydrated: snapshot.hydrated,
      addItem,
      removeItem,
      updateQuantity,
      syncServerItems,
      clearCart,
      itemCount: calculateItemCount(snapshot.items),
      subtotal: calculateSubtotal(snapshot.items),
      coupon: snapshot.coupon,
      applyCoupon,
    }),
    [
      addItem,
      applyCoupon,
      clearCart,
      removeItem,
      snapshot.coupon,
      snapshot.hydrated,
      snapshot.items,
      syncServerItems,
      updateQuantity,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used within CartProvider");
  return context;
};
