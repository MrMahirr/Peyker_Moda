import type { PaymentPresentation } from "./presentation";
import {
  isAllowedPaymentIframeUrl,
  PAYMENT_IFRAME_TTL_MS,
} from "./presentation";

const paymentFrameStorageKey = (orderId: string) =>
  `payment-presentation:${orderId}`;
const PAYMENT_FRAME_URL_CHANGE_EVENT = "payment-frame-url-change";

function notifyPaymentFrameUrlChange(): void {
  window.dispatchEvent(new Event(PAYMENT_FRAME_URL_CHANGE_EVENT));
}

export function startPaymentPresentation(
  orderId: string,
  presentation: PaymentPresentation,
): void {
  switch (presentation.kind) {
    case "redirect":
      window.location.assign(presentation.url);
      return;
    case "iframe":
      if (!isAllowedPaymentIframeUrl(presentation.url)) {
        throw new Error("Ödeme sağlayıcısının adresi güvenli değil.");
      }
      try {
        window.sessionStorage.setItem(
          paymentFrameStorageKey(orderId),
          JSON.stringify({ url: presentation.url, savedAt: Date.now() }),
        );
        notifyPaymentFrameUrlChange();
      } catch {
        window.location.assign(presentation.url);
        return;
      }
      window.location.assign(
        `/odeme/guvenli?orderId=${encodeURIComponent(orderId)}`,
      );
      return;
    case "html":
      throw new Error("Bu ödeme sunumu storefront tarafından desteklenmiyor.");
  }
}

export function readPaymentFrameUrl(orderId: string): string | null {
  return readPaymentFrame(orderId)?.url ?? null;
}

export function readPaymentFrameSavedAt(orderId: string): number | null {
  return readPaymentFrame(orderId)?.savedAt ?? null;
}

function readPaymentFrame(
  orderId: string,
): { url: string; savedAt: number } | null {
  const key = paymentFrameStorageKey(orderId);
  try {
    const stored = window.sessionStorage.getItem(key);
    if (!stored) return null;
    const candidate: unknown = JSON.parse(stored);
    if (!candidate || typeof candidate !== "object")
      throw new Error("Invalid payment frame record");
    const record = candidate as Record<string, unknown>;
    if (
      typeof record.url !== "string" ||
      !isAllowedPaymentIframeUrl(record.url) ||
      typeof record.savedAt !== "number" ||
      !Number.isFinite(record.savedAt) ||
      record.savedAt > Date.now() ||
      Date.now() - record.savedAt >= PAYMENT_IFRAME_TTL_MS
    ) {
      window.sessionStorage.removeItem(key);
      return null;
    }
    return { url: record.url, savedAt: record.savedAt };
  } catch {
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      // Storage may be unavailable in privacy-restricted sessions.
    }
    return null;
  }
}

export function clearPaymentFrameUrl(orderId: string): void {
  try {
    window.sessionStorage.removeItem(paymentFrameStorageKey(orderId));
    notifyPaymentFrameUrlChange();
  } catch {
    // Storage may be unavailable in privacy-restricted sessions.
  }
}

export function subscribePaymentFrameUrl(onChange: () => void): () => void {
  window.addEventListener(PAYMENT_FRAME_URL_CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(PAYMENT_FRAME_URL_CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}
