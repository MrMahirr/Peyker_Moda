"use client";

import { useEffect } from "react";
import Link from "next/link";
import { m } from "framer-motion";
import { ArrowLeft, LockKeyhole } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { PaymentFrame } from "@/components/checkout/payment-frame/PaymentFrame";
import { usePaymentResult } from "@/components/checkout/payment-result/hooks/usePaymentResult";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import {
  usePaymentFrameSavedAt,
  usePaymentFrameUrl,
} from "@/hooks/usePaymentFrameUrl";
import { isAllowedPaymentIframeUrl } from "@/lib/payment/presentation";
import { PAYMENT_IFRAME_TTL_MS } from "@/lib/payment/presentation";

export default function PaymentFrameContent() {
  const params = useSearchParams();
  const router = useRouter();
  const orderId = params.get("orderId")?.trim() || null;
  const iframeUrl = usePaymentFrameUrl(orderId);
  const savedAt = usePaymentFrameSavedAt(orderId);
  const prefersReducedMotion = usePrefersReducedMotion();
  const { viewState, paymentStatus } = usePaymentResult(orderId, {
    intervalMs: 4500,
    continuePolling: true,
    pauseWhenHidden: true,
    applyTerminalSideEffects: false,
  });

  useEffect(() => {
    if (!orderId) {
      router.replace("/odeme/sonuc");
      return;
    }
    if (iframeUrl === "") return;
    if (!iframeUrl || !isAllowedPaymentIframeUrl(iframeUrl)) {
      router.replace(`/odeme/sonuc?orderId=${encodeURIComponent(orderId)}`);
    }
  }, [iframeUrl, orderId, router]);

  useEffect(() => {
    if (!orderId || savedAt === null) return;
    const remainingMs = Math.max(
      0,
      savedAt + PAYMENT_IFRAME_TTL_MS - Date.now(),
    );
    const timeoutId = window.setTimeout(() => {
      router.replace(`/odeme/sonuc?orderId=${encodeURIComponent(orderId)}`);
    }, remainingMs);
    return () => window.clearTimeout(timeoutId);
  }, [orderId, router, savedAt]);

  useEffect(() => {
    if (
      orderId &&
      (viewState === "paid" ||
        viewState === "failed" ||
        viewState === "cancelled")
    ) {
      router.replace(`/odeme/sonuc?orderId=${encodeURIComponent(orderId)}`);
    }
  }, [orderId, router, viewState]);

  return (
    <div className="flex-1 bg-stone-50 font-sans text-stone-900">
      <main
        id="main-content"
        tabIndex={-1}
        className="container mx-auto min-h-[65vh] max-w-5xl px-4 py-10 outline-none sm:py-14"
      >
        <m.section
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.3 }}
          className="overflow-hidden rounded-2xl border border-stone-200/80 bg-white shadow-xl shadow-stone-900/5"
        >
          <header className="border-b border-stone-200 bg-stone-50/80 px-5 py-6 sm:px-8">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-800">
              Güvenli ödeme
            </p>
            <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="font-serif text-2xl font-bold text-stone-900 sm:text-3xl">
                  Ödeme Bilgileri
                </h1>
                <p className="mt-1 text-sm text-stone-600">
                  Sipariş No:{" "}
                  <span className="font-mono font-semibold text-stone-800">
                    {paymentStatus?.orderNumber || orderId || "—"}
                  </span>
                </p>
              </div>
              <Link
                href={`/odeme/sonuc?orderId=${encodeURIComponent(orderId || "")}`}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium text-stone-600 transition hover:bg-stone-100 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Sipariş durumuna git
              </Link>
            </div>
            <p className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm leading-relaxed text-emerald-900">
              <LockKeyhole
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              Kart bilgileriniz PayTR&apos;nin güvenli sayfasında işlenir; bize
              ulaşmaz.
            </p>
            <p className="mt-2 text-xs leading-relaxed text-stone-500">
              Sipariş durumuna dönerseniz, mevcut ödeme formu süresi dolana
              kadar yeni bir ödeme denemesi başlatılamayabilir.
            </p>
          </header>
          <div className="p-3 sm:p-6">
            {iframeUrl ? (
              <PaymentFrame url={iframeUrl} />
            ) : (
              <div
                className="min-h-[600px] animate-pulse rounded-xl bg-stone-100"
                role="status"
              >
                <span className="sr-only">Güvenli ödeme formu yükleniyor…</span>
              </div>
            )}
          </div>
        </m.section>
      </main>
    </div>
  );
}
