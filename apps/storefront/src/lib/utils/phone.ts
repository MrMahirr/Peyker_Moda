const TURKISH_MOBILE_NATIONAL_REGEX = /^5\d{9}$/;

/**
 * Validates whether a phone string represents a Turkish mobile number.
 * Accepts 05XXXXXXXXX, 5XXXXXXXXX, +905XXXXXXXXX, 905XXXXXXXXX, 00905XXXXXXXXX
 * with optional whitespace, hyphens, or parentheses.
 */
export function isValidTurkishMobile(value: string): boolean {
  if (!value || typeof value !== "string") return false;

  const cleaned = value.trim().replace(/[\s()-]/g, "");
  if (!/^\+?\d+$/.test(cleaned)) return false;

  let nationalNumber: string;

  if (cleaned.startsWith("+90")) {
    nationalNumber = cleaned.slice(3);
  } else if (cleaned.startsWith("+")) {
    return false;
  } else if (cleaned.startsWith("0090")) {
    nationalNumber = cleaned.slice(4);
  } else if (cleaned.startsWith("90") && cleaned.length === 12) {
    nationalNumber = cleaned.slice(2);
  } else if (cleaned.startsWith("0") && cleaned.length === 11) {
    nationalNumber = cleaned.slice(1);
  } else if (cleaned.length === 10) {
    nationalNumber = cleaned;
  } else {
    return false;
  }

  return TURKISH_MOBILE_NATIONAL_REGEX.test(nationalNumber);
}
