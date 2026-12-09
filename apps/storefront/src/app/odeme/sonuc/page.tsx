import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { buildPageMetadata } from "@/lib/seo/pageMetadata";
import PaymentResultContent from "./PaymentResultContent";

export const metadata = buildPageMetadata({
  title: "Ödeme Sonucu",
  path: "/odeme/sonuc",
  noindex: true,
  nofollow: true,
});

function PaymentResultFallback() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-stone-50 text-stone-600">
      <Loader2 className="mb-3 h-10 w-10 animate-spin text-amber-600" />
      <p className="text-sm font-medium">Ödeme sonucu yükleniyor...</p>
    </div>
  );
}

export default function PaymentResultPage() {
  return (
    <Suspense fallback={<PaymentResultFallback />}>
      <PaymentResultContent />
    </Suspense>
  );
}
