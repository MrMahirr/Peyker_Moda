"use client";

import Link from "next/link";
import { AlertTriangle, ArrowLeft, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CartUnavailableItem } from "@/lib/api";

interface CheckoutAlertsProps {
  storeOrdersBlockedNotice: string | null;
  cartLimitError: string | null;
  activeUnavailableMessage: string | null;
  activeUnavailableItems: CartUnavailableItem[];
  error: string | null;
}

export function CheckoutAlerts({
  storeOrdersBlockedNotice,
  cartLimitError,
  activeUnavailableMessage,
  activeUnavailableItems,
  error,
}: CheckoutAlertsProps) {
  return (
    <>
      {storeOrdersBlockedNotice && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/90 px-5 py-4 text-amber-950 shadow-xs"
        >
          <AlertTriangle
            className="mt-0.5 h-5 w-5 shrink-0 text-amber-600"
            aria-hidden="true"
          />
          <div className="space-y-1 text-sm leading-relaxed">
            <p className="font-semibold text-amber-950">
              Sipariş Alımı Geçici Olarak Durduruldu
            </p>
            <p className="text-amber-900/90">{storeOrdersBlockedNotice}</p>
          </div>
        </div>
      )}

      {cartLimitError && (
        <div
          role="alert"
          className="mb-6 space-y-3 rounded-xl border border-rose-300 bg-rose-50 px-5 py-4 text-rose-950 shadow-xs"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0 text-rose-600"
              aria-hidden="true"
            />
            <div className="space-y-1 text-sm leading-relaxed">
              <p className="font-semibold text-rose-950">Sepet Sınırı Aşıldı</p>
              <p className="text-rose-900/90">{cartLimitError}</p>
            </div>
          </div>
          <div className="pl-8">
            <Button
              asChild
              size="sm"
              className="min-h-[44px] bg-stone-900 text-white hover:bg-amber-600"
            >
              <Link href="/sepet">
                <ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />
                Sepete Dön ve Güncelle
              </Link>
            </Button>
          </div>
        </div>
      )}

      {activeUnavailableMessage && (
        <div
          role="alert"
          className="mb-6 space-y-3 rounded-xl border border-rose-300 bg-rose-50 px-5 py-4 text-rose-950 shadow-xs"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0 text-rose-600"
              aria-hidden="true"
            />
            <div className="space-y-1 text-sm leading-relaxed">
              <p className="font-semibold text-rose-950">
                {activeUnavailableMessage}
              </p>
              {activeUnavailableItems.length > 0 && (
                <ul className="list-disc space-y-1 pl-5 text-rose-900/90">
                  {activeUnavailableItems.map((item) => (
                    <li key={item.variantId}>
                      {item.productName ? `${item.productName}: ` : ""}
                      {item.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          <div className="pl-8">
            <Button
              asChild
              size="sm"
              className="min-h-[44px] bg-stone-900 text-white hover:bg-amber-600"
            >
              <Link href="/sepet">
                <ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />
                Sepete Dön ve Güncelle
              </Link>
            </Button>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-6 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
        >
          <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
    </>
  );
}
