import { OrderStatus, ReturnStatus } from '@prisma/client';

export const CUSTOMER_REFRESH_COOKIE_NAME = 'pm_rt';
export const CUSTOMER_AUTH_CSRF_HEADER = 'x-pm-auth';
export const CUSTOMER_AUTH_CSRF_VALUE = '1';

export const CUSTOMER_JWT_TYPE = 'customer';

export const CUSTOMER_AUTH_TOKEN_TYPE = {
  PASSWORD_RESET: 'PASSWORD_RESET',
  EMAIL_VERIFY: 'EMAIL_VERIFY',
} as const;

export type CustomerAuthTokenTypeValue =
  (typeof CUSTOMER_AUTH_TOKEN_TYPE)[keyof typeof CUSTOMER_AUTH_TOKEN_TYPE];

export const PASSWORD_RESET_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 dakika
export const EMAIL_VERIFY_TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 saat
export const PASSWORD_RESET_EMAIL_WINDOW_MS = 15 * 60 * 1000; // 15 dakika
export const PASSWORD_RESET_EMAIL_MAX_PER_WINDOW = 3;
export const CUSTOMER_SESSION_USER_AGENT_MAX_LENGTH = 300;
export const REFRESH_REUSE_GRACE_MS = 30_000; // 30 saniye (çok sekme / ağ yarışı toleransı)
export const CUSTOMER_SESSION_MAX_AGE_DAYS = 90; // Oturumun mutlak azami ömrü (createdAt'ten)
export const CUSTOMER_SESSION_MAX_AGE_MS =
  CUSTOMER_SESSION_MAX_AGE_DAYS * 24 * 60 * 60 * 1000;
export const CUSTOMER_AUTH_CLEANUP_RETENTION_DAYS = 7; // İptal/süresi dolmuş kayıtların saklanma süresi

// Login zamanlama saldırılarını önlemek için sabit sahte bcrypt (cost=12) hash'i
export const CUSTOMER_LOGIN_DUMMY_BCRYPT_HASH =
  '$2a$12$C6UzMDM.H6dfI/f/IKxGhu6U8P6/z0p7tP4a2N6y.7d2fN/3V7y6S';

export const CUSTOMER_DELETE_CONFIRMATION = 'HESABIMI SIL';

export const ACCOUNT_DELETE_BLOCKING_ORDER_STATUSES: OrderStatus[] = [
  OrderStatus.PENDING,
  OrderStatus.CONFIRMED,
  OrderStatus.PROCESSING,
  OrderStatus.SHIPPED,
];

export const ACCOUNT_DELETE_BLOCKING_RETURN_STATUSES: ReturnStatus[] = [
  ReturnStatus.PENDING,
  ReturnStatus.APPROVED,
];

// Sözleşme Türkçe kullanıcı mesajları (BİREBİR)
export const CUSTOMER_REGISTER_EMAIL_CONFLICT_MESSAGE =
  'Bu e-posta adresi ile kayıt oluşturulamadı. Hesabınız varsa giriş yapın veya şifrenizi sıfırlayın.';

export const CUSTOMER_LOGIN_INVALID_MESSAGE = 'E-posta veya şifre hatalı.';

export const CUSTOMER_RESET_TOKEN_INVALID_MESSAGE =
  'Bağlantı geçersiz veya süresi dolmuş. Yeniden şifre sıfırlama isteyin.';

export const CUSTOMER_EMAIL_VERIFY_TOKEN_INVALID_MESSAGE =
  'Doğrulama bağlantısı geçersiz veya süresi dolmuş.';

export const CUSTOMER_NO_PASSWORD_MESSAGE =
  'Hesabınızda şifre yok. Şifre oluşturmak için e-postanıza bağlantı gönderin.';

export const CUSTOMER_CURRENT_PASSWORD_INVALID_MESSAGE =
  'Mevcut şifreniz hatalı.';

export const CUSTOMER_DELETE_BLOCKED_MESSAGE =
  'Devam eden siparişiniz veya iade talebiniz bulunduğu için hesabınız şu anda silinemiyor.';

export const CUSTOMER_DELETE_CONFIRMATION_INVALID_MESSAGE =
  'Hesap silme onayı için "HESABIMI SIL" yazmalısınız.';

export const CUSTOMER_DELETE_PASSWORD_REQUIRED_MESSAGE =
  'Hesabınızı silmek için şifrenizi girmelisiniz.';

export const CUSTOMER_DELETE_PASSWORD_INVALID_MESSAGE = 'Şifreniz hatalı.';

export const CUSTOMER_CSRF_HEADER_INVALID_MESSAGE =
  'Geçersiz güvenlik başlığı.';

export const CUSTOMER_SESSION_INVALID_MESSAGE =
  'Oturum geçersiz veya süresi dolmuş.';

export const CUSTOMER_REFRESH_REUSE_MESSAGE =
  'Oturum güvenlik nedeniyle sonlandırıldı. Lütfen tekrar giriş yapın.';
