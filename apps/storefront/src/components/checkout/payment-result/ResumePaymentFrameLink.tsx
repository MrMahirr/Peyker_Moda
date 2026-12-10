"use client";

import Link from "next/link";
import { CreditCard } from "lucide-react";
import { usePaymentFrameUrl } from "@/hooks/usePaymentFrameUrl";

export function ResumePaymentFrameLink({
  orderId,
}: {
  orderId: string | null;
}) {
  const paymentFrameUrl = usePaymentFrameUrl(orderId);

  if (!orderId || !paymentFrameUrl) return null;

  return (
    <Link
      href={`/odeme/guvenli?orderId=${encodeURIComponent(orderId)}`}
      className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900 transition hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
    >
      <CreditCard className="h-4 w-4" aria-hidden="true" />
      Ödeme formuna geri dön
    </Link>
  );
}
