import { isApiError, type CartUnavailableItem } from "@/lib/api";
import {
  STORE_LEGAL_INFO_INCOMPLETE_CODE,
  STORE_LEGAL_INFO_INCOMPLETE_MESSAGE,
} from "@/lib/api/companyService";
import {
  CART_ITEMS_UNAVAILABLE_CODE,
  CHECKOUT_RATE_LIMIT_MESSAGE,
  extractUnavailableItemsFromApiError,
  IDEMPOTENCY_KEY_REUSED_CODE,
  IDEMPOTENCY_KEY_REUSED_MESSAGE,
  TURNSTILE_FAILED_CODE,
  TURNSTILE_FAILED_MESSAGE,
} from "./checkoutPayload";

export type MappedCheckoutError =
  | {
      kind: "redirect_login";
      message: string;
      resetIdempotency: false;
    }
  | {
      kind: "turnstile_failed";
      message: string;
      resetIdempotency: false;
    }
  | {
      kind: "cart_unavailable";
      message: string;
      unavailableItems: CartUnavailableItem[];
      resetIdempotency: true;
    }
  | {
      kind: "price_changed";
      message: string;
      resetIdempotency: true;
    }
  | {
      kind: "legal_version_changed";
      message: string;
      resetIdempotency: true;
    }
  | {
      kind: "store_blocked";
      message: string;
      resetIdempotency: true;
    }
  | {
      kind: "warning";
      message: string;
      resetIdempotency: false;
    }
  | {
      kind: "error";
      message: string;
      resetIdempotency: boolean;
    };

export function mapCheckoutError(
  caughtError: unknown,
  options: { isGuest: boolean },
): MappedCheckoutError {
  if (isApiError(caughtError)) {
    if (caughtError.status === 401 && !options.isGuest) {
      return {
        kind: "redirect_login",
        message:
          "Oturumunuz sona erdi. Ödemeye devam etmek için tekrar giriş yapın.",
        resetIdempotency: false,
      };
    }

    if (caughtError.status === 429) {
      return {
        kind: "error",
        message: CHECKOUT_RATE_LIMIT_MESSAGE,
        resetIdempotency: false,
      };
    }

    if (
      caughtError.status === 403 &&
      caughtError.code === TURNSTILE_FAILED_CODE
    ) {
      return {
        kind: "turnstile_failed",
        message: caughtError.message || TURNSTILE_FAILED_MESSAGE,
        resetIdempotency: false,
      };
    }

    if (
      caughtError.status === 400 &&
      caughtError.code === CART_ITEMS_UNAVAILABLE_CODE
    ) {
      return {
        kind: "cart_unavailable",
        message:
          caughtError.message ||
          "Sepetinizdeki bazı ürünler artık satın alınamıyor.",
        unavailableItems: extractUnavailableItemsFromApiError(caughtError),
        resetIdempotency: true,
      };
    }

    if (caughtError.status === 409 && caughtError.code === "PRICE_CHANGED") {
      return {
        kind: "price_changed",
        message:
          caughtError.message ||
          "Sepet tutarı değişti. Lütfen güncel tutarı kontrol edin.",
        resetIdempotency: true,
      };
    }

    if (
      caughtError.status === 409 &&
      caughtError.code === "LEGAL_VERSION_CHANGED"
    ) {
      return {
        kind: "legal_version_changed",
        message:
          caughtError.message ||
          "Sözleşme metinleri güncellendi, lütfen yeniden onaylayın.",
        resetIdempotency: true,
      };
    }

    if (caughtError.code === STORE_LEGAL_INFO_INCOMPLETE_CODE) {
      return {
        kind: "store_blocked",
        message: caughtError.message || STORE_LEGAL_INFO_INCOMPLETE_MESSAGE,
        resetIdempotency: true,
      };
    }

    if (
      caughtError.status === 422 &&
      caughtError.code === IDEMPOTENCY_KEY_REUSED_CODE
    ) {
      return {
        kind: "error",
        message: IDEMPOTENCY_KEY_REUSED_MESSAGE,
        resetIdempotency: true,
      };
    }

    if (
      caughtError.status === 409 &&
      caughtError.code === "CHECKOUT_IN_PROGRESS"
    ) {
      return {
        kind: "warning",
        message: "Siparişiniz işleniyor, lütfen bekleyin.",
        resetIdempotency: false,
      };
    }

    const shouldResetIdempotency =
      caughtError.status >= 400 &&
      caughtError.status < 500 &&
      caughtError.status !== 408 &&
      caughtError.status !== 429;

    return {
      kind: "error",
      message: caughtError.message,
      resetIdempotency: shouldResetIdempotency,
    };
  }

  const fallbackMessage =
    caughtError instanceof Error && caughtError.message
      ? caughtError.message
      : "Sipariş oluşturulurken bir hata oluştu. Lütfen tekrar deneyiniz.";

  return {
    kind: "error",
    message: fallbackMessage,
    resetIdempotency: false,
  };
}
