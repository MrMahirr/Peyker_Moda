"use client";

import type { RefObject } from "react";
import Link from "next/link";
import Footer from "@/components/layout/Footer";
import Header from "@/components/layout/Header";
import { Button } from "@/components/ui/button";
import { PaidPreviousOrderBanner } from "./PendingOrderBanner";
import type { PaidPreviousOrderNotice } from "./types";

interface CheckoutEmptyStateProps {
  headingRef: RefObject<HTMLHeadingElement | null>;
  paidPreviousOrder: PaidPreviousOrderNotice | null;
  isGuest: boolean;
  onDismissPaidPreviousOrder: () => void;
}

export function CheckoutEmptyState({
  headingRef,
  paidPreviousOrder,
  isGuest,
  onDismissPaidPreviousOrder,
}: CheckoutEmptyStateProps) {
  return (
    <div className="min-h-screen bg-stone-50 font-sans text-stone-900">
      <Header />
      <main
        id="main-content"
        tabIndex={-1}
        className="container mx-auto px-4 py-32 text-center outline-none"
      >
        {paidPreviousOrder && (
          <div className="mx-auto mb-8 max-w-2xl">
            <PaidPreviousOrderBanner
              notice={paidPreviousOrder}
              hasCartItems={false}
              isGuest={isGuest}
              onDismiss={onDismissPaidPreviousOrder}
            />
          </div>
        )}
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="mb-4 font-serif text-2xl font-bold focus:outline-none"
        >
          Sepetiniz boş
        </h1>
        <p className="mb-8 text-stone-500">
          Ödeme yapmak için önce sepetinize ürün ekleyin.
        </p>
        <Link href="/">
          <Button className="min-h-[44px] bg-stone-900 hover:bg-amber-600">
            Alışverişe Başla
          </Button>
        </Link>
      </main>
      <Footer />
    </div>
  );
}
