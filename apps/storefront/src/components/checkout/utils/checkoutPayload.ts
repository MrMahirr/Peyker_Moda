import type { CheckoutData } from "@/lib/api/types";
import type { CartItem, CouponData } from "@/lib/CartContext";
import type {
  LegalCheckoutPreviewPayload,
  LegalCheckoutPreviewShippingAddress,
} from "@/lib/legal";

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

const BASIC_EMAIL_REGEX = /^\S+@\S+\.\S+$/;

function trimWithLimit(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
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
  const fullName = `${form.firstName} ${form.lastName}`.trim();
  const trimmedEmail = form.email.trim();
  const trimmedDistrict = form.district.trim();
  const trimmedPostalCode = form.postalCode.trim();

  return {
    items: items.map((item) => ({
      variantId: item.variantId || item.id,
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
 */
export function buildCheckoutLegalPreviewPayload(
  input: BuildCheckoutCoreInput,
): LegalCheckoutPreviewPayload {
  const core = buildCheckoutCorePayload(input);
  const shippingAddress: LegalCheckoutPreviewShippingAddress = {};

  const fullName = trimWithLimit(core.shippingAddress.fullName, 100);
  if (fullName) shippingAddress.fullName = fullName;

  const phone = trimWithLimit(core.shippingAddress.phone, 20);
  if (phone) shippingAddress.phone = phone;

  const email = trimWithLimit(core.shippingAddress.email ?? "", 254);
  if (email && BASIC_EMAIL_REGEX.test(email)) {
    shippingAddress.email = email;
  }

  const address = trimWithLimit(core.shippingAddress.address, 500);
  if (address) shippingAddress.address = address;

  const city = trimWithLimit(core.shippingAddress.city, 100);
  if (city) shippingAddress.city = city;

  const district = trimWithLimit(core.shippingAddress.district ?? "", 100);
  if (district) shippingAddress.district = district;

  const postalCode = trimWithLimit(core.shippingAddress.postalCode ?? "", 20);
  if (postalCode) shippingAddress.postalCode = postalCode;

  const payload: LegalCheckoutPreviewPayload = {
    items: core.items,
    paymentMethod: core.paymentMethod,
  };

  if (Object.keys(shippingAddress).length > 0) {
    payload.shippingAddress = shippingAddress;
  }

  if (core.couponCode) {
    payload.couponCode = trimWithLimit(core.couponCode, 64);
  }

  return payload;
}

export function buildCheckoutOrderPayload(
  input: BuildCheckoutCoreInput & {
    expectedTotal?: number;
    legalVersion: string;
  },
): CheckoutData {
  const core = buildCheckoutCorePayload(input);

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
  };
}
