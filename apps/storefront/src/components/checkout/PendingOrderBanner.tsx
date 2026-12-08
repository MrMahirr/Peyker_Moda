"use client";

import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle,
  Clock,
  Loader2,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PaidPreviousOrderNotice, PendingCardOrderState } from "./types";

interface PendingOrderBannerProps {
  pendingOrder: PendingCardOrderState;
  isGuest?: boolean;
  retryingPayment: boolean;
  redirectingRetryPayment: boolean;
  isCancelling: boolean;
  isRechecking: boolean;
  onRetryPayment: () => void;
  onCancelClick: () => void;
  onRecheckStatus: () => void;
  onDismissGuestPending?: () => void;
}

export function PendingOrderBanner({
  pendingOrder,
  isGuest = false,
  retryingPayment,
  redirectingRetryPayment,
  isCancelling,
  isRechecking,
  onRetryPayment,
  onCancelClick,
  onRecheckStatus,
  onDismissGuestPending,
}: PendingOrderBannerProps) {
  const isBusy =
    retryingPayment || redirectingRetryPayment || isCancelling || isRechecking;

  if (isGuest && pendingOrder.sessionExpired) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="mb-6 flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50/90 px-5 py-4 text-sm text-amber-950 shadow-xs sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex items-start gap-3">
          <Clock
            className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
            aria-hidden="true"
          />
          <div className="space-y-1 leading-relaxed">
            <p className="font-semibold text-amber-950">
              Önceki misafir ödeme oturumunuzun süresi doldu
            </p>
            <p className="text-amber-900/90">
              Önceki siparişinizin ödemesine e-posta doğrulama koduyla devam
              etmek için Sipariş Takibi sayfasını kullanabilir veya yeni sipariş
              oluşturabilirsiniz.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pl-8 sm:shrink-0 sm:pl-0">
          <Button
            asChild
            size="sm"
            className="min-h-[44px] bg-stone-900 text-white hover:bg-amber-600"
          >
            <Link href="/siparis-takip">Sipariş Takibi</Link>
          </Button>
          {onDismissGuestPending && (
            <button
              type="button"
              onClick={onDismissGuestPending}
              aria-label="Bildirimi kapat"
              className="flex h-11 w-11 items-center justify-center rounded-lg text-amber-800 transition-colors hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    );
  }

  if (pendingOrder.checkError) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="mb-6 flex flex-col gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-amber-950 shadow-xs sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex items-start gap-2.5 sm:items-center">
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 sm:mt-0"
            aria-hidden="true"
          />
          <p className="leading-relaxed text-amber-950">
            Önceki siparişinizin durumu doğrulanamadı —{" "}
            <Link
              href={isGuest ? "/siparis-takip" : "/profil?tab=orders"}
              className="font-medium underline underline-offset-4 hover:text-amber-800 focus-visible:rounded-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
            >
              {isGuest ? "Sipariş Takibi" : "Siparişlerim"}
            </Link>
            {isGuest
              ? " sayfasından kontrol edebilirsiniz."
              : "'den kontrol edebilirsiniz."}
          </p>
        </div>

        <button
          type="button"
          disabled={isRechecking}
          onClick={onRecheckStatus}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 self-start rounded-lg px-2.5 py-1.5 text-sm font-medium text-amber-900 underline underline-offset-4 transition-colors hover:bg-amber-100/80 hover:text-amber-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 disabled:pointer-events-none disabled:opacity-60 sm:self-center"
        >
          {isRechecking ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>Kontrol ediliyor...</span>
            </>
          ) : (
            <>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tekrar dene</span>
            </>
          )}
        </button>
      </div>
    );
  }

  const orderLabel = pendingOrder.orderNumber
    ? `Ödenmemiş bir siparişiniz var: ${pendingOrder.orderNumber}`
    : "Ödenmemiş bir siparişiniz var";

  return (
    <div
      role="region"
      aria-label="Bekleyen sipariş bildirimi"
      className="mb-6 flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50/90 px-5 py-4 text-amber-950 shadow-xs sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <ShieldCheck
          className="mt-0.5 h-5 w-5 shrink-0 text-amber-600"
          aria-hidden="true"
        />
        <div className="space-y-1 text-sm leading-relaxed">
          <p className="font-semibold text-amber-950">{orderLabel}</p>
          <p className="text-amber-900/90">
            {isGuest
              ? "Sepetiniz güncellendiği için yeni sipariş verebilir veya önceki siparişinizin ödemesini tamamlayabilirsiniz."
              : "Sepetiniz güncellendiği için yeni sipariş verebilir, dilerseniz önceki siparişinizin ödemesini tamamlayabilir veya iptal edebilirsiniz."}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 pl-8 sm:shrink-0 sm:pl-0">
        {pendingOrder.canRetryPayment === false ? (
          <Button
            asChild
            size="sm"
            className="min-h-[44px] bg-stone-900 text-white hover:bg-amber-600"
          >
            <Link
              href={`/odeme/sonuc?orderId=${encodeURIComponent(pendingOrder.id)}`}
            >
              Ödeme durumunu kontrol et
            </Link>
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            disabled={isBusy}
            onClick={onRetryPayment}
            className="min-h-[44px] bg-stone-900 text-white hover:bg-amber-600"
          >
            {redirectingRetryPayment || retryingPayment ? (
              <>
                <Loader2
                  className="mr-1.5 h-3.5 w-3.5 animate-spin"
                  aria-hidden="true"
                />
                <span>Yönlendiriliyor...</span>
              </>
            ) : (
              "Ödemeyi tamamla"
            )}
          </Button>
        )}

        {isGuest ? (
          onDismissGuestPending && (
            <button
              type="button"
              onClick={onDismissGuestPending}
              aria-label="Bekleyen sipariş bildirimini kapat"
              className="flex h-11 w-11 items-center justify-center rounded-lg text-amber-800 transition-colors hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isBusy}
            onClick={onCancelClick}
            className="min-h-[44px] border-rose-200 bg-white text-rose-700 hover:border-rose-300 hover:bg-rose-50"
          >
            İptal et
          </Button>
        )}
      </div>
    </div>
  );
}

