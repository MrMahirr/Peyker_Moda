/**
 * Türk GSM cep telefonu numaralarını E.164 (+905XXXXXXXXX) formatına normalize eder.
 *
 * Desteklenen girdi örnekleri:
 * - '05321234567' / '0532 123 45 67' / '0 (532) 123-45-67'
 * - '5321234567' / '532 123 45 67'
 * - '+905321234567' / '+90 532 123 45 67'
 * - '905321234567' / '00905321234567'
 *
 * Geçersiz numaralar için `null` döner.
 */
const ALLOWED_PHONE_CHARS_REGEX = /^\+?[\d\s\-().]+$/;
const TURKISH_GSM_NATIONAL_REGEX = /^5\d{9}$/;

export function normalizeTurkishMobilePhone(
  phone: string | null | undefined,
): string | null {
  if (typeof phone !== 'string') {
    return null;
  }

  const trimmed = phone.trim();
  if (!trimmed || !ALLOWED_PHONE_CHARS_REGEX.test(trimmed)) {
    return null;
  }

  const hasLeadingPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');

  let nationalNumber: string | null = null;

  if (hasLeadingPlus) {
    // '+90...' biçimi: ülke kodu 90 + 10 haneli GSM (5XXXXXXXXX)
    if (digits.length === 12 && digits.startsWith('90')) {
      nationalNumber = digits.slice(2);
    }
  } else if (digits.length === 10) {
    // '5321234567'
    nationalNumber = digits;
  } else if (digits.length === 11 && digits.startsWith('0')) {
    // '05321234567'
    nationalNumber = digits.slice(1);
  } else if (digits.length === 12 && digits.startsWith('90')) {
    // '905321234567'
    nationalNumber = digits.slice(2);
  } else if (digits.length === 14 && digits.startsWith('0090')) {
    // '00905321234567'
    nationalNumber = digits.slice(4);
  }

  if (!nationalNumber || !TURKISH_GSM_NATIONAL_REGEX.test(nationalNumber)) {
    return null;
  }

  return `+90${nationalNumber}`;
}
