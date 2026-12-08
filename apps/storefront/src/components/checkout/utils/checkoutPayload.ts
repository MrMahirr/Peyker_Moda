import { validateOrderShippingLimits } from "@/lib/address/limits";
import type { CheckoutData } from "@/lib/api/types";
import {
  MAX_CART_LINE_QUANTITY,
  MAX_CART_LINES,
} from "@/lib/cart/availability";
import type { CartItem, CouponData } from "@/lib/CartContext";
import type {
  LegalCheckoutPreviewPayload,
  LegalCheckoutPreviewShippingAddress,
} from "@/lib/legal";
import { isValidEmail } from "@/lib/validation";

export {
  CART_ITEMS_UNAVAILABLE_CODE,
  extractUnavailableItemsFromApiError,
} from "@/lib/cart/unavailableItems";

export const IDEMPOTENCY_KEY_REUSED_CODE = "IDEMPOTENCY_KEY_REUSED";
export const IDEMPOTENCY_KEY_REUSED_MESSAGE =
  "Sipariş bilgileri değişti, lütfen tekrar deneyin.";
export const TURNSTILE_FAILED_CODE = "TURNSTILE_FAILED";
export const TURNSTILE_FAILED_MESSAGE =
  "Güvenlik doğrulaması başarısız oldu. Lütfen tekrar deneyin.";
export const CHECKOUT_RATE_LIMIT_MESSAGE =
  "Çok fazla deneme, lütfen biraz sonra tekrar deneyin.";

export function validateCheckoutCartLimits(items: CartItem[]): string | null {
  if (items.length === 0) {
    return "Sepetinizde ürün bulunmuyor.";
  }

  if (items.length > MAX_CART_LINES) {
    return `Tek siparişte en fazla ${MAX_CART_LINES} farklı ürün bulunabilir. Lütfen sepetinizi güncelleyin.`;
  }

  const invalidQuantityItem = items.find(
    (item) =>
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > MAX_CART_LINE_QUANTITY,
  );

  if (invalidQuantityItem) {
    const label = invalidQuantityItem.name?.trim()
      ? `"${invalidQuantityItem.name.trim()}" ürünü için`
      : "Bir ürün için";
    return `${label} tek siparişte en fazla ${MAX_CART_LINE_QUANTITY} adet seçilebilir. Lütfen sepetinizi güncelleyin.`;
  }

  return null;
}

export function buildCheckoutCartSignature(
  items: CartItem[],
  coupon: CouponData | null,
): string {
  const quantitiesByVariant = new Map<string, number>();

  for (const item of items) {
    const variantId = item.variantId?.trim();
    if (!variantId) continue;
    const prev = quantitiesByVariant.get(variantId) ?? 0;
    quantitiesByVariant.set(variantId, prev + item.quantity);
  }

  const normalizedItems = Array.from(quantitiesByVariant.entries()).sort(
    ([left], [right]) => left.localeCompare(right),
  );
  const normalizedCoupon =
    coupon?.valid && coupon.code.trim()
      ? coupon.code.trim().toUpperCase()
      : "";

  return JSON.stringify({
    items: normalizedItems,
    coupon: normalizedCoupon,
  });
}

export interface CheckoutFormFields {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  street: string;
  city: string;
  district: string;
  postalCode: string;
  paymentMethod: "CASH" | "CREDIT_CARD" | "BANK_TRANSFER";
  notes: string;
}

interface BuildCheckoutCoreInput {
  items: CartItem[];
  form: CheckoutFormFields;
  coupon: CouponData | null;
}

interface CheckoutCorePayload {
  items: Array<{ variantId: string; quantity: number }>;
  shippingAddress: {
    fullName: string;
    phone: string;
    email?: string;
    address: string;
    city: string;
    district?: string;
    postalCode?: string;
  };
  paymentMethod: "CASH" | "CREDIT_CARD" | "BANK_TRANSFER";
  couponCode?: string;
}

export function validateCheckoutShippingLimits(
  form: CheckoutFormFields,
): Partial<Record<keyof CheckoutFormFields, string>> {
  const fullName = `${form.firstName.trim()} ${form.lastName.trim()}`.trim();
  const limitErrors = validateOrderShippingLimits({
    fullName,
    phone: form.phone,
    email: form.email,
    address: form.street,
    city: form.city,
    district: form.district,
    postalCode: form.postalCode,
    notes: form.notes,
  });

  const fieldErrors: Partial<Record<keyof CheckoutFormFields, string>> = {};
  if (limitErrors.fullName) fieldErrors.lastName = limitErrors.fullName;
  if (limitErrors.phone) fieldErrors.phone = limitErrors.phone;
  if (limitErrors.email) fieldErrors.email = limitErrors.email;
  if (limitErrors.address) fieldErrors.street = limitErrors.address;
  if (limitErrors.city) fieldErrors.city = limitErrors.city;
  if (limitErrors.district) fieldErrors.district = limitErrors.district;
  if (limitErrors.postalCode) fieldErrors.postalCode = limitErrors.postalCode;
  if (limitErrors.notes) fieldErrors.notes = limitErrors.notes;

  return fieldErrors;
}

