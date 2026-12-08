"use client";

import Link from "next/link";
import { Info, LogIn } from "lucide-react";

interface CheckoutGuestAccountNoticeProps {
  className?: string;
}

/**
 * Misafir siparişte kullanılan e-posta kayıtlı bir hesapla eşleştiğinde
 * gösterilen, engelleyici olmayan nazik bilgilendirme kutusu.
 */
export function CheckoutGuestAccountNotice({
  className,
}: CheckoutGuestAccountNoticeProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-xl border border-amber-200/90 bg-amber-50/70 p-4 text-left text-sm text-amber-950 ${className ?? ""}`}
    >
      <div className="flex items-start gap-3">
        <Info
          className="mt-0.5 h-5 w-5 shrink-0 text-amber-600"
          aria-hidden="true"
        />
        <div className="space-y-2">
          <p className="font-medium text-amber-950">
            Bu e-posta adresiyle kayıtlı bir hesabınız bulunuyor.
          </p>
          <p className="text-xs leading-relaxed text-amber-900/90">
            Bir sonraki alışverişinizde hesabınıza giriş yaparak kayıtlı
            adreslerinizi kullanabilir ve yeni siparişlerinizi tek yerden
            takip edebilirsiniz.
          </p>
          <Link
            href="/giris"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 -ml-2 text-xs font-semibold text-amber-900 underline decoration-amber-600/70 underline-offset-4 transition-colors hover:text-stone-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Giriş Yap</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
