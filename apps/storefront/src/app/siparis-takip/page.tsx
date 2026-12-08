"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, type Variants } from "framer-motion";
import {
  CheckCircle,
  CheckCircle2,
  Clock,
  Loader2,
  Package,
  RotateCcw,
  Search,
  Truck,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { ProtectedRouteConnectionError } from "@/components/shared/protected-route/ProtectedRouteConnectionError";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isApiError, storeApi, type TrackedOrder } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import {
  ORDER_PROGRESS_STEPS,
  getOrderStatusMeta,
  getOrderStepIndex,
  normalizeOrderStatus,
  type OrderStatusIconKey,
} from "@/lib/orders/orderStatus";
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

const alertVariants: Variants = {
  hidden: { opacity: 0, y: -10 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.25 } },
};

const resultCardVariants: Variants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.35 } },
};

export default function OrderTrackingPage() {
  const router = useRouter();
  const {
    status: authStatus,
    connectionError,
    isRetryingSession,
    retrySessionCheck,
  } = useAuth();
  const [orderNumber, setOrderNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (authStatus === "authenticated") {
      router.replace("/profil?tab=orders");
    }
  }, [authStatus, router]);

  if (authStatus === "loading" && connectionError) {
    return (
      <ProtectedRouteConnectionError
        isRetrying={isRetryingSession}
        onRetry={retrySessionCheck}
      />
    );
  }

  if (authStatus !== "anonymous") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-50">
        <Loader2 className="h-8 w-8 animate-spin text-amber-600" />
      </div>
    );
  }

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setOrder(null);

    try {
      const result = await storeApi.trackOrder(orderNumber, phone);
      setOrder(result);
    } catch (caughtError) {
      if (isApiError(caughtError) && caughtError.status === 404) {
        setError(
          caughtError.message ||
            "Sipariş bulunamadı. Sipariş numarası ve telefonu kontrol edin.",
        );
      } else {
        setError("Şu anda sorgulanamıyor, lütfen tekrar deneyin.");
      }
    } finally {
      setLoading(false);
    }
  };

  const statusMeta = order ? getOrderStatusMeta(order.status) : null;
  const normalizedStatus = order ? normalizeOrderStatus(order.status) : null;
  const currentStepIndex = order ? getOrderStepIndex(order.status) : -1;
  const StatusBadgeIcon = statusMeta ? STATUS_ICON_MAP[statusMeta.iconKey] : Clock;

  return (
    <div className="min-h-screen bg-stone-50 font-sans text-stone-900">
      <Header />

      <main className="container mx-auto px-4 py-24 md:px-8 md:py-32">
        <div className="mx-auto max-w-2xl">
          <h1 className="mb-4 text-center font-serif text-3xl font-bold md:text-4xl">
            Sipariş Takibi
          </h1>
          <p className="mb-8 text-center text-stone-500">
            Sipariş numaranız ve telefon numaranızla siparişinizin durumunu öğrenin.
          </p>

          <form
            onSubmit={handleSearch}
            className="mb-8 rounded-xl border border-stone-100 bg-white p-6 shadow-sm"
          >
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-stone-700">
                  Sipariş Numarası
                </label>
                <Input
                  placeholder="Örn: ORD-2024-001"
                  value={orderNumber}
                  onChange={(e) => setOrderNumber(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-stone-700">
                  Telefon Numarası
                </label>
                <Input
                  placeholder="5XX XXX XX XX"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                />
              </div>
              <Button
                type="submit"
                disabled={loading}
                className="h-12 w-full bg-stone-900 hover:bg-amber-600"
              >
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Aranıyor...
                  </>
                ) : (
                  <>
                    <Search className="mr-2 h-4 w-4" />
                    Sipariş Sorgula
                  </>
                )}
              </Button>
            </div>
          </form>

          {error && (
            <motion.div
              variants={alertVariants}
              initial="hidden"
              animate="visible"
              className="mb-8 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-center text-rose-700"
            >
              {error}
            </motion.div>
          )}

          {order && statusMeta && (
            <motion.div
              variants={resultCardVariants}
              initial="hidden"
              animate="visible"
              className="overflow-hidden rounded-xl border border-stone-100 bg-white shadow-sm"
            >
              <div className="border-b border-stone-100 p-6">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm text-stone-500">Sipariş Numarası</p>
                    <p className="font-mono text-xl font-bold text-stone-900">
                      {order.orderNumber}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-stone-500">Toplam</p>
                    <p className="text-xl font-bold text-amber-600">
                      {formatPrice(order.total)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="border-b border-stone-100 bg-stone-50 p-6">
                <div
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-2 ${statusMeta.badgeBgClassName} ${statusMeta.badgeTextClassName}`}
                >
                  <StatusBadgeIcon className="h-5 w-5" />
                  <span className="font-medium">{statusMeta.label}</span>
                </div>
              </div>

              {normalizedStatus !== null && normalizedStatus !== "CANCELLED" && (
                <div className="border-b border-stone-100 p-6">
                  <div className="flex items-center justify-between gap-2">
                    {ORDER_PROGRESS_STEPS.map((step, index) => {
                      const stepMeta = getOrderStatusMeta(step.status);
                      const StepIcon = STATUS_ICON_MAP[stepMeta.iconKey];
                      const isActive = index <= currentStepIndex;
                      const isCurrent =
                        index === currentStepIndex &&
                        normalizedStatus !== "COMPLETED" &&
                        normalizedStatus !== "RETURNED";

                      return (
                        <div
                          key={step.status}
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
                            <StepIcon className="h-5 w-5" />
                          </div>
                          <span
                            className={`mt-2 text-center text-xs ${
                              isActive
                                ? "font-medium text-stone-900"
                                : "text-stone-400"
                            }`}
                          >
                            {step.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {order.trackingNumber && (
                <div className="border-b border-stone-100 p-6">
                  <p className="mb-1 text-sm text-stone-500">
                    Kargo Takip Numarası
                  </p>
                  <p className="font-mono font-medium text-stone-900">
                    {order.trackingNumber}
                  </p>
                </div>
              )}

              <div className="space-y-2 p-6">
                {normalizedStatus === "PENDING" &&
                  order.paymentStatus === "PENDING" &&
                  order.reservationExpiresAt && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                      <span className="font-semibold">
                        Ödeme için son tarih:{" "}
                      </span>
                      <span className="font-mono font-medium">
                        {new Date(order.reservationExpiresAt).toLocaleString(
                          "tr-TR",
                          {
                            year: "numeric",
                            month: "long",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          },
                        )}
                      </span>
                    </div>
                  )}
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
              </div>
            </motion.div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
