export const ORDER_NUMBER_REGEX = /^PM-\d{8}-\d{5}$/;

export const EMAIL_REGEX = /^\S+@\S+\.\S+$/;

export function isValidEmail(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length > 0 && EMAIL_REGEX.test(trimmed);
}

export function isValidOrderNumber(value: string): boolean {
  const normalized = value.trim().toUpperCase();
  return normalized.length > 0 && ORDER_NUMBER_REGEX.test(normalized);
}
