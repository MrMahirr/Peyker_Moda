import { Prisma } from '@prisma/client';

const SENSITIVE_CARD_KEYS = new Set([
  'cardtoken',
  'carduserkey',
  'cardnumber',
  'cvc',
  'cvv',
  'expiremonth',
  'expireyear',
  'cardholdername',
  'pan',
  'paymentcard',
  'cardalias',
]);

/**
 * Sağlayıcı ham yanıtından kart güvenlik/saklama alanlarını (cardToken, cardUserKey,
 * tam kart numarası, CVC vb.) özyinelemeli olarak temizler.
 * BIN / son 4 hane gibi hassas olmayan meta veriler korunur.
 */
export function sanitizeProviderResponse(
  raw: unknown,
): Prisma.InputJsonValue | undefined {
  if (raw === undefined || raw === null) {
    return undefined;
  }

  const sanitizeNode = (value: unknown, depth: number): unknown => {
    if (depth > 8 || value === null || value === undefined) {
      return value;
    }
    if (typeof value === 'bigint') {
      return value.toString();
    }
    if (Array.isArray(value)) {
      return value.map((item) => sanitizeNode(item, depth + 1));
    }
    if (typeof value === 'object') {
      const cleaned: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(
        value as Record<string, unknown>,
      )) {
        if (SENSITIVE_CARD_KEYS.has(key.toLowerCase())) {
          continue;
        }
        if (val !== undefined) {
          cleaned[key] = sanitizeNode(val, depth + 1);
        }
      }
      return cleaned;
    }
    return value;
  };

  return sanitizeNode(raw, 0) as Prisma.InputJsonValue;
}
