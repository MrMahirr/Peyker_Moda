"use client";

import { useEffect, useRef } from "react";
import { AppImage } from "@/components/ui/app-image";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import {
  CheckCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  Package,
  RefreshCw,
  RotateCcw,
  Search,
  Truck,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useRetryPayment } from "@/hooks/useRetryPayment";
import type { TrackedOrder } from "@/lib/api";
import {
  ORDER_PROGRESS_STEPS,
  getOrderStatusMeta,
  getOrderStepIndex,
  normalizeOrderStatus,
  type OrderStatusIconKey,
} from "@/lib/orders/orderStatus";
import { hasPaymentSessionToken } from "@/lib/payment/paymentSession";
import { formatPrice } from "@/lib/utils";

const STATUS_ICON_MAP: Record<OrderStatusIconKey, LucideIcon> = {
  clock: Clock,
  "check-circle-2": CheckCircle2,
  package: Package,
  truck: Truck,
  "check-circle": CheckCircle,
  "x-circle": XCircle,
  "rotate-ccw": RotateCcw,
};

const resultCardVariants: Variants = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] },
  },
};

interface TrackedOrderResultCardProps {
  order: TrackedOrder;
  onStartNewLookup: () => void;
  onRequestFreshCode: () => void;
}

export function TrackedOrderResultCard({
  order,
  onStartNewLookup,
  onRequestFreshCode,
}: TrackedOrderResultCardProps) {
  const shouldReduceMotion = useReducedMotion();
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const {
    retryPayment,
    isRetrying,
    isRedirecting,
    error: paymentError,
    sessionExpired,
  } = useRetryPayment({ source: "track" });

  useEffect(() => {
    const frameId = window.requestAnimationFrame(() => {
      headingRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [order.id]);

  const statusMeta = getOrderStatusMeta(order.status);
  const normalizedStatus = normalizeOrderStatus(order.status);
  const currentStepIndex = getOrderStepIndex(order.status);
  const StatusBadgeIcon = STATUS_ICON_MAP[statusMeta.iconKey] ?? Clock;

  const isUnpaidPending =
    normalizedStatus === "PENDING" && order.paymentStatus === "PENDING";
  const canResumePayment =
    isUnpaidPending &&
    (Boolean(order.paymentSessionToken) || hasPaymentSessionToken(order.id));
  const trackingNumber = order.trackingNumber || order.cargoTrackingCode;

  const handleResumePayment = () => {
    void retryPayment(order.id, undefined, {
      paymentSessionToken: order.paymentSessionToken,
    });
  };

  return (
    <motion.div
      variants={shouldReduceMotion ? undefined : resultCardVariants}
      initial={shouldReduceMotion ? false : "hidden"}
      animate="visible"
      className="overflow-hidden rounded-2xl border border-stone-200/80 bg-white shadow-sm"
    >
      {/* Başlık */}
      <div className="border-b border-stone-100 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm text-stone-500">Sipariş Numarası</p>
            <h2
              ref={headingRef}
              tabIndex={-1}
              className="font-mono text-xl font-bold text-stone-900 focus:outline-none"
            >
              {order.orderNumber}
            </h2>
          </div>
          <div className="text-right">
            <p className="text-sm text-stone-500">Toplam</p>
            <p className="text-xl font-bold text-amber-600">
              {formatPrice(order.total)}
            </p>
          </div>
        </div>
      </div>

      {/* Durum Rozeti */}
      <div className="border-b border-stone-100 bg-stone-50 p-6">
        <div
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 ${statusMeta.badgeBgClassName} ${statusMeta.badgeTextClassName}`}
        >
          <StatusBadgeIcon className="h-5 w-5" aria-hidden="true" />
          <span className="font-medium">{statusMeta.label}</span>
        </div>
      </div>

      {/* Misafir Kart Ödemesini Tamamlama Alanı */}
      {canResumePayment && (
        <div className="border-b border-amber-200/80 bg-amber-50/70 p-6">
          {sessionExpired ? (
            <div role="alert" className="space-y-3">
              <div className="flex items-start gap-3">
                <Clock
                  className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
                  aria-hidden="true"
                />
                <div className="space-y-1 text-sm text-amber-950">
                  <p className="font-semibold">
                    Ödeme oturumunuzun süresi doldu
                  </p>
                  <p className="text-xs leading-relaxed text-amber-900/90">
                    Güvenliğiniz için ödeme oturumu 30 dakika sonra sona erer.
                    Ödemenize devam etmek için e-posta adresinize yeni bir
                    doğrulama kodu isteyebilirsiniz.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                onClick={onRequestFreshCode}
                className="min-h-[44px] w-full bg-stone-900 text-white hover:bg-amber-600 sm:w-auto"
              >
                <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
                <span>Yeni Doğrulama Kodu İste</span>
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <CreditCard
                  className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
                  aria-hidden="true"
                />
                <div className="space-y-1 text-sm text-amber-950">
                  <p className="font-semibold">
                    Ödemeniz henüz tamamlanmadı
                  </p>
                  <p className="text-xs leading-relaxed text-amber-900/90">
                    Siparişiniz rezerve edilmiştir. Aşağıdaki butondan güvenli
                    kart ödeme sayfasına geçerek ödemenizi tamamlayabilirsiniz.
                  </p>
                </div>
              </div>

              {paymentError && (
                <p
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700"
                >
                  {paymentError}
                </p>
              )}

              <Button
                type="button"
                disabled={isRetrying || isRedirecting}
                onClick={handleResumePayment}
                className="min-h-[48px] w-full bg-stone-900 text-base font-medium text-white hover:bg-amber-600 sm:w-auto sm:px-6"
              >
                {isRedirecting ? (
                  <>
                    <Loader2
                      className="mr-2 h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Ödeme sayfasına yönlendiriliyorsunuz…</span>
                  </>
                ) : isRetrying ? (
                  <>
                    <Loader2
                      className="mr-2 h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Ödeme başlatılıyor...</span>
                  </>
                ) : (
                  <>
                    <CreditCard className="mr-2 h-4 w-4" aria-hidden="true" />
                    <span>Ödemeyi Tamamla</span>
                  </>
                )}
              </Button>
            </div>
          )}
        </div>
      )}

      {/* İlerleme Adımları */}
      {normalizedStatus !== null && normalizedStatus !== "CANCELLED" && (
        <div className="border-b border-stone-100 p-6">
          <div className="flex items-center justify-between gap-2">
            {ORDER_PROGRESS_STEPS.map((progressStep, index) => {
              const stepMeta = getOrderStatusMeta(progressStep.status);
              const StepIcon = STATUS_ICON_MAP[stepMeta.iconKey];
              const isActive = index <= currentStepIndex;
              const isCurrent =
                index === currentStepIndex &&
                normalizedStatus !== "COMPLETED" &&
                normalizedStatus !== "RETURNED";

              return (
                <div
                  key={progressStep.status}
                  className="relative flex flex-1 flex-col items-center"
                >
                  {index > 0 && (
                    <div
                      className={`absolute right-1/2 top-5 -z-10 h-0.5 w-full ${
                        index <= currentStepIndex
                          ? "bg-amber-500"
                          : "bg-stone-200"
                      }`}
                    />
                  )}
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-full ${
                      isActive
                        ? isCurrent
                          ? "bg-amber-500 text-white"
                          : "bg-emerald-600 text-white"
                        : "bg-stone-200 text-stone-400"
                    }`}
                  >
                    <StepIcon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <span
                    className={`mt-2 text-center text-xs ${
                      isActive
                        ? "font-medium text-stone-900"
                        : "text-stone-500"
                    }`}
                  >
                    {progressStep.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Kargo Takip */}
      {trackingNumber && (
        <div className="border-b border-stone-100 p-6">
          <p className="mb-1 text-sm text-stone-500">
            Kargo Takip Numarası
            {order.cargoProvider ? ` (${order.cargoProvider})` : ""}
          </p>
          <p className="font-mono font-medium text-stone-900">
            {trackingNumber}
          </p>
        </div>
      )}

      {/* Sipariş Ürünleri */}
      {order.items && order.items.length > 0 && (
        <div className="border-b border-stone-100 p-6">
          <h3 className="mb-3 text-sm font-semibold text-stone-800">
            Sipariş İçeriği
          </h3>
          <ul className="divide-y divide-stone-100">
            {order.items.map((item, idx) => {
              const title = item.name || item.product || "Ürün";
              const variantText = [item.size, item.color]
                .filter(Boolean)
                .join(" / ");
              return (
                <li
                  key={item.variantId ?? `${title}-${idx}`}
                  className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
                >
                  {item.image && (
                    <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-stone-100">
                      <AppImage
                        src={item.image}
                        alt={title}
                        fill
                        sizes="48px"
                        className="object-cover"
                      />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-stone-900">
                      {title}
                    </p>
                    <p className="text-xs text-stone-500">
                      {variantText ? `${variantText} · ` : ""}
                      {item.quantity} adet
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-semibold text-stone-900">
                    {formatPrice(item.price)}
                  </p>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Alt Bilgi */}
      <div className="space-y-4 p-6">
        {isUnpaidPending && order.reservationExpiresAt && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <span className="font-semibold">Ödeme için son tarih: </span>
            <span className="font-mono font-medium">
              {new Date(order.reservationExpiresAt).toLocaleString("tr-TR", {
                year: "numeric",
                month: "long",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          </div>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-stone-500">
            Sipariş Tarihi:{" "}
            {new Date(order.createdAt).toLocaleDateString("tr-TR", {
              year: "numeric",
              month: "long",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </p>

          <Button
            type="button"
            variant="outline"
            onClick={onStartNewLookup}
            className="min-h-[44px] gap-2 border-stone-300 text-stone-800 hover:bg-stone-100"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            <span>Başka Sipariş Sorgula</span>
          </Button>
        </div>
      </div>
    </motion.div>
  );
}
