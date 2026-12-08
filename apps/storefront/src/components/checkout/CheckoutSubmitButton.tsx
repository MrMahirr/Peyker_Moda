"use client";

import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatPrice } from "@/lib/utils";

interface CheckoutSubmitButtonProps {
  loading: boolean;
  redirecting: boolean;
  isCalculatingCart: boolean;
  disabled: boolean;
  displayTotal: number | null;
  isStoreOrdersBlocked: boolean;
  legalAccepted: boolean;
  effectiveLegalVersion: string;
  turnstileRequired: boolean;
  turnstileToken: string | null;
}

export function CheckoutSubmitButton({
  loading,
  redirecting,
  isCalculatingCart,
  disabled,
  displayTotal,
  isStoreOrdersBlocked,
  legalAccepted,
  effectiveLegalVersion,
  turnstileRequired,
  turnstileToken,
}: CheckoutSubmitButtonProps) {
  return (
    <div className="space-y-2">
      <Button
        type="submit"
        disabled={disabled}
        className="h-14 w-full bg-stone-900 text-lg font-medium text-white shadow-lg hover:bg-amber-600 disabled:cursor-not-allowed"
      >
        {redirecting ? (
          <>
            <Loader2
              className="mr-2 h-5 w-5 animate-spin"
              aria-hidden="true"
            />
            Ödeme sayfasına yönlendiriliyorsunuz…
          </>
        ) : loading ? (
          <>
            <Loader2
              className="mr-2 h-5 w-5 animate-spin"
              aria-hidden="true"
            />
            İşleniyor...
          </>
        ) : isCalculatingCart ? (
          <>
            <Loader2
              className="mr-2 h-5 w-5 animate-spin"
              aria-hidden="true"
            />
            Tutar Güncelleniyor...
          </>
        ) : displayTotal !== null ? (
          `Siparişi Tamamla - ${formatPrice(displayTotal)}`
        ) : (
          "Siparişi Tamamla"
        )}
      </Button>
      {!isStoreOrdersBlocked && !legalAccepted && (
        <p className="text-center text-xs text-stone-500">
          Devam etmek için yukarıdaki Ön Bilgilendirme Formu ve Mesafeli Satış
          Sözleşmesi onay kutusunu işaretlemelisiniz.
        </p>
      )}
      {!isStoreOrdersBlocked &&
        legalAccepted &&
        turnstileRequired &&
        !turnstileToken && (
          <p className="text-center text-xs text-stone-500">
            Devam etmek için güvenlik doğrulamasını tamamlayın.
          </p>
        )}
      {!isStoreOrdersBlocked && legalAccepted && !effectiveLegalVersion && (
        <p className="text-center text-xs text-rose-600">
          Sözleşme sürümü yüklenemedi. Lütfen sözleşme metinlerini açın veya
          sayfayı yenileyin.
        </p>
      )}
    </div>
  );
}
