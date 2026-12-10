import { Suspense } from "react";
import { buildPageMetadata } from "@/lib/seo/pageMetadata";
import PaymentFrameContent from "./PaymentFrameContent";

export const metadata = buildPageMetadata({
  title: "Güvenli Ödeme",
  path: "/odeme/guvenli",
  noindex: true,
  nofollow: true,
});

export default function SecurePaymentPage() {
  return (
    <Suspense fallback={<div className="min-h-screen animate-pulse bg-stone-50" />}>
      <PaymentFrameContent />
    </Suspense>
  );
}
