export type PaymentPresentation =
  | { kind: "redirect"; url: string }
  | { kind: "iframe"; url: string }
  | { kind: "html"; html: string };

export const PAYMENT_IFRAME_ID = "paytriframe";
export const PAYMENT_IFRAME_RESIZER_URL =
  "https://www.paytr.com/js/iframeResizer.min.js";
// Keep aligned with PAYMENT_ATTEMPT_TTL_MS in apps/api/src/modules/payment/payment.service.ts.
export const PAYMENT_IFRAME_TTL_MS = 35 * 60 * 1000;

export function parsePaymentPresentation(
  value: unknown,
  paymentPageUrl?: string,
): PaymentPresentation {
  if (value && typeof value === "object") {
    const candidate = value as Record<string, unknown>;
    if (
      (candidate.kind === "redirect" || candidate.kind === "iframe") &&
      typeof candidate.url === "string" &&
      candidate.url.trim()
    ) {
      return { kind: candidate.kind, url: candidate.url };
    }
    if (candidate.kind === "html" && typeof candidate.html === "string") {
      return { kind: "html", html: candidate.html };
    }
  }
  if (paymentPageUrl?.trim()) {
    return { kind: "redirect", url: paymentPageUrl };
  }
  throw new Error("Ödeme sunumu alınamadı.");
}

export function isAllowedPaymentIframeUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.origin === "https://www.paytr.com" &&
      parsed.pathname.startsWith("/odeme/guvenli/")
    );
  } catch {
    return false;
  }
}
