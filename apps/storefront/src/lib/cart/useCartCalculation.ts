"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  storeApi,
  type CartCalculation,
  type CartCalculationItem,
} from "@/lib/api";
import { useCart, type CartItem } from "@/lib/CartContext";

export interface ResolvedCartLinePricing {
  unitPrice: number;
  lineTotal: number;
}

export function useCartCalculation() {
  const { items, coupon, syncItemPrices } = useCart();
  const [cartSummary, setCartSummary] = useState<CartCalculation | null>(null);
  const [isCalculatingCart, setIsCalculatingCart] = useState(false);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const refreshCartCalculation = useCallback(() => {
    setRefreshNonce((prev) => prev + 1);
  }, []);

  const requestItems = useMemo(
    () =>
      items.map((item) => ({
        variantId: item.variantId || item.id,
        quantity: item.quantity,
      })),
    [items],
  );

  const validCouponCode = coupon?.valid ? coupon.code : undefined;

  const requestKey = useMemo(
    () =>
      JSON.stringify({
        items: requestItems,
        coupon: validCouponCode ?? null,
      }),
    [requestItems, validCouponCode],
  );

  const latestRequestItemsRef = useRef(requestItems);
  latestRequestItemsRef.current = requestItems;

  useEffect(() => {
    if (latestRequestItemsRef.current.length === 0) {
      setCartSummary(null);
      setIsCalculatingCart(false);
      return;
    }

    let cancelled = false;
    const calculateServerCart = async () => {
      setIsCalculatingCart(true);
      try {
        const summary = await storeApi.calculateCart(
          latestRequestItemsRef.current,
          validCouponCode,
        );
        if (!cancelled) {
          setCartSummary(summary);
          const priceByVariantId: Record<string, number> = {};
          for (const serverItem of summary.items) {
            if (serverItem.variantId) {
              priceByVariantId[serverItem.variantId] = Number(
                serverItem.unitPrice,
              );
            }
          }
          syncItemPrices(priceByVariantId);
        }
      } catch (err) {
        console.error("Sepet tutarı hesaplanamadı:", err);
        if (!cancelled) {
          setCartSummary(null);
        }
      } finally {
        if (!cancelled) {
          setIsCalculatingCart(false);
        }
      }
    };

    calculateServerCart();
    return () => {
      cancelled = true;
    };
  }, [requestKey, validCouponCode, syncItemPrices, refreshNonce]);

  const calculatedItemsByVariantId = useMemo(() => {
    const map = new Map<string, CartCalculationItem>();
    if (!cartSummary) return map;
    for (const item of cartSummary.items) {
      map.set(item.variantId, item);
    }
    return map;
  }, [cartSummary]);

  const getLinePricing = useCallback(
    (item: CartItem): ResolvedCartLinePricing => {
      const serverItem = calculatedItemsByVariantId.get(
        item.variantId || item.id,
      );
      if (serverItem) {
        return {
          unitPrice: Number(serverItem.unitPrice),
          lineTotal: Number(serverItem.total),
        };
      }
      return {
        unitPrice: item.price,
        lineTotal: item.price * item.quantity,
      };
    },
    [calculatedItemsByVariantId],
  );

  return {
    cartSummary,
    isCalculatingCart,
    getLinePricing,
    refreshCartCalculation,
  };
}
