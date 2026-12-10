"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function PaymentReturnContent({
  orderId,
}: {
  orderId: string | null;
}) {
  const router = useRouter();
  const overlayRef = useRef<HTMLDivElement>(null);
  const resultPath = `/odeme/sonuc${orderId ? `?orderId=${encodeURIComponent(orderId)}` : ""}`;

  useEffect(() => {
    overlayRef.current?.focus();
    if (window.top && window.top !== window.self) {
      try {
        window.top.location.replace(resultPath);
        return;
      } catch {
        // Üst pencereye erişim engellenirse router ile sonuç sayfasına dön.
      }
    }
    router.replace(resultPath);
  }, [resultPath, router]);

  return (
    <div
      ref={overlayRef}
      tabIndex={-1}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-stone-50 px-4 text-center text-stone-800"
    >
      <main className="flex flex-col items-center">
        <div role="status" aria-live="polite">
          <h1 className="font-serif text-2xl font-bold">
            Yönlendiriliyorsunuz…
          </h1>
          <p className="mt-2 text-sm text-stone-600">
            Ödeme sonucunuz güvenli şekilde kontrol ediliyor.
          </p>
        </div>
        <Link
          href={resultPath}
          target="_top"
          className="mt-5 rounded-lg px-4 py-2 text-sm font-semibold text-amber-800 underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
        >
          Ödeme sonucuna devam et
        </Link>
      </main>
    </div>
  );
}
