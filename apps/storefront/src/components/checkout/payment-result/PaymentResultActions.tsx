"use client";

import Link from "next/link";
import {
  ArrowRight,
  CreditCard,
  Loader2,
  LogIn,
  RefreshCw,
  ShoppingBag,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PaymentResultViewState } from "./types";

interface PaymentResultActionsProps {
  viewState: PaymentResultViewState;
  canRetryPayment: boolean;
  isRetryingPayment: boolean;
  isNotFound: boolean;
  loginHref: string;
  onRetryPayment: () => void;
  onRecheckStatus: () => void;
}

const PRIMARY_BTN_CLASS =
  "min-h-[48px] h-12 w-full bg-stone-900 text-base font-medium text-white hover:bg-amber-600 transition-colors";
const SECONDARY_BTN_CLASS =
  "min-h-[48px] h-12 w-full border-stone-300 text-base font-medium text-stone-800 hover:bg-stone-100 transition-colors";

export function PaymentResultActions({
  viewState,
  canRetryPayment,
  isRetryingPayment,
  isNotFound,
  loginHref,
  onRetryPayment,
  onRecheckStatus,
}: PaymentResultActionsProps) {
  if (viewState === "loading" || viewState === "pending") {
    return (
      <div className="flex flex-col gap-3">
        <Link href="/profil?tab=orders" className="w-full">
          <Button variant="outline" className={SECONDARY_BTN_CLASS}>
            Siparişlerim Sayfasına Git
          </Button>
        </Link>
      </div>
    );
  }

  if (viewState === "pending_timeout") {
    return (
      <div className="flex flex-col gap-3">
        <Link href="/profil?tab=orders" className="w-full">
          <Button className={PRIMARY_BTN_CLASS}>
            Siparişlerime Git
            <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
          </Button>
        </Link>
        <Button
          type="button"
          variant="outline"
          onClick={onRecheckStatus}
          className={SECONDARY_BTN_CLASS}
        >
          <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
          Durumu Tekrar Kontrol Et
        </Button>
      </div>
    );
  }

  if (viewState === "paid") {
    return (
      <div className="flex flex-col gap-3">
        <Link href="/profil?tab=orders" className="w-full">
          <Button className={PRIMARY_BTN_CLASS}>
            Siparişlerime Git
            <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
          </Button>
        </Link>
        <Link href="/" className="w-full">
          <Button variant="outline" className={SECONDARY_BTN_CLASS}>
            Alışverişe Devam Et
          </Button>
        </Link>
      </div>
    );
  }

  if (viewState === "failed") {
    if (canRetryPayment) {
      return (
        <div className="flex flex-col gap-3">
          <Button
            type="button"
            disabled={isRetryingPayment}
            onClick={onRetryPayment}
            className={PRIMARY_BTN_CLASS}
          >
            {isRetryingPayment ? (
              <>
                <Loader2
                  className="mr-2 h-4 w-4 animate-spin"
                  aria-hidden="true"
                />
                Ödeme Sayfasına Yönlendiriliyor...
              </>
            ) : (
              <>
                <CreditCard className="mr-2 h-4 w-4" aria-hidden="true" />
                Ödemeyi Tekrar Dene
              </>
            )}
          </Button>
          <Link href="/sepet" className="w-full">
            <Button variant="outline" className={SECONDARY_BTN_CLASS}>
              <ShoppingBag className="mr-2 h-4 w-4" aria-hidden="true" />
              Sepete Dön
            </Button>
          </Link>
        </div>
      );
    }

    return (
      <div className="flex flex-col gap-3">
        <Link href="/sepet" className="w-full">
          <Button className={PRIMARY_BTN_CLASS}>
            <ShoppingBag className="mr-2 h-4 w-4" aria-hidden="true" />
            Sepete Dön
          </Button>
        </Link>
        <Link href="/profil?tab=orders" className="w-full">
          <Button variant="outline" className={SECONDARY_BTN_CLASS}>
            Siparişlerime Git
          </Button>
        </Link>
      </div>
    );
  }

  if (viewState === "cancelled") {
    return (
      <div className="flex flex-col gap-3">
        <Link href="/sepet" className="w-full">
          <Button className={PRIMARY_BTN_CLASS}>
            <ShoppingBag className="mr-2 h-4 w-4" aria-hidden="true" />
            Sepete Dön
          </Button>
        </Link>
        <Link href="/" className="w-full">
          <Button variant="outline" className={SECONDARY_BTN_CLASS}>
            Alışverişe Devam Et
          </Button>
        </Link>
      </div>
    );
  }

  if (viewState === "unauthenticated") {
    return (
      <div className="flex flex-col gap-3">
        <Link href={loginHref} className="w-full">
          <Button className={PRIMARY_BTN_CLASS}>
            <LogIn className="mr-2 h-4 w-4" aria-hidden="true" />
            Giriş Yap
          </Button>
        </Link>
        <Link href="/profil?tab=orders" className="w-full">
          <Button variant="outline" className={SECONDARY_BTN_CLASS}>
            Siparişlerim
          </Button>
        </Link>
      </div>
    );
  }

  if (viewState === "missing_order") {
    return (
      <div className="flex flex-col gap-3">
        <Link href="/profil?tab=orders" className="w-full">
          <Button className={PRIMARY_BTN_CLASS}>
            Siparişlerime Git
            <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
          </Button>
        </Link>
        <Link href="/" className="w-full">
          <Button variant="outline" className={SECONDARY_BTN_CLASS}>
            Alışverişe Devam Et
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {!isNotFound && (
        <Button
          type="button"
          onClick={onRecheckStatus}
          className={PRIMARY_BTN_CLASS}
        >
          <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
          Tekrar Kontrol Et
        </Button>
      )}
      <Link href="/profil?tab=orders" className="w-full">
        <Button
          variant={isNotFound ? "default" : "outline"}
          className={isNotFound ? PRIMARY_BTN_CLASS : SECONDARY_BTN_CLASS}
        >
          Siparişlerime Git
          <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
        </Button>
      </Link>
    </div>
  );
}
