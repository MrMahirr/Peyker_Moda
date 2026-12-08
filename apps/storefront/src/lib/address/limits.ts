export const ADDRESS_FIELD_LIMITS = {
  title: 50,
  fullName: 60,
  address: 300,
  city: 60,
  district: 60,
  phone: 20,
  postalCode: 20,
} as const;

export const ORDER_NOTE_MAX_LENGTH = 1000;

export const ORDER_SHIPPING_LIMITS = {
  fullName: 100,
  address: 500,
  city: 100,
  district: 100,
  phone: 20,
  postalCode: 20,
  email: 254,
} as const;

export interface OrderShippingValidationInput {
  fullName: string;
  phone: string;
  email?: string;
  address: string;
  city: string;
  district?: string;
  postalCode?: string;
  notes?: string;
}

export type OrderShippingValidationErrors = Partial<
  Record<keyof OrderShippingValidationInput, string>
>;

export function validateOrderShippingLimits(
  input: OrderShippingValidationInput,
): OrderShippingValidationErrors {
  const errors: OrderShippingValidationErrors = {};

  const fullName = input.fullName.trim();
  const phone = input.phone.trim();
  const email = input.email?.trim() ?? "";
  const address = input.address.trim();
  const city = input.city.trim();
  const district = input.district?.trim() ?? "";
  const postalCode = input.postalCode?.trim() ?? "";
  const notes = input.notes ?? "";

  if (fullName.length > ORDER_SHIPPING_LIMITS.fullName) {
    errors.fullName = `Ad soyad en fazla ${ORDER_SHIPPING_LIMITS.fullName} karakter olabilir.`;
  }

  if (phone.length > ORDER_SHIPPING_LIMITS.phone) {
    errors.phone = `Telefon numarası en fazla ${ORDER_SHIPPING_LIMITS.phone} karakter olabilir.`;
  }

  if (email.length > ORDER_SHIPPING_LIMITS.email) {
    errors.email = `E-posta en fazla ${ORDER_SHIPPING_LIMITS.email} karakter olabilir.`;
  }

  if (address.length > ORDER_SHIPPING_LIMITS.address) {
    errors.address = `Açık adres en fazla ${ORDER_SHIPPING_LIMITS.address} karakter olabilir.`;
  }

  if (city.length > ORDER_SHIPPING_LIMITS.city) {
    errors.city = `Şehir en fazla ${ORDER_SHIPPING_LIMITS.city} karakter olabilir.`;
  }

  if (district.length > ORDER_SHIPPING_LIMITS.district) {
    errors.district = `İlçe en fazla ${ORDER_SHIPPING_LIMITS.district} karakter olabilir.`;
  }

  if (postalCode.length > ORDER_SHIPPING_LIMITS.postalCode) {
    errors.postalCode = `Posta kodu en fazla ${ORDER_SHIPPING_LIMITS.postalCode} karakter olabilir.`;
  }

  if (notes.length > ORDER_NOTE_MAX_LENGTH) {
    errors.notes = `Sipariş notu en fazla ${ORDER_NOTE_MAX_LENGTH} karakter olabilir.`;
  }

  return errors;
}

export interface SaveAddressValidationInput {
  title: string;
  fullName: string;
  phone: string;
  address: string;
  city: string;
  district: string;
  postalCode?: string;
}

export type SaveAddressValidationErrors = Partial<
  Record<keyof SaveAddressValidationInput, string>
>;

export function validateSaveAddressLimits(
  input: SaveAddressValidationInput,
): SaveAddressValidationErrors {
  const errors: SaveAddressValidationErrors = {};

  const title = input.title.trim();
  const fullName = input.fullName.trim();
  const phone = input.phone.trim();
  const address = input.address.trim();
  const city = input.city.trim();
  const district = input.district.trim();
  const postalCode = input.postalCode?.trim() ?? "";

  if (!title) {
    errors.title = "Adres başlığı zorunludur.";
  } else if (title.length > ADDRESS_FIELD_LIMITS.title) {
    errors.title = `Adres başlığı en fazla ${ADDRESS_FIELD_LIMITS.title} karakter olabilir.`;
  }

  if (!fullName) {
    errors.fullName = "Ad soyad zorunludur.";
  } else if (fullName.length > ADDRESS_FIELD_LIMITS.fullName) {
    errors.fullName = `Ad soyad en fazla ${ADDRESS_FIELD_LIMITS.fullName} karakter olabilir.`;
  }

  if (!phone) {
    errors.phone = "Telefon numarası zorunludur.";
  } else if (phone.length > ADDRESS_FIELD_LIMITS.phone) {
    errors.phone = `Telefon numarası en fazla ${ADDRESS_FIELD_LIMITS.phone} karakter olabilir.`;
  }

  if (!address) {
    errors.address = "Açık adres zorunludur.";
  } else if (address.length > ADDRESS_FIELD_LIMITS.address) {
    errors.address = `Açık adres en fazla ${ADDRESS_FIELD_LIMITS.address} karakter olabilir.`;
  }

  if (!city) {
    errors.city = "Şehir zorunludur.";
  } else if (city.length > ADDRESS_FIELD_LIMITS.city) {
    errors.city = `Şehir en fazla ${ADDRESS_FIELD_LIMITS.city} karakter olabilir.`;
  }

  if (!district) {
    errors.district = "İlçe zorunludur.";
  } else if (district.length > ADDRESS_FIELD_LIMITS.district) {
    errors.district = `İlçe en fazla ${ADDRESS_FIELD_LIMITS.district} karakter olabilir.`;
  }

  if (postalCode.length > ADDRESS_FIELD_LIMITS.postalCode) {
    errors.postalCode = `Posta kodu en fazla ${ADDRESS_FIELD_LIMITS.postalCode} karakter olabilir.`;
  }

  return errors;
}
