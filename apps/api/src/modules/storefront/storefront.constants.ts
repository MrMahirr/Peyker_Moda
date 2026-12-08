export const MAX_CART_LINE_QUANTITY = 20;
export const MAX_CART_LINES = 50;

export const PRODUCT_PRICE_RANGE_CACHE_TTL_MS = 60_000;
export const PRODUCT_PRICE_RANGE_CACHE_MAX_ENTRIES = 200;

/**
 * Sipariş anı (checkout ve yasal sözleşme önizlemesi) teslimat adresi uzunluk sınırları.
 * Önceden kaydedilmiş uzun adreslerin ödeme anında 400 hatası almaması için önceki geniş sınırlar korunur.
 */
export const CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS = {
  fullName: 100,
  phone: 20,
  email: 254,
  address: 500,
  city: 100,
  district: 100,
  postalCode: 20,
} as const;

/**
 * Müşteri adres defteri (Create/UpdateCustomerAddressDto) kaydetme uzunluk sınırları.
 */
export const CUSTOMER_ADDRESS_MAX_LENGTHS = {
  title: 50,
  fullName: 60,
  phone: 20,
  address: 300,
  city: 60,
  district: 60,
  postalCode: 20,
} as const;

/**
 * `generateOrderNumber()` ile uyumlu sipariş numarası biçimi:
 * PM-YYYYMMDD-XXXXX (örn. PM-20260824-14907)
 */
export const ORDER_NUMBER_REGEX = /^PM-\d{8}-\d{5}$/;

export const CART_ITEMS_UNAVAILABLE_CODE = 'CART_ITEMS_UNAVAILABLE';
export const CART_ITEMS_UNAVAILABLE_MESSAGE =
  'Sepetinizdeki bazı ürünler artık satın alınamıyor.';

export const ORDER_TRACK_OTP_TTL_SECONDS = 10 * 60;
export const ORDER_TRACK_OTP_COOLDOWN_SECONDS = 60;
export const ORDER_TRACK_OTP_MAX_ATTEMPTS = 5;
export const ORDER_TRACK_OTP_DAILY_QUOTA = 5;
export const ORDER_TRACK_OTP_DAILY_QUOTA_TTL_SECONDS = 24 * 60 * 60;
export const ORDER_TRACK_OTP_MIN_RESPONSE_MS = 200;

export const ORDER_TRACK_VERIFY_FAILED_MESSAGE =
  'Doğrulama kodu geçersiz veya süresi dolmuş.';

export const ORDER_TRACK_SERVICE_UNAVAILABLE_MESSAGE =
  'Sipariş takibi şu anda kullanılamıyor. Lütfen daha sonra tekrar deneyin.';

export const PROFILE_PHONE_UPDATE_ERROR_MESSAGE =
  'Telefon numarası güncellenemedi. Lütfen farklı bir numara deneyin veya bizimle iletişime geçin.';

/** Telefon çakışmasında numaranın kayıtlı olduğunu ele vermeyen genel kayıt hatası. */
export const REGISTER_FAILED_MESSAGE =
  'Kayıt tamamlanamadı. Bilgilerinizi kontrol edin veya bizimle iletişime geçin.';

export const ORDER_NOT_FOUND_MESSAGE = 'Sipariş bulunamadı';

export const ORDER_CANCEL_PAYMENT_PROCESSING_MESSAGE =
  'Siparişin ödemesi işleniyor veya tamamlandı; iptal edilemez.';

export const ORDER_CANCEL_NOT_ALLOWED_MESSAGE =
  'Bu sipariş bu şekilde iptal edilemez.';

export const IDEMPOTENCY_KEY_REUSED_CODE = 'IDEMPOTENCY_KEY_REUSED';
export const IDEMPOTENCY_KEY_REUSED_MESSAGE =
  'Sipariş bilgileri değişti, lütfen tekrar deneyin.';

export const GOOGLE_EMAIL_LINKED_TO_OTHER_ACCOUNT_MESSAGE =
  'Bu e-posta adresi başka bir Google hesabına bağlı.';

export const GOOGLE_ACCOUNT_ALREADY_LINKED_MESSAGE =
  'Bu Google hesabı zaten başka bir müşteri kaydına bağlı.';

export type CartUnavailableReason =
  | 'NOT_FOUND'
  | 'INACTIVE'
  | 'OUT_OF_STOCK'
  | 'INSUFFICIENT_STOCK';

export interface CartUnavailableItem {
  variantId: string;
  reason: CartUnavailableReason;
  requestedQuantity: number;
  availableStock: number;
  productName: string | null;
  message: string;
}
