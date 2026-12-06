"use client";

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { Trash2, Plus, Minus, ArrowRight, ArrowLeft, ShoppingBag, ShieldCheck, Loader2, CheckCircle, XCircle, Tag, AlertTriangle } from 'lucide-react';
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { useCompanyInfo } from "@/components/providers/CompanyInfoProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatPrice } from "@/lib/utils";
import { useCart } from "@/lib/CartContext";
import { useCartCalculation } from "@/lib/cart/useCartCalculation";
import { storeApi } from "@/lib/api";
import { STORE_LEGAL_INFO_INCOMPLETE_MESSAGE } from "@/lib/api/companyService";
import Swal from "sweetalert2";
import { toast } from "sonner";

export default function CartPage() {
  const router = useRouter();
  const { items, updateQuantity, removeItem, subtotal, itemCount, coupon, applyCoupon } = useCart();
  const { company, refreshCompanyInfo } = useCompanyInfo();
  const hasAttemptedCompanyRefreshRef = useRef(false);
  const isStoreOrdersBlocked = !company.isComplete;

  useEffect(() => {
    if (!company.isComplete && !hasAttemptedCompanyRefreshRef.current) {
      hasAttemptedCompanyRefreshRef.current = true;
      void refreshCompanyInfo();
    }
  }, [company.isComplete, refreshCompanyInfo]);

  // Coupon state
  const [couponCode, setCouponCode] = useState(coupon?.code || "");
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const { cartSummary, isCalculatingCart, getLinePricing } = useCartCalculation();

  // Apply coupon
  const handleRemoveItem = (id: string, name: string) => {
    Swal.fire({
      title: 'Emin misiniz?',
      text: `${name} sepetten silinecek!`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Evet, sil!',
      cancelButtonText: 'İptal'
    }).then((result) => {
      if (result.isConfirmed) {
        removeItem(id);
        toast.info(`${name} sepetten çıkarıldı.`);
      }
    });
  };

  const handleApplyCoupon = async () => {
    if (!couponCode.trim()) return;

    setCouponLoading(true);
    setCouponError(null);
    try {
      const result = await storeApi.validateCoupon(couponCode, subtotal);
      if (result.valid) {
        applyCoupon({
          code: couponCode,
          valid: true,
          discount: result.discount,
          discountType: result.discountType,
          message: result.message
        });
        toast.success(result.message || 'Kupon uygulandı!');
      } else {
        setCouponError(result.message || 'Geçersiz kupon kodu');
        toast.error(result.message || 'Geçersiz kupon kodu');
      }
    } catch (error) {
      setCouponError('Kupon doğrulanamadı');
      toast.error('Kupon doğrulanamadı');
    } finally {
      setCouponLoading(false);
    }
  };

  // Remove coupon
  const handleRemoveCoupon = () => {
    setCouponCode("");
    applyCoupon(null);
    setCouponError(null);
  };

  const displaySubtotal = cartSummary ? cartSummary.subtotal : subtotal;
  const displayDiscount = cartSummary ? cartSummary.discount : 0;
  const displayShipping = cartSummary ? cartSummary.shippingCost : null;
  const displayTotal = cartSummary ? cartSummary.total : null;
  const displayedCouponError = couponError || cartSummary?.couponError || null;

  return (
    <div className="min-h-screen bg-stone-50 font-sans text-stone-900 selection:bg-amber-200">
      <Header />

      <main className="container mx-auto px-4 md:px-8 py-24 md:py-32">
        <h1 className="text-3xl md:text-4xl font-serif font-bold mb-8">Alışveriş Sepetim ({itemCount})</h1>

        {items.length > 0 ? (
          <div className="flex flex-col lg:flex-row gap-12">

            {/* --- SEPET ÜRÜNLER (SOL) --- */}
            <div className="flex-1 space-y-6">
              <AnimatePresence>
                {items.map((item) => {
                  const { unitPrice, lineTotal } = getLinePricing(item);
                  return (
                  <motion.div
                    key={item.id}
                    layout
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 20, transition: { duration: 0.2 } }}
                    className="bg-white rounded-xl p-5 shadow-sm border border-stone-100 flex gap-5 relative group"
                  >
                    {/* Ürün Resmi */}
                    <div className="relative w-24 h-32 md:w-32 md:h-40 flex-shrink-0 rounded-lg overflow-hidden bg-stone-100">
                      <Image src={item.image} alt={item.name} fill className="object-cover" />
                    </div>

                    {/* Ürün Bilgisi */}
                    <div className="flex-1 flex flex-col justify-between">
                      <div>
                        <h3 className="font-serif font-bold text-lg mb-1 pr-8">{item.name}</h3>
                        {item.variant && (
                          <p className="text-sm text-stone-500">Varyant: {item.variant}</p>
                        )}
                      </div>

                      {/* Miktar & Fiyat */}
                      <div className="flex items-center justify-between mt-4">
                        {/* Miktar Seçici */}
                        <div className="flex items-center border border-stone-200 rounded-full overflow-hidden shadow-sm">
                          <button
                            onClick={() => updateQuantity(item.id, item.quantity - 1)}
                            className="p-2 hover:bg-stone-50 text-stone-600"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <span className="w-10 text-center font-medium">{item.quantity}</span>
                          <button
                            onClick={() => updateQuantity(item.id, item.quantity + 1)}
                            className="p-2 hover:bg-stone-50 text-stone-600"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Fiyat */}
                        <div className="text-right">
                          <p className="font-medium text-lg">{formatPrice(lineTotal)}</p>
                          <p className="text-xs text-stone-500">Birim: {formatPrice(unitPrice)}</p>
                        </div>
                      </div>
                    </div>

                    {/* Silme Butonu */}
                    <button
                      onClick={() => handleRemoveItem(item.id, item.name)}
                      className="absolute top-4 right-4 p-2 text-stone-400 hover:text-rose-600 transition-colors rounded-full hover:bg-rose-50"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>

            {/* --- SİPARİŞ ÖZETİ (SAĞ) --- */}
            <div className="lg:w-[400px] flex-shrink-0">
              <div className="bg-white p-8 rounded-xl shadow-sm border border-stone-100 sticky top-32">
                <h2 className="text-xl font-serif font-bold mb-6">Sipariş Özeti</h2>

                <div className="space-y-4 mb-6">
                  <div className="flex justify-between text-stone-600">
                    <span>Ara Toplam</span>
                    <span>{formatPrice(displaySubtotal)}</span>
                  </div>

                  {/* Discount Row */}
                  {displayDiscount > 0 && (
                    <div className="flex justify-between text-green-600">
                      <span className="flex items-center gap-1">
                        <Tag className="w-4 h-4" />
                        İndirim ({coupon?.code || cartSummary?.coupon?.code || couponCode})
                      </span>
                      <span>-{formatPrice(displayDiscount)}</span>
                    </div>
                  )}

                  <div className="flex justify-between text-stone-600">
                    <span>Kargo</span>
                    {isCalculatingCart || displayShipping === null ? (
                      <span className="text-stone-400 text-sm">Hesaplanıyor...</span>
                    ) : displayShipping === 0 ? (
                      <span className="text-green-600 font-medium">Bedava</span>
                    ) : (
                      <span>{formatPrice(displayShipping)}</span>
                    )}
                  </div>
                  <div className="pt-4 border-t border-stone-100 flex justify-between items-baseline gap-2">
                    <div>
                      <span className="font-bold text-lg text-stone-900">Toplam</span>
                      <span className="ml-1.5 text-xs font-normal text-stone-500">(KDV dahil)</span>
                    </div>
                    <span className="font-bold text-2xl text-amber-600">
                      {isCalculatingCart || displayTotal === null
                        ? 'Hesaplanıyor...'
                        : formatPrice(displayTotal)}
                    </span>
                  </div>
                </div>

                {/* İndirim Kodu Alanı */}
                <div className="mb-6">
                  {!coupon?.valid ? (
                    <div className="flex gap-2">
                      <Input
                        placeholder="İndirim kodu"
                        value={couponCode}
                        onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                        className="bg-stone-50 border-stone-200 uppercase"
                        disabled={couponLoading}
                      />
                      <Button
                        variant="outline"
                        className="border-stone-300 text-stone-600 min-w-[80px]"
                        onClick={handleApplyCoupon}
                        disabled={couponLoading || !couponCode.trim()}
                      >
                        {couponLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Uygula'}
                      </Button>
                    </div>
                  ) : (
                    <div
                      className={`flex items-center justify-between rounded-lg px-4 py-3 border ${
                        cartSummary?.couponError
                          ? "bg-rose-50 border-rose-200"
                          : "bg-green-50 border-green-200"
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
                          <XCircle className="w-4 h-4" />
                        ) : (
                          <CheckCircle className="w-4 h-4" />
                        )}
                        {cartSummary?.couponError
                          ? `${coupon.code} geçersiz`
                          : `${coupon.code} uygulandı`}
                      </span>
                      <button
                        onClick={handleRemoveCoupon}
                        className={
                          cartSummary?.couponError
                            ? "text-rose-600 hover:text-rose-800"
                            : "text-green-600 hover:text-green-800"
                        }
                      >
                        <XCircle className="w-5 h-5" />
                      </button>
                    </div>
                  )}

                  {displayedCouponError && (
                    <p className="text-sm text-rose-500 mt-2 flex items-center gap-1">
                      <XCircle className="w-4 h-4 shrink-0" />
                      {displayedCouponError}
                    </p>
                  )}
                </div>

                <Button 
                  disabled={isStoreOrdersBlocked}
                  onClick={() => {
                    if (isStoreOrdersBlocked) return;
                    const token = localStorage.getItem('accessToken');
                    if (!token) {
                      toast.info("Ödeme adımına geçmek için lütfen giriş yapın.");
                      router.push('/giris?returnUrl=/odeme');
                    } else {
                      router.push('/odeme');
                    }
                  }}
                  className="w-full bg-stone-900 hover:bg-amber-600 text-white h-14 text-lg font-medium shadow-lg hover:shadow-xl transition-all mb-4 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Ödemeye Geç <ArrowRight className="w-5 h-5 ml-2" />
                </Button>

                {isStoreOrdersBlocked && (
                  <div
                    role="alert"
                    className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900 flex items-start gap-2"
                  >
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{STORE_LEGAL_INFO_INCOMPLETE_MESSAGE}</span>
                  </div>
                )}

                <div className="flex items-center justify-center gap-2 text-stone-400 text-xs">
                  <ShieldCheck className="w-4 h-4" />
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
            <div className="w-24 h-24 bg-stone-100 rounded-full flex items-center justify-center mb-6 text-stone-300">
              <ShoppingBag className="w-12 h-12" />
            </div>
            <h2 className="text-2xl font-serif font-bold mb-2 text-stone-800">Sepetinizde ürün bulunmuyor.</h2>
            <p className="text-stone-500 mb-8 max-w-md">
              Yeni sezonun en şık parçalarını keşfetmek için koleksiyonlarımıza göz atabilirsiniz.
            </p>
            <Link href="/">
              <Button className="bg-stone-900 hover:bg-amber-600 text-white px-8 py-6 h-auto text-lg gap-2">
                <ArrowLeft className="w-5 h-5" /> Alışverişe Dön
              </Button>
            </Link>
          </motion.div>
        )}
      </main>

      <Footer />
    </div>
  );
}