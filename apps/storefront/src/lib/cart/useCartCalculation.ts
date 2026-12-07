"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import {
  isApiError,
  storeApi,
  type CartCalculation,
  type CartCalculationItem,
  type CartUnavailableItem,
} from "@/lib/api";
import { useCart, type CartItem } from "@/lib/CartContext";

export interface ResolvedCartLinePricing {
  unitPrice: number;
  lineTotal: number;
}

export interface ApplyCouponCodeResult {
  success: boolean;
  message: string;
}

interface ResolvedCartCalculationState {
  key: string;
  summary: CartCalculation | null;
  error: string | null;
}

export function useCartCalculation() {
  const { items, hydrated, coupon, syncServerItems, applyCoupon } = useCart();
  const [resolvedState, setResolvedState] =
    useState<ResolvedCartCalculationState | null>(null);
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);
  const [invalidatedCouponNotice, setInvalidatedCouponNotice] = useState<
    string | null
  >(null);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const lastNotifiedInvalidCouponRef = useRef<string | null>(null);

  const clearInvalidatedCouponNotice = useCallback(() => {
    setInvalidatedCouponNotice(null);
    lastNotifiedInvalidCouponRef.current = null;
  }, []);

  const refreshCartCalculation = useCallback(() => {
    setRefreshNonce((prev) => prev + 1);
  }, []);

  const requestItems = useMemo(
    () =>
      items
        .filter((item) => Boolean(item.variantId))
        .map((item) => ({
          variantId: item.variantId,
          quantity: item.quantity,
        })),
    [items],
  );

  const appliedCouponCode = coupon?.code?.trim() || undefined;

  const targetKey = useMemo(
    () =>
      JSON.stringify({
        items: requestItems,
        coupon: appliedCouponCode ?? null,
        refreshNonce,
      }),
    [requestItems, appliedCouponCode, refreshNonce],
  );

  const latestRequestItemsRef = useRef(requestItems);
  const latestRefreshNonceRef = useRef(refreshNonce);
  useEffect(() => {
    latestRequestItemsRef.current = requestItems;
    latestRefreshNonceRef.current = refreshNonce;
  }, [requestItems, refreshNonce]);

  const hasItems = requestItems.length > 0;

  useEffect(() => {
    if (!hydrated || !hasItems) {
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    const calculateServerCart = async () => {
      try {
        const summary = await storeApi.calculateCart(
          requestItems,
          appliedCouponCode,
          { signal: controller.signal },
        );
        if (!cancelled) {
          setResolvedState({
            key: targetKey,
            summary,
            error: null,
          });
          syncServerItems(summary.items);

          if (appliedCouponCode && summary.couponError) {
            const notice = `Kupon artık geçerli değil: ${summary.couponError}`;
            setInvalidatedCouponNotice(notice);
            const notificationKey = `${appliedCouponCode}:${summary.couponError}`;
            if (lastNotifiedInvalidCouponRef.current !== notificationKey) {
              lastNotifiedInvalidCouponRef.current = notificationKey;
              toast.info(notice);
            }
            applyCoupon(null);
          } else if (appliedCouponCode && summary.coupon && !summary.couponError) {
            setInvalidatedCouponNotice(null);
            lastNotifiedInvalidCouponRef.current = null;
          }
        }
      } catch (err) {
        if (cancelled || controller.signal.aborted) return;
        console.error("Sepet tutarı hesaplanamadı:", err);
        setResolvedState({
          key: targetKey,
          summary: null,
          error:
            isApiError(err) && err.message
              ? err.message
              : "Sepet tutarı şu anda hesaplanamadı. Lütfen tekrar deneyin.",
        });
      }
    };

    void calculateServerCart();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    hydrated,
    hasItems,
    targetKey,
    requestItems,
    appliedCouponCode,
    applyCoupon,
    syncServerItems,
  ]);

  const applyCouponCode = useCallback(
    async (rawCode: string): Promise<ApplyCouponCodeResult> => {
      const code = rawCode.trim().toUpperCase();
      if (!code) {
        return { success: false, message: "Lütfen bir indirim kodu girin." };
      }

      const currentItems = latestRequestItemsRef.current;
      if (currentItems.length === 0) {
        return { success: false, message: "Sepetinizde ürün bulunmuyor." };
      }

      setIsApplyingCoupon(true);
      setInvalidatedCouponNotice(null);
      lastNotifiedInvalidCouponRef.current = null;
      try {
        const summary = await storeApi.calculateCart(currentItems, code);
        syncServerItems(summary.items);

        if (summary.coupon && !summary.couponError) {
          const appliedCode = summary.coupon.code || code;
          const normalizedDiscountType =
            summary.coupon.discountType === "PERCENTAGE"
              ? "percentage"
              : "fixed";
          const nextKey = JSON.stringify({
            items: currentItems,
            coupon: appliedCode,
            refreshNonce: latestRefreshNonceRef.current,
          });
          setResolvedState({
            key: nextKey,
            summary,
            error: null,
          });
          applyCoupon({
            code: appliedCode,
            valid: true,
            discount: Number(
              summary.coupon.discountValue ?? summary.discount ?? 0,
            ),
            discountType: normalizedDiscountType,
            message: "Kupon başarıyla uygulandı!",
          });
          return {
            success: true,
            message: "Kupon başarıyla uygulandı!",
          };
        }

        const errorMessage =
          summary.couponError || "Geçersiz veya kullanılamayan kupon kodu.";
        return {
          success: false,
          message: errorMessage,
        };
      } catch (err) {
        const message =
          isApiError(err) && err.message
            ? err.message
            : "Kupon doğrulanamadı. Lütfen tekrar deneyin.";
        return {
          success: false,
          message,
        };
      } finally {
        setIsApplyingCoupon(false);
      }
    },
    [applyCoupon, syncServerItems],
  );

  const isCurrentResolution = resolvedState?.key === targetKey;
  const isCalculatingCart = hydrated && hasItems && !isCurrentResolution;
  const cartSummary = hasItems ? (resolvedState?.summary ?? null) : null;
  const calculationError =
    hasItems && isCurrentResolution ? (resolvedState?.error ?? null) : null;

  const calculatedItemsByVariantId = useMemo(() => {
    const map = new Map<string, CartCalculationItem>();
    if (!cartSummary) return map;
    for (const item of cartSummary.items) {
      map.set(item.variantId, item);
    }
    return map;
  }, [cartSummary]);

  const unavailableItems = useMemo<CartUnavailableItem[]>(
    () => cartSummary?.unavailableItems ?? [],
    [cartSummary],
  );

  const unavailableItemsByVariantId = useMemo(() => {
    const map = new Map<string, CartUnavailableItem>();
    for (const item of unavailableItems) {
      map.set(item.variantId, item);
    }
    return map;
  }, [unavailableItems]);

  const getLinePricing = useCallback(
    (item: CartItem): ResolvedCartLinePricing => {
      const serverItem = calculatedItemsByVariantId.get(item.variantId);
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

  const hasInvalidCoupon =
    Boolean(cartSummary?.couponError) || Boolean(coupon && !coupon.valid);

  return {
    cartSummary,
    isCalculatingCart,
    calculationError,
    isApplyingCoupon,
    hasInvalidCoupon,
    invalidatedCouponNotice: hasItems ? invalidatedCouponNotice : null,
    clearInvalidatedCouponNotice,
    unavailableItems,
    unavailableItemsByVariantId,
    hasUnavailableItems: unavailableItems.length > 0,
    applyCouponCode,
    getLinePricing,
    refreshCartCalculation,
  };
}
