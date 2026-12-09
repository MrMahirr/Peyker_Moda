"use client";

import { useEffect, useRef, useState } from "react";
import { AppImage } from "@/components/ui/app-image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Trash2,
  Plus,
  Minus,
  ArrowRight,
  ArrowLeft,
  ShoppingBag,
  ShieldCheck,
  Loader2,
  CheckCircle,
  XCircle,
  Tag,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { useCompanyInfo } from "@/components/providers/CompanyInfoProvider";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { formatPrice } from "@/lib/utils";
import { useCart } from "@/lib/CartContext";
import { MAX_CART_LINE_QUANTITY } from "@/lib/cart/availability";
import { useCartCalculation } from "@/lib/cart/useCartCalculation";
import { getErrorMessage } from "@/lib/api";
import { STORE_LEGAL_INFO_INCOMPLETE_MESSAGE } from "@/lib/api/companyService";
import { toast } from "sonner";

function CartPageSkeleton() {
  return (
    <div
      className="flex flex-col gap-12 lg:flex-row"
      aria-busy="true"
      aria-label="Sepet yükleniyor"
    >
      <div className="flex-1 space-y-6">
        {[0, 1].map((index) => (
          <div
            key={index}
            className="flex gap-5 rounded-xl border border-stone-100 bg-white p-5 shadow-sm"
          >
            <div className="h-32 w-24 flex-shrink-0 animate-pulse rounded-lg bg-stone-200 md:h-40 md:w-32" />
            <div className="flex flex-1 flex-col justify-between py-1">
              <div className="space-y-2">
                <div className="h-5 w-2/3 animate-pulse rounded bg-stone-200" />
                <div className="h-4 w-1/3 animate-pulse rounded bg-stone-100" />
              </div>
              <div className="flex items-center justify-between">
                <div className="h-10 w-28 animate-pulse rounded-full bg-stone-100" />
                <div className="h-6 w-24 animate-pulse rounded bg-stone-200" />
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="flex-shrink-0 lg:w-[400px]">
        <div className="space-y-4 rounded-xl border border-stone-100 bg-white p-8 shadow-sm">
          <div className="h-6 w-1/2 animate-pulse rounded bg-stone-200" />
          <div className="h-4 w-full animate-pulse rounded bg-stone-100" />
          <div className="h-4 w-full animate-pulse rounded bg-stone-100" />
          <div className="h-12 w-full animate-pulse rounded-lg bg-stone-200" />
        </div>
      </div>
    </div>
  );
}

export default function CartPage() {
  const router = useRouter();
  const {
    items,
    hydrated,
    updateQuantity,
    removeItem,
    subtotal,
    itemCount,
    coupon,
    applyCoupon,
  } = useCart();
  const { company, refreshCompanyInfo } = useCompanyInfo();
  const hasAttemptedCompanyRefreshRef = useRef(false);
  const isStoreOrdersBlocked = !company.isComplete;

  useEffect(() => {
    if (!company.isComplete && !hasAttemptedCompanyRefreshRef.current) {
      hasAttemptedCompanyRefreshRef.current = true;
      void refreshCompanyInfo();
    }
  }, [company.isComplete, refreshCompanyInfo]);

  const [couponCode, setCouponCode] = useState("");
  const [couponError, setCouponError] = useState<string | null>(null);
  const {
    cartSummary,
    isCalculatingCart,
    calculationError,
    isApplyingCoupon,
    hasInvalidCoupon,
    invalidatedCouponNotice,
    clearInvalidatedCouponNotice,
    unavailableItemsByVariantId,
    hasUnavailableItems,
    applyCouponCode,
    getLinePricing,
    refreshCartCalculation,
  } = useCartCalculation();

  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const removeButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  const { confirm, confirmDialog } = useConfirm({
    onError: (error) => {
      toast.error(getErrorMessage(error));
    },
  });

  const setRemoveButtonRef =
    (id: string) => (element: HTMLButtonElement | null) => {
      if (element) {
        removeButtonRefs.current.set(id, element);
      } else {
        removeButtonRefs.current.delete(id);
      }
    };

  const focusAfterRemoval = (nextFocusItemId: string | null) => {
    const nextButton = nextFocusItemId
      ? removeButtonRefs.current.get(nextFocusItemId)
      : null;
    if (nextButton) {
      nextButton.focus();
      return;
    }
    headingRef.current?.focus();
  };

  const handleRemoveItem = async (id: string, name: string) => {
    const currentIndex = items.findIndex((item) => item.id === id);
    const nextFocusItemId =
      items[currentIndex + 1]?.id ?? items[currentIndex - 1]?.id ?? null;
    let removed = false;

    await confirm({
      title: "Ürünü sepetten çıkar",
      description: `${name} sepetinizden kaldırılacak. Devam etmek istiyor musunuz?`,
      confirmLabel: "Evet, Çıkar",
      cancelLabel: "Vazgeç",
      tone: "danger",
      onConfirm: () => {
        removeItem(id);
        removed = true;
        toast.info(`${name} sepetten çıkarıldı.`);
      },
      onCloseAutoFocus: (event) => {
        if (!removed) return;
        event.preventDefault();
        focusAfterRemoval(nextFocusItemId);
      },
    });
  };

  const handleDirectRemoveUnavailable = (id: string, name: string) => {
    const currentIndex = items.findIndex((item) => item.id === id);
    const nextFocusItemId =
      items[currentIndex + 1]?.id ?? items[currentIndex - 1]?.id ?? null;
    removeItem(id);
    toast.info(`${name} sepetten çıkarıldı.`);
    focusAfterRemoval(nextFocusItemId);
  };

  const handleApplyCoupon = async () => {
    if (!couponCode.trim()) return;

    setCouponError(null);
    const result = await applyCouponCode(couponCode);
    if (result.success) {
      toast.success(result.message);
    } else {
      setCouponError(result.message);
      toast.error(result.message);
    }
  };

  const handleRemoveCoupon = () => {
    setCouponCode("");
    applyCoupon(null);
    setCouponError(null);
    clearInvalidatedCouponNotice();
  };

  const displaySubtotal = cartSummary ? cartSummary.subtotal : subtotal;
  const displayDiscount = cartSummary ? cartSummary.discount : 0;
  const displayShipping = cartSummary ? cartSummary.shippingCost : null;
  const displayTotal = cartSummary ? cartSummary.total : null;
  const displayedCouponError =
    couponError ||
    (cartSummary?.couponError
      ? `Kupon artık geçerli değil: ${cartSummary.couponError}`
      : invalidatedCouponNotice) ||
    null;
  const isCheckoutDisabled =
    isStoreOrdersBlocked ||
    hasUnavailableItems ||
    hasInvalidCoupon ||
    isCalculatingCart ||
    Boolean(calculationError) ||
    displayTotal === null;

  return (
    <div className="min-h-screen bg-stone-50 font-sans text-stone-900 selection:bg-amber-200">
      <Header />

      <main
        id="main-content"
        tabIndex={-1}
        className="container mx-auto px-4 py-24 outline-none md:px-8 md:py-32"
      >
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="mb-8 font-serif text-3xl font-bold focus:outline-none md:text-4xl"
        >
          Alışveriş Sepetim{hydrated ? ` (${itemCount})` : ""}
        </h1>

        {!hydrated ? (
          <CartPageSkeleton />
        ) : items.length > 0 ? (
          <div className="flex flex-col gap-12 lg:flex-row">
            {/* --- SEPET ÜRÜNLER (SOL) --- */}
            <div className="flex-1 space-y-6">
              {hasUnavailableItems && (
                <div
                  role="alert"
                  className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
                >
                  <AlertTriangle
                    className="mt-0.5 h-5 w-5 shrink-0 text-amber-600"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-semibold">
                      Sepetinizdeki bazı ürünlerde stok veya satış durumu
                      değişikliği var.
                    </p>
                    <p className="mt-0.5 text-xs text-amber-900/90">
                      Ödemeye geçmeden önce işaretli ürünleri sepetten çıkarın
                      veya miktarlarını güncelleyin.
                    </p>
                  </div>
                </div>
              )}

              <AnimatePresence>
                {items.map((item) => {
                  const { unitPrice, lineTotal } = getLinePricing(item);
                  const unavailable = unavailableItemsByVariantId.get(
                    item.variantId,
                  );
                  const maxAllowedQty = Math.min(
                    item.maxStock ?? MAX_CART_LINE_QUANTITY,
                    MAX_CART_LINE_QUANTITY,
                  );
                  const isAtMaxQty = item.quantity >= maxAllowedQty;

                  return (
                    <motion.div
                      key={item.id}
                      layout
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 20, transition: { duration: 0.2 } }}
                      className={`group relative rounded-xl border bg-white p-5 shadow-sm transition-colors ${
                        unavailable
                          ? "border-rose-300 bg-rose-50/30"
                          : "border-stone-100"
                      }`}
                    >
                      <div className="flex gap-5">
                        {/* Ürün Resmi */}
                        <div className="relative h-32 w-24 flex-shrink-0 overflow-hidden rounded-lg bg-stone-100 md:h-40 md:w-32">
                          <AppImage
                            src={item.image}
                            alt={item.name}
                            fill
                            sizes="(min-width: 768px) 128px, 96px"
                            className="object-cover"
                          />
                        </div>

                        {/* Ürün Bilgisi */}
                        <div className="flex min-w-0 flex-1 flex-col justify-between">
                          <div>
                            <h3 className="mb-1 pr-8 font-serif text-lg font-bold">
                              {item.name}
                            </h3>
                            {item.variant && (
                              <p className="text-sm text-stone-500">
                                Varyant: {item.variant}
                              </p>
                            )}
                          </div>

                          {/* Miktar & Fiyat */}
                          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                            {/* Miktar Seçici */}
                            <div className="flex items-center overflow-hidden rounded-full border border-stone-200 shadow-sm">
                              <button
                                type="button"
                                onClick={() =>
                                  updateQuantity(item.id, item.quantity - 1)
                                }
                                aria-label={`${item.name} miktarını azalt`}
                                className="flex h-11 w-11 items-center justify-center text-stone-600 transition-colors hover:bg-stone-50"
                              >
                                <Minus className="h-4 w-4" aria-hidden="true" />
                              </button>
                              <span className="w-10 text-center font-medium">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateQuantity(item.id, item.quantity + 1)
                                }
                                disabled={isAtMaxQty || Boolean(unavailable)}
                                aria-label={
                                  isAtMaxQty
                                    ? `${item.name} için maksimum adet sınırına ulaşıldı`
                                    : `${item.name} miktarını artır`
                                }
                                className="flex h-11 w-11 items-center justify-center text-stone-600 transition-colors hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                <Plus className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>

                            {/* Fiyat */}
                            <div className="text-right">
                              <p className="text-lg font-medium">
                                {formatPrice(lineTotal)}
                              </p>
                              <p className="text-xs text-stone-500">
                                Birim: {formatPrice(unitPrice)}
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Silme Butonu */}
                        <button
                          ref={setRemoveButtonRef(item.id)}
                          type="button"
                          onClick={() => void handleRemoveItem(item.id, item.name)}
                          aria-label={`${item.name} ürününü sepetten sil`}
                          className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full text-stone-500 transition-colors hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                        >
                          <Trash2 className="h-5 w-5" aria-hidden="true" />
                        </button>
                      </div>

                      {unavailable && (
                        <div
                          role="alert"
                          className="mt-4 flex flex-col gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex items-start gap-2">
                            <AlertTriangle
                              className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                              aria-hidden="true"
                            />
                            <span>{unavailable.message}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {unavailable.reason === "INSUFFICIENT_STOCK" &&
                              unavailable.availableStock > 0 && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="border-amber-400 bg-white text-amber-900 hover:bg-amber-50"
                                  onClick={() =>
                                    updateQuantity(
                                      item.id,
                                      unavailable.availableStock,
                                      unavailable.availableStock,
                                    )
                                  }
                                >
                                  Miktarı {unavailable.availableStock} yap
                                </Button>
                              )}
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="border-rose-300 bg-white text-rose-700 hover:bg-rose-100"
                              onClick={() =>
                                handleDirectRemoveUnavailable(
                                  item.id,
                                  item.name,
                                )
                              }
                            >
                              Sepetten çıkar
                            </Button>
                          </div>
                        </div>
                      )}
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>

            {/* --- SİPARİŞ ÖZETİ (SAĞ) --- */}
            <div className="flex-shrink-0 lg:w-[400px]">
              <div className="sticky top-32 rounded-xl border border-stone-100 bg-white p-8 shadow-sm">
                <h2 className="mb-6 font-serif text-xl font-bold">
                  Sipariş Özeti
                </h2>

                {calculationError && (
                  <div
                    role="alert"
                    className="mb-6 space-y-3 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
                  >
                    <p className="font-medium">{calculationError}</p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={refreshCartCalculation}
                      className="gap-2 border-rose-300 bg-white text-rose-700 hover:bg-rose-100"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Tekrar Dene
                    </Button>
                  </div>
                )}

                <div className="mb-6 space-y-4">
                  <div className="flex justify-between text-stone-600">
                    <span>Ara Toplam</span>
                    <span>{formatPrice(displaySubtotal)}</span>
                  </div>

                  {/* Discount Row */}
                  {displayDiscount > 0 && (
                    <div className="flex justify-between text-green-600">
                      <span className="flex items-center gap-1">
                        <Tag className="h-4 w-4" aria-hidden="true" />
                        İndirim (
                        {coupon?.code || cartSummary?.coupon?.code || couponCode}
                        )
                      </span>
                      <span>-{formatPrice(displayDiscount)}</span>
                    </div>
                  )}

                  <div className="flex justify-between text-stone-600">
                    <span>Kargo</span>
                    {isCalculatingCart ? (
                      <span className="text-sm text-stone-500">
                        Hesaplanıyor...
                      </span>
                    ) : calculationError || displayShipping === null ? (
                      <span className="text-sm text-rose-600">
                        Hesaplanamadı
                      </span>
                    ) : displayShipping === 0 ? (
                      <span className="font-medium text-green-600">Bedava</span>
                    ) : (
                      <span>{formatPrice(displayShipping)}</span>
                    )}
                  </div>
                  <div className="flex items-baseline justify-between gap-2 border-t border-stone-100 pt-4">
                    <div>
                      <span className="text-lg font-bold text-stone-900">
                        Toplam
                      </span>
                      <span className="ml-1.5 text-xs font-normal text-stone-500">
                        (KDV dahil)
                      </span>
                    </div>
                    <span className="text-2xl font-bold text-amber-600">
                      {isCalculatingCart
                        ? "Hesaplanıyor..."
                        : calculationError || displayTotal === null
                          ? "—"
                          : formatPrice(displayTotal)}
                    </span>
                  </div>
                </div>

                {/* İndirim Kodu Alanı */}
                <div className="mb-6">
                  {!coupon?.valid ? (
                    <div className="flex gap-2">
                      <label htmlFor="cart-coupon-input" className="sr-only">
                        İndirim kodu
                      </label>
                      <Input
                        id="cart-coupon-input"
                        placeholder="İndirim kodu"
                        value={couponCode}
                        onChange={(e) => {
                          setCouponCode(e.target.value.toUpperCase());
                          if (couponError) setCouponError(null);
                        }}
                        className="min-h-11 border-stone-200 bg-stone-50 uppercase"
                        disabled={isApplyingCoupon}
                        aria-invalid={Boolean(displayedCouponError)}
                        aria-describedby={
                          displayedCouponError ? "cart-coupon-error" : undefined
                        }
                      />
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11 min-w-[80px] border-stone-300 text-stone-700"
                        onClick={handleApplyCoupon}
                        disabled={isApplyingCoupon || !couponCode.trim()}
                      >
                        {isApplyingCoupon ? (
                          <Loader2
                            className="h-4 w-4 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          "Uygula"
                        )}
                      </Button>
                    </div>
                  ) : (
                    <div
                      className={`flex items-center justify-between rounded-lg border px-4 py-2 ${
                        cartSummary?.couponError
                          ? "border-rose-200 bg-rose-50"
                          : "border-green-200 bg-green-50"
                      }`}
                    >
                      <span
                        className={`flex items-center gap-2 font-medium ${
                          cartSummary?.couponError
                            ? "text-rose-700"
                            : "text-green-700"
                        }`}
                      >
                        {cartSummary?.couponError ? (
                          <XCircle className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <CheckCircle className="h-4 w-4" aria-hidden="true" />
                        )}
                        {cartSummary?.couponError
                          ? `${coupon.code} geçersiz`
                          : `${coupon.code} uygulandı`}
                      </span>
                      <button
                        type="button"
                        onClick={handleRemoveCoupon}
                        aria-label="Kuponu kaldır"
                        className={`-mr-2 inline-flex h-11 w-11 items-center justify-center rounded-full transition-colors ${
                          cartSummary?.couponError
                            ? "text-rose-600 hover:bg-rose-100 hover:text-rose-800"
                            : "text-green-700 hover:bg-green-100 hover:text-green-900"
                        }`}
                      >
                        <XCircle className="h-5 w-5" aria-hidden="true" />
                      </button>
                    </div>
                  )}

                  {displayedCouponError && (
                    <p
                      id="cart-coupon-error"
                      role="alert"
                      className="mt-2 flex items-center gap-1 text-sm text-rose-600"
                    >
                      <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {displayedCouponError}
                    </p>
                  )}
                </div>

                <Button
                  type="button"
                  disabled={isCheckoutDisabled}
                  onClick={() => {
                    if (isCheckoutDisabled || hasInvalidCoupon) return;
                    router.push("/odeme");
                  }}
                  className="mb-4 h-14 w-full bg-stone-900 text-lg font-medium text-white shadow-lg transition-all hover:bg-amber-600 hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Ödemeye Geç{" "}
                  <ArrowRight className="ml-2 h-5 w-5" aria-hidden="true" />
                </Button>

                {hasUnavailableItems && (
                  <p className="mb-4 text-center text-xs text-rose-600">
                    Devam etmek için stokta olmayan ürünleri güncelleyin veya
                    çıkarın.
                  </p>
                )}

                {isStoreOrdersBlocked && (
                  <div
                    role="alert"
                    className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900"
                  >
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                      aria-hidden="true"
                    />
                    <span>{STORE_LEGAL_INFO_INCOMPLETE_MESSAGE}</span>
                  </div>
                )}

                <div className="flex items-center justify-center gap-2 text-xs text-stone-500">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Güvenli Ödeme & Şifreli Alışveriş</span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          // --- BOŞ SEPET DURUMU ---
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex flex-col items-center justify-center py-20 text-center"
          >
            <div className="mb-6 flex h-24 w-24 items-center justify-center rounded-full bg-stone-100 text-stone-400">
              <ShoppingBag className="h-12 w-12" aria-hidden="true" />
            </div>
            <h2 className="mb-2 font-serif text-2xl font-bold text-stone-800">
              Sepetinizde ürün bulunmuyor.
            </h2>
            <p className="mb-8 max-w-md text-stone-500">
              Yeni sezonun en şık parçalarını keşfetmek için koleksiyonlarımıza
              göz atabilirsiniz.
            </p>
            <Button
              asChild
              className="h-auto gap-2 bg-stone-900 px-8 py-6 text-lg text-white hover:bg-amber-600"
            >
              <Link href="/">
                <ArrowLeft className="h-5 w-5" aria-hidden="true" /> Alışverişe
                Dön
              </Link>
            </Button>
          </motion.div>
        )}
      </main>

      {confirmDialog}

      <Footer />
    </div>
  );
}
