"use client";

import { useRef, useState } from "react";
import Script from "next/script";
import { PAYMENT_IFRAME_ID, PAYMENT_IFRAME_RESIZER_URL } from "@/lib/payment/presentation";

declare global {
  interface Window {
    iFrameResize?: (options: Record<string, never>, selector: string) => void;
  }
}

interface PaymentFrameProps {
  url: string;
  iframeId?: string;
  resizerScriptUrl?: string;
}

export function PaymentFrame({
  url,
  iframeId = PAYMENT_IFRAME_ID,
  resizerScriptUrl = PAYMENT_IFRAME_RESIZER_URL,
}: PaymentFrameProps) {
  const [loaded, setLoaded] = useState(false);
  const [resizerFailed, setResizerFailed] = useState(false);
  const hasResizedRef = useRef(false);

  const bindResizer = () => {
    if (hasResizedRef.current || !window.iFrameResize) return;
    window.iFrameResize({}, `#${iframeId}`);
    hasResizedRef.current = true;
  };

  return (
    <div className="relative min-h-[600px] overflow-hidden rounded-xl bg-white">
      {!loaded && (
        <div
          className="absolute inset-0 z-10 animate-pulse bg-stone-100 p-6"
          aria-hidden="true"
        >
          <div className="mx-auto max-w-lg space-y-5">
            <div className="h-7 w-2/3 rounded bg-stone-200" />
            <div className="h-12 rounded-lg bg-stone-200" />
            <div className="h-12 rounded-lg bg-stone-200" />
            <div className="h-12 rounded-lg bg-stone-200" />
            <div className="h-12 rounded-lg bg-amber-100" />
          </div>
          <span className="sr-only">Güvenli ödeme formu yükleniyor…</span>
        </div>
      )}
      <iframe
        id={iframeId}
        src={url}
        title="Güvenli ödeme formu"
        className="h-[80vh] min-h-[600px] w-full"
        style={{ border: 0 }}
        scrolling="auto"
        data-resizer-failed={resizerFailed}
        allow="payment"
        onLoad={() => setLoaded(true)}
      />
      <Script
        src={resizerScriptUrl}
        strategy="afterInteractive"
        onReady={bindResizer}
        onError={() => setResizerFailed(true)}
      />
    </div>
  );
}
