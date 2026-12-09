"use client";

import { AppImage } from "@/components/ui/app-image";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CartCalculation } from "@/lib/api";
import type { CartItem, CouponData } from "@/lib/CartContext";
import type { ResolvedCartLinePricing } from "@/lib/cart/useCartCalculation";
import { formatPrice } from "@/lib/utils";

interface CheckoutOrderSummaryProps {
  items: CartItem[];
  coupon: CouponData | null;
  cartSummary: CartCalculation | null;
  displaySubtotal: number;
  displayDiscount: number;
  displayShipping: number | null;
  displayTotal: number | null;
  isCalculatingCart: boolean;
  calculationError: string | null;
  invalidatedCouponNotice: string | null;
  getLinePricing: (item: CartItem) => ResolvedCartLinePricing;
  onRefreshCalculation: () => void;
  onRemoveCoupon: () => void;
}

export function CheckoutOrderSummary({
  items,
  coupon,
  cartSummary,
  displaySubtotal,
  displayDiscount,
  displayShipping,
  displayTotal,
  isCalculatingCart,
  calculationError,
  invalidatedCouponNotice,
  getLinePricing,
  onRefreshCalculation,
  onRemoveCoupon,
}: CheckoutOrderSummaryProps) {
  return (
    <aside className="flex-shrink-0 lg:w-[380px]">
      <div className="sticky top-32 rounded-xl border border-stone-100 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-lg font-semibold text-stone-900">
          Sipariş Özeti
        </h2>

        <div className="mb-4 max-h-64 space-y-4 overflow-y-auto pr-1">
          {items.map((item) => {
            const { unitPrice, lineTotal } = getLinePricing(item);
            return (
              <div key={item.id} className="flex gap-3">
                <div className="relative h-16 w-16 flex-shrink-0 overflow-hidden rounded-md bg-stone-100">
                  <AppImage
                    src={item.image}
                    alt={item.name}
                    fill
                    sizes="64px"
                    className="object-cover"
                  />
                  <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-amber-500 text-xs font-medium text-white">
                    {item.quantity}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-stone-900">
                    {item.name}
                  </p>
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="text-stone-500">
                      {formatPrice(unitPrice)} x {item.quantity}
                    </span>
                    <span className="font-medium text-stone-800">
                      {formatPrice(lineTotal)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="space-y-2 border-t border-stone-100 pt-4">
          {calculationError && (
            <div
              role="alert"
              className="mb-3 space-y-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
            >
              <p className="font-medium">{calculationError}</p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onRefreshCalculation}
                className="min-h-[36px] gap-1.5 border-rose-300 bg-white text-rose-700 hover:bg-rose-100"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Tekrar Dene
              </Button>
            </div>
          )}

          <div className="flex justify-between text-stone-600">
            <span>Ara Toplam</span>
            <span>{formatPrice(displaySubtotal)}</span>
          </div>

          {displayDiscount > 0 && (
            <div className="flex justify-between text-green-600">
              <span className="flex items-center gap-1">
                İndirim ({coupon?.code || cartSummary?.coupon?.code})
              </span>
              <span>-{formatPrice(displayDiscount)}</span>
            </div>
          )}

          {(cartSummary?.couponError || invalidatedCouponNotice) && (
            <div
              role="status"
              className="flex items-start justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
            >
              <span>
                {cartSummary?.couponError
                  ? `Kupon artık geçerli değil: ${cartSummary.couponError}`
                  : invalidatedCouponNotice}
              </span>
              {coupon && (
                <button
                  type="button"
                  onClick={onRemoveCoupon}
                  className="shrink-0 font-semibold underline hover:text-rose-900"
                >
                  Kaldır
                </button>
              )}
            </div>
          )}

          <div className="flex justify-between text-stone-600">
            <span>Kargo</span>
            {isCalculatingCart ? (
              <span className="text-sm text-stone-500">Hesaplanıyor...</span>
            ) : calculationError || displayShipping === null ? (
              <span className="text-sm text-rose-600">Hesaplanamadı</span>
            ) : displayShipping === 0 ? (
              <span className="font-medium text-green-600">Bedava</span>
            ) : (
              <span>{formatPrice(displayShipping)}</span>
            )}
          </div>

          <div className="flex items-baseline justify-between gap-2 border-t border-stone-100 pt-2">
            <div>
              <span className="font-bold text-stone-900">Toplam</span>
              <span className="ml-1.5 text-xs font-normal text-stone-500">
                (KDV dahil)
              </span>
            </div>
            <span className="text-xl font-bold text-amber-600">
              {isCalculatingCart
                ? "Hesaplanıyor..."
                : calculationError || displayTotal === null
                  ? "—"
                  : formatPrice(displayTotal)}
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}
