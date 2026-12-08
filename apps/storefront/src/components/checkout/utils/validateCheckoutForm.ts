import { validateSaveAddressLimits } from "@/lib/address/limits";
import type { CartItem } from "@/lib/CartContext";
import { isValidTurkishMobile } from "@/lib/utils/phone";
import { isValidEmail } from "@/lib/validation";
import {
  validateCheckoutCartLimits,
  validateCheckoutShippingLimits,
  type CheckoutFormFields,
} from "./checkoutPayload";

export interface ValidateCheckoutFormContext {
  items: CartItem[];
  isGuest: boolean;
  isSavingNewAddress: boolean;
  newAddressTitle: string;
  legalAccepted: boolean;
  turnstileRequired: boolean;
  turnstileToken: string | null;
}

export interface CheckoutFormValidationResult {
  cartLimitError: string | null;
  fieldErrors: Record<string, string>;
  toastMessage: string | null;
}

export function validateCheckoutForm(
  form: CheckoutFormFields,
  ctx: ValidateCheckoutFormContext,
): CheckoutFormValidationResult {
  const cartLimitError = validateCheckoutCartLimits(ctx.items);
  if (cartLimitError) {
    return {
      cartLimitError,
      fieldErrors: {},
      toastMessage: cartLimitError,
    };
  }

  const errors: Record<string, string> = {};

  if (!form.firstName.trim()) errors.firstName = "Ad zorunludur";
  if (!form.lastName.trim()) errors.lastName = "Soyad zorunludur";
  if (!isValidEmail(form.email)) {
    errors.email = "Geçerli bir e-posta adresi giriniz";
  }

  if (!form.phone.trim()) {
    errors.phone = "Telefon numarası zorunludur";
  } else if (
    (ctx.isGuest || form.paymentMethod === "CREDIT_CARD") &&
    !isValidTurkishMobile(form.phone)
  ) {
    errors.phone =
      form.paymentMethod === "CREDIT_CARD"
        ? "Kartla ödeme için geçerli bir cep telefonu girin (05XX XXX XX XX)"
        : "Geçerli bir cep telefonu numarası giriniz (05XX XXX XX XX)";
  }

  if (!form.street.trim()) errors.street = "Adres detayları zorunludur";
  if (!form.district.trim()) errors.district = "İlçe zorunludur";
  if (!form.city.trim()) errors.city = "Şehir zorunludur";

  if (ctx.isSavingNewAddress) {
    const saveAddressErrors = validateSaveAddressLimits({
      title: ctx.newAddressTitle,
      fullName: `${form.firstName.trim()} ${form.lastName.trim()}`.trim(),
      phone: form.phone,
      address: form.street,
      city: form.city,
      district: form.district,
      postalCode: form.postalCode,
    });
    if (saveAddressErrors.title) {
      errors.newAddressTitle = saveAddressErrors.title;
    }
    if (saveAddressErrors.fullName && !errors.firstName && !errors.lastName) {
      errors.lastName = saveAddressErrors.fullName;
    }
    if (saveAddressErrors.phone && !errors.phone) {
      errors.phone = saveAddressErrors.phone;
    }
    if (saveAddressErrors.address && !errors.street) {
      errors.street = saveAddressErrors.address;
    }
    if (saveAddressErrors.city && !errors.city) {
      errors.city = saveAddressErrors.city;
    }
    if (saveAddressErrors.district && !errors.district) {
      errors.district = saveAddressErrors.district;
    }
    if (saveAddressErrors.postalCode) {
      errors.postalCode = saveAddressErrors.postalCode;
    }
  }

  const orderLimitErrors = validateCheckoutShippingLimits(form);
  if (orderLimitErrors.lastName && !errors.firstName && !errors.lastName) {
    errors.lastName = orderLimitErrors.lastName;
  }
  if (orderLimitErrors.phone && !errors.phone) {
    errors.phone = orderLimitErrors.phone;
  }
  if (orderLimitErrors.email && !errors.email) {
    errors.email = orderLimitErrors.email;
  }
  if (orderLimitErrors.street && !errors.street) {
    errors.street = orderLimitErrors.street;
  }
  if (orderLimitErrors.city && !errors.city) {
    errors.city = orderLimitErrors.city;
  }
  if (orderLimitErrors.district && !errors.district) {
    errors.district = orderLimitErrors.district;
  }
  if (orderLimitErrors.postalCode && !errors.postalCode) {
    errors.postalCode = orderLimitErrors.postalCode;
  }
  if (orderLimitErrors.notes) {
    errors.notes = orderLimitErrors.notes;
  }

  if (!ctx.legalAccepted) {
    errors.legalConsent =
      "Ön Bilgilendirme Formu ve Mesafeli Satış Sözleşmesi'ni onaylamalısınız";
  }

  if (ctx.turnstileRequired && !ctx.turnstileToken) {
    errors.turnstile = "Lütfen güvenlik doğrulamasını tamamlayın.";
  }

  const errorKeys = Object.keys(errors);
  let toastMessage: string | null = null;
  if (errorKeys.length > 0) {
    if (errorKeys.length === 1 && errors.legalConsent) {
      toastMessage =
        "Lütfen Ön Bilgilendirme Formu ve Mesafeli Satış Sözleşmesi'ni onaylayınız.";
    } else if (errorKeys.length === 1 && errors.turnstile) {
      toastMessage = errors.turnstile;
    } else {
      toastMessage =
        "Lütfen formdaki hatalı veya eksik alanları kontrol ediniz.";
    }
  }

  return {
    cartLimitError: null,
    fieldErrors: errors,
    toastMessage,
  };
}
