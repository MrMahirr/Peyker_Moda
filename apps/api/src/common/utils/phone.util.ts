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
const TURKISH_NATIONAL_PHONE_REGEX = /^[2-9]\d{9}$/;

function extractTurkishNationalDigits(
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

  if (hasLeadingPlus) {
    // '+90...' biçimi: ülke kodu 90 + 10 haneli numara
    if (digits.length === 12 && digits.startsWith('90')) {
      return digits.slice(2);
    }
    return null;
  }

  if (digits.length === 10) {
    // '5321234567' veya '2121234567'
    return digits;
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    // '05321234567' veya '02121234567'
    return digits.slice(1);
  }
  if (digits.length === 12 && digits.startsWith('90')) {
    // '905321234567'
    return digits.slice(2);
  }
  if (digits.length === 14 && digits.startsWith('0090')) {
    // '00905321234567'
    return digits.slice(4);
  }

  return null;
}

export function normalizeTurkishMobilePhone(
  phone: string | null | undefined,
): string | null {
  const nationalNumber = extractTurkishNationalDigits(phone);
  if (!nationalNumber || !TURKISH_GSM_NATIONAL_REGEX.test(nationalNumber)) {
    return null;
  }

  return `+90${nationalNumber}`;
}

/**
 * Türk telefon numaralarını (GSM ve sabit hat) E.164 (+90XXXXXXXXXX) formatına normalize eder.
 * Sipariş takibi gibi karşılaştırmalarda 0555…, +90555…, 555…, boşluk/tire biçimlerini eşitler.
 * Geçersiz numaralar için `null` döner.
 */
export function normalizeTurkishPhone(
  phone: string | null | undefined,
): string | null {
  const nationalNumber = extractTurkishNationalDigits(phone);
  if (!nationalNumber || !TURKISH_NATIONAL_PHONE_REGEX.test(nationalNumber)) {
    return null;
  }

  return `+90${nationalNumber}`;
}

/**
 * Veritabanında farklı biçimlerde (0555..., +90555..., 555..., boşluklu/tireli/parantezli)
 * saklanmış olabilecek Türk telefon kayıtlarını indeksli `IN (...)` sorgusuyla eşlemek için
 * aday biçimleri üretir. Geçersiz numaralarda boş dizi döner.
 */
export function buildTurkishPhoneLookupVariants(
  phone: string | null | undefined,
): string[] {
  const nationalNumber = extractTurkishNationalDigits(phone);
  if (!nationalNumber || !TURKISH_NATIONAL_PHONE_REGEX.test(nationalNumber)) {
    return [];
  }

  const area = nationalNumber.slice(0, 3);
  const first = nationalNumber.slice(3, 6);
  const second = nationalNumber.slice(6, 8);
  const third = nationalNumber.slice(8, 10);

  const candidates = new Set<string>([
    `+90${nationalNumber}`,
    `0${nationalNumber}`,
    nationalNumber,
    `90${nationalNumber}`,
    `0090${nationalNumber}`,
    `0${area} ${first} ${second} ${third}`,
    `0${area} ${first} ${second}${third}`,
    `0${area}-${first}-${second}-${third}`,
    `0 (${area}) ${first} ${second} ${third}`,
    `0 (${area}) ${first}-${second}-${third}`,
    `0(${area}) ${first} ${second} ${third}`,
    `(${area}) ${first} ${second} ${third}`,
    `${area} ${first} ${second} ${third}`,
    `+90 ${area} ${first} ${second} ${third}`,
    `+90 (${area}) ${first} ${second} ${third}`,
    `+90 (${area}) ${first}-${second}-${third}`,
    `+90 ${area}-${first}-${second}-${third}`,
  ]);

  const trimmedInput = typeof phone === 'string' ? phone.trim() : '';
  if (trimmedInput) {
    candidates.add(trimmedInput);
  }

  return Array.from(candidates);
}

/**
 * Yönetici/POS müşteri kayıtlarında saklanacak telefon değeri: geçerli bir Türk numarasıysa
 * E.164 (+90XXXXXXXXXX), geçersiz/yabancı numaraysa ham değer (mevcut davranış) döner.
 */
export function resolvePhoneStorageValue(phone: string): string {
  return normalizeTurkishPhone(phone) ?? phone;
}

/**
 * Telefonla arama/çakışma kontrolü için `IN (...)` adayları: Türk numarasıysa tüm biçim
 * varyantları, her durumda ham (kırpılmış ve kırpılmamış) değer. Boş girdide boş dizi döner.
 */
export function buildPhoneMatchCandidates(
  phone: string | null | undefined,
): string[] {
  if (typeof phone !== 'string' || !phone.trim()) {
    return [];
  }
  return Array.from(
    new Set([...buildTurkishPhoneLookupVariants(phone), phone, phone.trim()]),
  );
}
