"use client";

import Link from "next/link";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import { CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CheckoutGuestAccountNotice } from "./CheckoutGuestAccountNotice";

const checkoutCardVariants: Variants = {
  hidden: { opacity: 0, scale: 0.96 },
  visible: {
    opacity: 1,
    scale: 1,
    transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] },
  },
};

interface CheckoutOrderSuccessProps {
  orderNumber: string;
  reservationExpiresAt: string | null;
  isGuest: boolean;
  accountExists: boolean;
}

export function CheckoutOrderSuccess({
  orderNumber,
  reservationExpiresAt,
  isGuest,
  accountExists,
}: CheckoutOrderSuccessProps) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.div
      variants={shouldReduceMotion ? undefined : checkoutCardVariants}
      initial={shouldReduceMotion ? false : "hidden"}
      animate="visible"
      className="mx-auto max-w-lg rounded-2xl bg-white p-8 text-center shadow-lg"
    >
      <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-green-100">
        <CheckCircle className="h-10 w-10 text-green-600" aria-hidden="true" />
      </div>
      <h1 className="mb-2 font-serif text-2xl font-bold text-stone-900">
        Siparişiniz Alındı!
      </h1>
      <p className="mb-4 text-stone-500">Siparişiniz başarıyla oluşturuldu.</p>

      <div className="mb-6 rounded-lg bg-stone-100 p-4">
        <p className="text-sm text-stone-600">Sipariş Numaranız</p>
        <p className="font-mono text-2xl font-bold text-amber-600">
          {orderNumber}
        </p>
      </div>

      {reservationExpiresAt && (
        <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
          <p className="font-semibold">Ödeme için son tarih</p>
          <p className="mt-0.5 font-mono font-medium">
            {new Date(reservationExpiresAt).toLocaleString("tr-TR", {
              year: "numeric",
              month: "long",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </p>
        </div>
      )}

      {isGuest && accountExists && (
        <CheckoutGuestAccountNotice className="mb-6" />
      )}

      <p className="mb-8 text-sm text-stone-500">
        {isGuest
          ? "Sipariş durumunuzu takip etmek için sipariş numaranızı saklayın. Sipariş takibi sayfasından e-posta doğrulama koduyla durumunu öğrenebilirsiniz."
          : "Sipariş durumunuzu takip etmek için bu numarayı saklayın."}
      </p>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Link href="/" className="flex-1">
          <Button variant="outline" className="min-h-[44px] w-full">
            Ana Sayfa
          </Button>
        </Link>
        <Link
          href={isGuest ? "/siparis-takip" : "/profil?tab=orders"}
          className="flex-1"
        >
          <Button className="min-h-[44px] w-full bg-stone-900 hover:bg-amber-600">
            {isGuest ? "Siparişi Takip Et" : "Siparişlerime Git"}
          </Button>
        </Link>
      </div>
    </motion.div>
  );
}
