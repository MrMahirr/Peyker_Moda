/**
 * Müşteri e-posta adreslerini tutarlı biçimde normalize eder (`trim().toLowerCase()`).
 * Boş veya geçersiz girdiler için `null` döner.
 */
export function normalizeEmail(
  email: string | null | undefined,
): string | null {
  if (typeof email !== 'string') {
    return null;
  }

  const normalized = email.trim().toLowerCase();
  return normalized.length > 0 ? normalized : null;
}
