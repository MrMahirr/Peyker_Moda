const PAYMENT_SESSION_PREFIX = "pm_payment_session:";
const PAYMENT_PAID_MARKER_PREFIX = "pm_payment_paid:";
const GUEST_ACCOUNT_EXISTS_PREFIX = "pm_guest_account_exists:";
const DEFAULT_PAYMENT_SESSION_TTL_MS = 30 * 60 * 1000;

interface StoredPaymentSessionRecord {
  token: string;
  expiresAt: number;
}

function canUseSessionStorage(): boolean {
  return typeof window !== "undefined" && typeof window.sessionStorage !== "undefined";
}

function buildSessionKey(orderId: string): string {
  return `${PAYMENT_SESSION_PREFIX}${orderId.trim()}`;
}

function buildPaidMarkerKey(orderId: string): string {
  return `${PAYMENT_PAID_MARKER_PREFIX}${orderId.trim()}`;
}

function buildAccountExistsKey(orderId: string): string {
  return `${GUEST_ACCOUNT_EXISTS_PREFIX}${orderId.trim()}`;
}

function decodeJwtExpiryMs(token: string): number | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3 || !parts[1]) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const json = window.atob(padded);
    const payload = JSON.parse(json) as { exp?: unknown };
    if (typeof payload.exp === "number" && Number.isFinite(payload.exp)) {
      return payload.exp * 1000;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Misafir kart ödemesi için sunucudan dönen kısa ömürlü ödeme oturumu belirtecini
 * yalnızca sessionStorage içinde orderId anahtarıyla saklar (URL/localStorage'a yazılmaz).
 */
export function setPaymentSessionToken(orderId: string, token: string): void {
  if (!canUseSessionStorage()) return;
  const normalizedOrderId = orderId.trim();
  const normalizedToken = token.trim();
  if (!normalizedOrderId || !normalizedToken) return;

  const jwtExpiryMs = decodeJwtExpiryMs(normalizedToken);
  const expiresAt =
    jwtExpiryMs && jwtExpiryMs > Date.now()
      ? jwtExpiryMs
      : Date.now() + DEFAULT_PAYMENT_SESSION_TTL_MS;

  const record: StoredPaymentSessionRecord = {
    token: normalizedToken,
    expiresAt,
  };

  try {
    window.sessionStorage.setItem(
      buildSessionKey(normalizedOrderId),
      JSON.stringify(record),
    );
  } catch {
    // Ignore sessionStorage quota or privacy mode errors
  }
}

/**
 * orderId için saklanan ödeme oturumu belirtecini döner.
 * Süresi dolmuş veya bozulmuş kayıtları otomatik temizleyip null döner.
 */
export function getPaymentSessionToken(orderId: string): string | null {
  if (!canUseSessionStorage()) return null;
  const normalizedOrderId = orderId.trim();
  if (!normalizedOrderId) return null;

  const key = buildSessionKey(normalizedOrderId);

  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<StoredPaymentSessionRecord> | null;
    if (
      !parsed ||
      typeof parsed.token !== "string" ||
      !parsed.token.trim() ||
      typeof parsed.expiresAt !== "number" ||
      !Number.isFinite(parsed.expiresAt)
    ) {
      window.sessionStorage.removeItem(key);
      return null;
    }

    if (parsed.expiresAt <= Date.now()) {
      window.sessionStorage.removeItem(key);
      return null;
    }

    return parsed.token.trim();
  } catch {
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      // Ignore cleanup errors
    }
    return null;
  }
}

export function hasPaymentSessionToken(orderId: string): boolean {
  return getPaymentSessionToken(orderId) !== null;
}

export function clearPaymentSessionToken(orderId: string): void {
  if (!canUseSessionStorage()) return;
  const normalizedOrderId = orderId.trim();
  if (!normalizedOrderId) return;

  try {
    window.sessionStorage.removeItem(buildSessionKey(normalizedOrderId));
  } catch {
    // Ignore storage errors
  }
}

export function setGuestAccountExistsNotice(orderId: string): void {
  if (!canUseSessionStorage()) return;
  const normalizedOrderId = orderId.trim();
  if (!normalizedOrderId) return;

  try {
    window.sessionStorage.setItem(buildAccountExistsKey(normalizedOrderId), "1");
  } catch {
    // Ignore storage errors
  }
}

export function hasGuestAccountExistsNotice(orderId: string): boolean {
  if (!canUseSessionStorage()) return false;
  const normalizedOrderId = orderId.trim();
  if (!normalizedOrderId) return false;

  try {
    return window.sessionStorage.getItem(buildAccountExistsKey(normalizedOrderId)) === "1";
  } catch {
    return false;
  }
}

export function clearGuestAccountExistsNotice(orderId: string): void {
  if (!canUseSessionStorage()) return;
  const normalizedOrderId = orderId.trim();
  if (!normalizedOrderId) return;

  try {
    window.sessionStorage.removeItem(buildAccountExistsKey(normalizedOrderId));
  } catch {
    // Ignore storage errors
  }
}

export function setPaymentPaidMarker(orderId: string): void {
  if (!canUseSessionStorage()) return;
  const normalizedOrderId = orderId.trim();
  if (!normalizedOrderId) return;

  try {
    window.sessionStorage.setItem(buildPaidMarkerKey(normalizedOrderId), "1");
  } catch {
    // Ignore storage errors
  }
}

export function hasPaymentPaidMarker(orderId: string): boolean {
  if (!canUseSessionStorage()) return false;
  const normalizedOrderId = orderId.trim();
  if (!normalizedOrderId) return false;

  try {
    return window.sessionStorage.getItem(buildPaidMarkerKey(normalizedOrderId)) === "1";
  } catch {
    return false;
  }
}

export function clearPaymentPaidMarker(orderId: string): void {
  if (!canUseSessionStorage()) return;
  const normalizedOrderId = orderId.trim();
  if (!normalizedOrderId) return;

  try {
    window.sessionStorage.removeItem(buildPaidMarkerKey(normalizedOrderId));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Çıkış (logout) sırasında tüm misafir ödeme oturumu belirteçlerini temizler.
 */
export function clearAllPaymentSessionTokens(): void {
  if (!canUseSessionStorage()) return;

  try {
    const keysToRemove: string[] = [];
    for (let index = 0; index < window.sessionStorage.length; index += 1) {
      const key = window.sessionStorage.key(index);
      if (
        key &&
        (key.startsWith(PAYMENT_SESSION_PREFIX) ||
          key.startsWith(PAYMENT_PAID_MARKER_PREFIX) ||
          key.startsWith(GUEST_ACCOUNT_EXISTS_PREFIX))
      ) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}
