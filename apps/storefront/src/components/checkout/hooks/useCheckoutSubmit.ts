"use client";

import {
  useCallback,
  useRef,
  useState,
  type Dispatch,
  type FormEvent,
  type SetStateAction,
} from "react";
import { toast } from "sonner";
import { isApiError, storeApi, type CartUnavailableItem } from "@/lib/api";
import { redirectToLogin } from "@/lib/auth/navigation";
import type { CartItem, CouponData } from "@/lib/CartContext";
import { writePendingPaymentOrderId } from "@/lib/cart/storage";
import { startPaymentPresentation } from "@/lib/payment/startPaymentPresentation";
import {
  clearPaymentSessionToken,
  setGuestAccountExistsNotice,
  setPaymentSessionToken,
} from "@/lib/payment/paymentSession";
import type { PendingCardOrderState } from "../types";
import {
  buildCheckoutOrderPayload,
  type CheckoutFormFields,
} from "../utils/checkoutPayload";
import { mapCheckoutError } from "../utils/mapCheckoutError";
import { validateCheckoutForm } from "../utils/validateCheckoutForm";

export interface UseCheckoutSubmitOptions {
  isGuest: boolean;
  items: CartItem[];
  coupon: CouponData | null;
  form: CheckoutFormFields;
  displayTotal: number | null;
  currentCartSignature: string;
  isSavingNewAddress: boolean;
  newAddressTitle: string;
  cardPaymentEnabled: boolean;
  isStoreOrdersBlocked: boolean;
  hasInvalidCoupon: boolean;
  legalAccepted: boolean;
  effectiveLegalVersion: string;
  turnstileRequired: boolean;
  turnstileToken: string | null;
  resetTurnstile: () => void;
  getOrCreateIdempotencyKey: (payloadKey: string) => string;
  resetIdempotencyKey: () => void;
  clearCart: () => void;
  refreshCartCalculation: () => void;
  refreshCompanyInfo: () => Promise<unknown>;
  setPendingCardOrder: (order: PendingCardOrderState | null) => void;
  setError: (message: string | null) => void;
  setValidationErrors: Dispatch<SetStateAction<Record<string, string>>>;
  onUnavailableCart: (message: string, items: CartUnavailableItem[]) => void;
  onStoreOrdersBlocked: (message: string) => void;
  onLegalVersionChanged: () => void;
  onGuestAccountExists: (exists: boolean) => void;
  onOrderSuccess: (orderNumber: string, reservationExpiresAt: string | null) => void;
}