/**
 * Shared checkout payload builder used by both `POST /store/checkout` and
 * `POST /store/legal/checkout-preview` so the customer previews the exact
 * variables sent at order creation time.
 */
export function buildCheckoutCorePayload({
  items,
  form,
  coupon,
}: BuildCheckoutCoreInput): CheckoutCorePayload {
  const fullName = `${form.firstName.trim()} ${form.lastName.trim()}`.trim();
  const trimmedEmail = form.email.trim();
  const trimmedDistrict = form.district.trim();
  const trimmedPostalCode = form.postalCode.trim();

  return {
    items: items
      .filter((item) => Boolean(item.variantId))
      .map((item) => ({
        variantId: item.variantId,
        quantity: item.quantity,
      })),
    shippingAddress: {
      fullName,
      phone: form.phone.trim(),
      email: trimmedEmail || undefined,
      address: form.street.trim(),
      city: form.city.trim(),
      district: trimmedDistrict || undefined,
      postalCode: trimmedPostalCode || undefined,
    },
    paymentMethod: form.paymentMethod,
    couponCode: coupon?.valid ? coupon.code : undefined,
  };
}

/**
 * Produces strictly the fields whitelisted by API `LegalPreviewDto`
 * (`forbidNonWhitelisted: true`): items, shippingAddress, paymentMethod, couponCode.
 * Does not silently truncate values exceeding `ORDER_SHIPPING_LIMITS`.
 */
export function buildCheckoutLegalPreviewPayload(
  input: BuildCheckoutCoreInput,
): LegalCheckoutPreviewPayload {
  const core = buildCheckoutCorePayload(input);
  const shippingAddress: LegalCheckoutPreviewShippingAddress = {};

  const fullName = core.shippingAddress.fullName.trim();
  if (fullName) shippingAddress.fullName = fullName;

  const phone = core.shippingAddress.phone.trim();
  if (phone) shippingAddress.phone = phone;

  const email = (core.shippingAddress.email ?? "").trim();
  if (email && isValidEmail(email)) {
    shippingAddress.email = email;
  }

  const address = core.shippingAddress.address.trim();
  if (address) shippingAddress.address = address;

  const city = core.shippingAddress.city.trim();
  if (city) shippingAddress.city = city;

  const district = (core.shippingAddress.district ?? "").trim();
  if (district) shippingAddress.district = district;

  const postalCode = (core.shippingAddress.postalCode ?? "").trim();
  if (postalCode) shippingAddress.postalCode = postalCode;

  const payload: LegalCheckoutPreviewPayload = {
    items: core.items,
    paymentMethod: core.paymentMethod,
  };

  if (Object.keys(shippingAddress).length > 0) {
    payload.shippingAddress = shippingAddress;
  }

  const couponCode = core.couponCode?.trim();
  if (couponCode) {
    payload.couponCode = couponCode;
  }

  return payload;
}

export function buildCheckoutOrderPayload(
  input: BuildCheckoutCoreInput & {
    expectedTotal?: number;
    legalVersion: string;
    turnstileToken?: string | null;
  },
): CheckoutData {
  const core = buildCheckoutCorePayload(input);
  const trimmedTurnstileToken = input.turnstileToken?.trim();

  return {
    items: core.items,
    shippingAddress: {
      fullName: core.shippingAddress.fullName,
      phone: core.shippingAddress.phone,
      email: core.shippingAddress.email,
      address: core.shippingAddress.address,
      city: core.shippingAddress.city,
      district: core.shippingAddress.district ?? "",
      postalCode: core.shippingAddress.postalCode ?? "",
    },
    paymentMethod: core.paymentMethod,
    notes: input.form.notes,
    couponCode: core.couponCode,
    expectedTotal: input.expectedTotal,
    legalConsent: {
      version: input.legalVersion,
      preInformationAccepted: true,
      distanceSalesAccepted: true,
    },
    ...(trimmedTurnstileToken ? { turnstileToken: trimmedTurnstileToken } : {}),
  };
}
