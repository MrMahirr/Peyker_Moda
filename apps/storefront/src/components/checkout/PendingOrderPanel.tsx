"use client";

import Link from "next/link";
import { motion, type Variants } from "framer-motion";
import {
  AlertTriangle,
  Loader2,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PendingCardOrderState } from "./types";

const pendingCardVariants: Variants = {
  hidden: { opacity: 0, scale: 0.95 },
  visible: {
    opacity: 1,
    scale: 1,
    transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] },
  },
};

interface PendingOrderPanelProps {
  pendingOrder: PendingCardOrderState;
  error?: string | null;
  retryingPayment: boolean;
  redirectingRetryPayment: boolean;
  isCancelling: boolean;
  isRechecking: boolean;
  onRetryPayment: () => void;
  onCancelClick: () => void;
  onRecheckStatus: () => void;
  onIgnoreAndContinue: () => void;
}

export function PendingOrderPanel({
  pendingOrder,
  error,
  retryingPayment,
  redirectingRetryPayment,
  isCancelling,
  isRechecking,
  onRetryPayment,
  onCancelClick,
  onRecheckStatus,
  onIgnoreAndContinue,
}: PendingOrderPanelProps) {
  const isBusy =
    retryingPayment || redirectingRetryPayment || isCancelling || isRechecking;

  if (pendingOrder.checkError) {
    return (
      <motion.div
        variants={pendingCardVariants}
        initial="hidden"
        animate="visible"
        className="mx-auto max-w-lg rounded-2xl border border-stone-200 bg-white p-8 text-center shadow-lg"
      >
        <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-amber-100">
          <AlertTriangle
            className="h-10 w-10 text-amber-600"
            aria-hidden="true"
          />
        </div>

        <h1 className="mb-2 font-serif text-2xl font-bold text-stone-900">
          Bekleyen Sipariş Kontrol Edilemedi
        </h1>

        <p role="alert" className="mb-4 text-sm leading-relaxed text-stone-600">
          {pendingOrder.checkError}
        </p>

        {pendingOrder.orderNumber && (
          <div className="mb-5 rounded-lg bg-stone-100 p-4">
            <p className="text-sm text-stone-600">Sipariş Numaranız</p>
            <p className="font-mono text-2xl font-bold text-amber-600">
              {pendingOrder.orderNumber}
            </p>
          </div>
        )}

        <p className="mb-8 text-xs leading-relaxed text-stone-500">
          Yoksayarak devam ettiğinizde bekleyen sipariş kaydınız silinmez; daha
          sonra Siparişlerim sayfasından durumunu kontrol edebilirsiniz.
        </p>

        <div className="flex flex-col gap-3">
          <Button
            type="button"
            disabled={isRechecking}
            onClick={onRecheckStatus}
            className="min-h-[44px] w-full gap-2 bg-stone-900 text-white hover:bg-amber-600"
          >
            {isRechecking ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Kontrol ediliyor...</span>
              </>
            ) : (
              <>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Tekrar dene</span>
              </>
            )}
          </Button>

          <Button
            type="button"
            variant="outline"
            disabled={isRechecking}
            onClick={onIgnoreAndContinue}
            className="min-h-[44px] w-full border-stone-300 text-stone-800 hover:bg-stone-100"
          >
            Yoksay ve devam et
          </Button>

          <Button
            asChild
            variant="outline"
            className="min-h-[44px] w-full border-stone-200 text-stone-700 hover:bg-stone-50"
          >
            <Link href="/profil?tab=orders">Daha sonra öde (Siparişlerim)</Link>
          </Button>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      variants={pendingCardVariants}
      initial="hidden"
      animate="visible"
      className="mx-auto max-w-lg rounded-2xl border border-stone-100 bg-white p-8 text-center shadow-lg"
    >
      <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-amber-100">
        <ShieldCheck className="h-10 w-10 text-amber-600" aria-hidden="true" />
      </div>

      <h1 className="mb-2 font-serif text-2xl font-bold text-stone-900">
        {pendingOrder.recoveredFromSession
          ? "Siparişiniz Oluşturuldu, Ödemeyi Tamamlayın"
          : "Siparişiniz Oluşturuldu, Ödeme Başlatılamadı"}
      </h1>

      <p className="mb-4 text-sm leading-relaxed text-stone-600">
        {pendingOrder.recoveredFromSession
          ? pendingOrder.canRetryPayment === false
            ? "Bu sipariş için devam eden bir ödeme işlemi görünüyor; ödeme durumunu kontrol edebilirsiniz."
            : "Mevcut siparişinizin kart ödemesini aşağıdaki butondan tamamlayabilir veya siparişi iptal edip yeni sipariş oluşturabilirsiniz."
          : "Kart ödemesi başlatılırken bir hata oluştu. Siparişiniz kaydedildi ve beklemede tutulmaktadır."}
      </p>

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-left text-sm text-rose-700"
        >
          {error}
        </div>
      )}

      {pendingOrder.orderNumber && (
        <div className="mb-6 rounded-lg bg-stone-100 p-4">
          <p className="text-sm text-stone-600">Sipariş Numaranız</p>
          <p className="font-mono text-2xl font-bold text-amber-600">
            {pendingOrder.orderNumber}
          </p>
        </div>
      )}

      {pendingOrder.reservationExpiresAt && (
        <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
          <p className="font-semibold">Ödeme için son tarih</p>
          <p className="mt-0.5 font-mono font-medium">
            {new Date(pendingOrder.reservationExpiresAt).toLocaleString(
              "tr-TR",
              {
                year: "numeric",
                month: "long",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              },
            )}
          </p>
        </div>
      )}

      <div className="flex flex-col gap-3">
        {pendingOrder.canRetryPayment === false ? (
          <Button
            asChild
            className="min-h-[44px] w-full bg-stone-900 text-white hover:bg-amber-600"
          >
            <Link
              href={`/odeme/sonuc?orderId=${encodeURIComponent(pendingOrder.id)}`}
            >
              Ödeme Durumunu Kontrol Et
            </Link>
          </Button>
        ) : (
          <Button
            type="button"
            disabled={isBusy}
            onClick={onRetryPayment}
            className="min-h-[44px] w-full bg-stone-900 text-white hover:bg-amber-600"
          >
            {redirectingRetryPayment ? (
              <>
                <Loader2
                  className="mr-2 h-4 w-4 animate-spin"
                  aria-hidden="true"
                />
                Ödeme sayfasına yönlendiriliyorsunuz…
              </>
            ) : retryingPayment ? (
              <>
                <Loader2
                  className="mr-2 h-4 w-4 animate-spin"
                  aria-hidden="true"
                />
                Yönlendiriliyor...
              </>
            ) : pendingOrder.recoveredFromSession ? (
              "Ödemeyi Tamamla"
            ) : (
              "Kart Ödemesini Tekrar Başlat"
            )}
          </Button>
        )}

        <Button
          type="button"
          variant="outline"
          disabled={isBusy}
          onClick={onCancelClick}
          className="min-h-[44px] w-full gap-2 border-rose-200 text-rose-700 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800"
        >
          <XCircle className="h-4 w-4" aria-hidden="true" />
          <span>Bu siparişi iptal et, yeni sipariş oluştur</span>
        </Button>

        <Button
          asChild
          variant="outline"
          className="min-h-[44px] w-full border-stone-200 text-stone-800 hover:bg-stone-50"
        >
          <Link href="/profil?tab=orders">Daha sonra öde (Siparişlerim)</Link>
        </Button>

        <div className="pt-1">
          <Link
            href="/siparis-takip"
            className="inline-flex min-h-[36px] items-center justify-center text-sm font-medium text-stone-500 underline-offset-4 transition-colors hover:text-stone-900 hover:underline"
          >
            Siparişi Takip Et
          </Link>
        </div>
      </div>
    </motion.div>
  );
}