export function useCheckoutSubmit({
  isGuest,
  items,
  coupon,
  form,
  displayTotal,
  currentCartSignature,
  isSavingNewAddress,
  newAddressTitle,
  cardPaymentEnabled,
  isStoreOrdersBlocked,
  hasInvalidCoupon,
  legalAccepted,
  effectiveLegalVersion,
  turnstileRequired,
  turnstileToken,
  resetTurnstile,
  getOrCreateIdempotencyKey,
  resetIdempotencyKey,
  clearCart,
  refreshCartCalculation,
  refreshCompanyInfo,
  setPendingCardOrder,
  setError,
  setValidationErrors,
  onUnavailableCart,
  onStoreOrdersBlocked,
  onLegalVersionChanged,
  onGuestAccountExists,
  onOrderSuccess,
}: UseCheckoutSubmitOptions) {
  const [loading, setLoading] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const redirectingRef = useRef(false);

  const handleSubmit = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      if (
        loading ||
        redirectingRef.current ||
        isStoreOrdersBlocked ||
        hasInvalidCoupon
      ) {
        return;
      }

      setError(null);
      setValidationErrors({});

      const validation = validateCheckoutForm(form, {
        items,
        isGuest,
        isSavingNewAddress,
        newAddressTitle,
        legalAccepted,
        turnstileRequired,
        turnstileToken,
      });

      if (validation.cartLimitError) {
        setError(validation.cartLimitError);
        toast.error(validation.cartLimitError);
        return;
      }

      if (Object.keys(validation.fieldErrors).length > 0) {
        setValidationErrors(validation.fieldErrors);
        if (validation.toastMessage) {
          toast.error(validation.toastMessage);
        }
        return;
      }

      if (!effectiveLegalVersion) {
        const versionMessage =
          "Sözleşme sürümü doğrulanamadı. Lütfen sayfayı yenileyin veya sözleşme metinlerini açın.";
        setError(versionMessage);
        toast.error(versionMessage);
        return;
      }

      setLoading(true);
      let attemptedCheckoutSubmit = false;

      try {
        if (isSavingNewAddress) {
          await storeApi.addAddress({
            title: newAddressTitle || "Yeni Adres",
            fullName: `${form.firstName.trim()} ${form.lastName.trim()}`.trim(),
            phone: form.phone,
            address: form.street,
            city: form.city,
            district: form.district,
            postalCode: form.postalCode,
            type: "home",
          });
        }

        if (form.paymentMethod === "CREDIT_CARD" && !cardPaymentEnabled) {
          setError(
            "Online kredi kartı ödemesi şu anda aktif değildir. Lütfen başka bir ödeme yöntemi seçiniz.",
          );
          toast.error("Online kredi kartı ödemesi şu anda aktif değildir.");
          return;
        }

        const idempotencyPayload = buildCheckoutOrderPayload({
          items,
          form,
          coupon,
          expectedTotal: displayTotal !== null ? displayTotal : undefined,
          legalVersion: effectiveLegalVersion,
        });
        const idempotencyKey = getOrCreateIdempotencyKey(
          JSON.stringify(idempotencyPayload),
        );

        const checkoutPayload = buildCheckoutOrderPayload({
          items,
          form,
          coupon,
          expectedTotal: displayTotal !== null ? displayTotal : undefined,
          legalVersion: effectiveLegalVersion,
          turnstileToken: isGuest ? turnstileToken : undefined,
        });

        attemptedCheckoutSubmit = true;
        const orderResult = await storeApi.createOrder(checkoutPayload, {
          idempotencyKey,
          isGuest,
        });

        if (isGuest) {
          if (orderResult.paymentSessionToken) {
            setPaymentSessionToken(
              orderResult.id,
              orderResult.paymentSessionToken,
            );
          }
          if (orderResult.accountExists) {
            onGuestAccountExists(true);
            if (form.paymentMethod === "CREDIT_CARD") {
              setGuestAccountExistsNotice(orderResult.id);
            }
          } else {
            onGuestAccountExists(false);
          }
        }

        if (form.paymentMethod === "CREDIT_CARD") {
          writePendingPaymentOrderId(
            orderResult.id,
            currentCartSignature,
            "checkout",
          );
          try {
            const paymentInit = await storeApi.initializePayment({
              orderId: orderResult.id,
              isGuest,
              paymentSessionToken: orderResult.paymentSessionToken,
            });
            resetIdempotencyKey();
            redirectingRef.current = true;
            setRedirecting(true);
            startPaymentPresentation(orderResult.id, paymentInit.presentation);
            return;
          } catch (paymentError: unknown) {
            redirectingRef.current = false;
            setRedirecting(false);
            writePendingPaymentOrderId(
              orderResult.id,
              currentCartSignature,
              "checkout",
            );

            if (isApiError(paymentError) && paymentError.status === 401) {
              if (isGuest) {
                clearPaymentSessionToken(orderResult.id);
                setPendingCardOrder({
                  id: orderResult.id,
                  orderNumber: orderResult.orderNumber,
                  reservationExpiresAt:
                    orderResult.reservationExpiresAt ?? null,
                  canRetryPayment: false,
                  recoveredFromSession: false,
                  cartSignature: currentCartSignature,
                  checkError: null,
                  sessionExpired: true,
                  accountExists: Boolean(orderResult.accountExists),
                });
                toast.error(
                  "Ödeme oturumu doğrulanamadı. Sipariş Takibi üzerinden devam edebilirsiniz.",
                );
                return;
              }

              redirectingRef.current = true;
              setRedirecting(true);
              toast.info(
                "Siparişiniz oluşturuldu. Ödemeyi tamamlamak için tekrar giriş yapın.",
              );
              redirectToLogin("/odeme");
              return;
            }

            const paymentErrorMessage = isApiError(paymentError)
              ? paymentError.message
              : paymentError instanceof Error && paymentError.message
                ? paymentError.message
                : "Kart ödemesi başlatılamadı.";
            setPendingCardOrder({
              id: orderResult.id,
              orderNumber: orderResult.orderNumber,
              reservationExpiresAt: orderResult.reservationExpiresAt ?? null,
              canRetryPayment: true,
              recoveredFromSession: false,
              cartSignature: currentCartSignature,
              checkError: null,
              accountExists: Boolean(orderResult.accountExists),
            });
            setError(
              `Siparişiniz oluşturuldu ancak kart ödemesi başlatılamadı: ${paymentErrorMessage}`,
            );
            toast.error(paymentErrorMessage);
            return;
          }
        }

        resetIdempotencyKey();
        clearCart();
        toast.success("Siparişiniz başarıyla oluşturuldu!");
        onOrderSuccess(
          orderResult.orderNumber,
          orderResult.reservationExpiresAt ?? null,
        );
      } catch (caughtError: unknown) {
        const mapped = mapCheckoutError(caughtError, { isGuest });

        if (mapped.resetIdempotency) {
          resetIdempotencyKey();
        }

        switch (mapped.kind) {
          case "redirect_login":
            redirectingRef.current = true;
            setRedirecting(true);
            toast.info(mapped.message);
            redirectToLogin("/odeme");
            return;

          case "turnstile_failed":
            setError(mapped.message);
            setValidationErrors((prev) => ({
              ...prev,
              turnstile: mapped.message,
            }));
            toast.error(mapped.message);
            return;

          case "cart_unavailable":
            onUnavailableCart(mapped.message, mapped.unavailableItems);
            setError(null);
            toast.error(mapped.message);
            refreshCartCalculation();
            return;

          case "price_changed":
            setError(mapped.message);
            toast.error(mapped.message);
            refreshCartCalculation();
            return;

          case "legal_version_changed":
            onLegalVersionChanged();
            setError(mapped.message);
            toast.warning(mapped.message);
            await refreshCompanyInfo();
            return;

          case "store_blocked":
            onStoreOrdersBlocked(mapped.message);
            toast.error(mapped.message);
            return;

          case "warning":
            setError(mapped.message);
            toast.warning(mapped.message);
            return;

          case "error":
            setError(mapped.message);
            toast.error(mapped.message);
            return;
        }
      } finally {
        if (isGuest && attemptedCheckoutSubmit && !redirectingRef.current) {
          // Turnstile tokenları tek kullanımlıktır; her gönderim denemesinden sonra sıfırla.
          resetTurnstile();
        }
        if (!redirectingRef.current) {
          setLoading(false);
        }
      }
    },
    [
      cardPaymentEnabled,
      clearCart,
      coupon,
      currentCartSignature,
      displayTotal,
      effectiveLegalVersion,
      form,
      getOrCreateIdempotencyKey,
      hasInvalidCoupon,
      isGuest,
      isSavingNewAddress,
      isStoreOrdersBlocked,
      items,
      legalAccepted,
      loading,
      newAddressTitle,
      onGuestAccountExists,
      onLegalVersionChanged,
      onOrderSuccess,
      onStoreOrdersBlocked,
      onUnavailableCart,
      refreshCartCalculation,
      refreshCompanyInfo,
      resetIdempotencyKey,
      resetTurnstile,
      setError,
      setPendingCardOrder,
      setValidationErrors,
      turnstileRequired,
      turnstileToken,
    ],
  );

  return {
    loading,
    redirecting,
    handleSubmit,
  };
}