interface PaidPreviousOrderBannerProps {
  notice: PaidPreviousOrderNotice;
  hasCartItems: boolean;
  isGuest?: boolean;
  onDismiss: () => void;
}

export function PaidPreviousOrderBanner({
  notice,
  hasCartItems,
  isGuest = false,
  onDismiss,
}: PaidPreviousOrderBannerProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mb-6 flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/90 px-5 py-4 text-left text-emerald-950 shadow-xs sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <CheckCircle
          className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600"
          aria-hidden="true"
        />
        <div className="space-y-1 text-sm leading-relaxed">
          <p className="font-semibold text-emerald-950">
            Önceki siparişinizin ödemesi tamamlanmış
            {notice.orderNumber ? ` (${notice.orderNumber})` : ""}
          </p>
          <p className="text-emerald-900/90">
            {hasCartItems
              ? "Mevcut sepetiniz korundu. Dilerseniz yeni sipariş verebilir veya tamamlanan siparişinizi inceleyebilirsiniz."
              : isGuest
                ? "Tamamlanan siparişinizin durumunu Sipariş Takibi sayfasından inceleyebilirsiniz."
                : "Tamamlanan siparişinizin detaylarını Siparişlerim sayfasından inceleyebilirsiniz."}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 pl-8 sm:shrink-0 sm:pl-0">
        <Button
          asChild
          size="sm"
          variant="outline"
          className="min-h-[44px] border-emerald-300 bg-white text-emerald-900 hover:bg-emerald-100"
        >
          <Link href={isGuest ? "/siparis-takip" : "/profil?tab=orders"}>
            {isGuest ? "Sipariş Takibi" : "Siparişlerim"}
          </Link>
        </Button>
        <Button
          asChild
          size="sm"
          variant="outline"
          className="min-h-[44px] border-emerald-300 bg-white text-emerald-900 hover:bg-emerald-100"
        >
          <Link
            href={`/odeme/sonuc?orderId=${encodeURIComponent(notice.orderId)}`}
          >
            Ödeme Sonucu
          </Link>
        </Button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Bildirimi kapat"
          className="flex h-11 w-11 items-center justify-center rounded-lg text-emerald-700 transition-colors hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
