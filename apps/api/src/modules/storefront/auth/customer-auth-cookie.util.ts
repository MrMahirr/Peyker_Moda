import { createHash, randomBytes } from 'crypto';
import type { CookieOptions, Response } from 'express';
import { buildCustomerRefreshCookiePath } from '../../../config/app.config';
import {
  CUSTOMER_REFRESH_COOKIE_NAME,
  CUSTOMER_SESSION_MAX_AGE_MS,
  CUSTOMER_SESSION_USER_AGENT_MAX_LENGTH,
} from './customer-auth.constants';

const DAY_MS = 24 * 60 * 60 * 1000;

export function generateOpaqueToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashOpaqueToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

export function sanitizeUserAgent(userAgent?: string | null): string | null {
  if (typeof userAgent !== 'string') {
    return null;
  }
  const trimmed = userAgent.trim();
  if (!trimmed) {
    return null;
  }
  return trimmed.slice(0, CUSTOMER_SESSION_USER_AGENT_MAX_LENGTH);
}

export function buildCustomerRefreshCookieOptions(
  isProduction: boolean,
  ttlDays: number,
  cookiePath: string = buildCustomerRefreshCookiePath(),
): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    path: cookiePath,
    maxAge: ttlDays * DAY_MS,
    secure: isProduction,
  };
}

export function buildCustomerRefreshClearCookieOptions(
  isProduction: boolean,
  cookiePath: string = buildCustomerRefreshCookiePath(),
): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    path: cookiePath,
    secure: isProduction,
  };
}

export function setCustomerRefreshCookie(
  res: Response,
  rawRefreshToken: string,
  isProduction: boolean,
  ttlDays: number,
  cookiePath: string = buildCustomerRefreshCookiePath(),
): void {
  res.cookie(
    CUSTOMER_REFRESH_COOKIE_NAME,
    rawRefreshToken,
    buildCustomerRefreshCookieOptions(isProduction, ttlDays, cookiePath),
  );
}

export function clearCustomerRefreshCookie(
  res: Response,
  isProduction: boolean,
  cookiePath: string = buildCustomerRefreshCookiePath(),
): void {
  res.clearCookie(
    CUSTOMER_REFRESH_COOKIE_NAME,
    buildCustomerRefreshClearCookieOptions(isProduction, cookiePath),
  );
}

export function extractCustomerRefreshCookie(req: {
  cookies?: Record<string, unknown>;
}): string | null {
  const value = req?.cookies?.[CUSTOMER_REFRESH_COOKIE_NAME];
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Oturumun kayar süresini (expiresAt) veya mutlak ömrünü (createdAt + 90 gün)
 * aşıp aşmadığını tek noktadan değerlendirir (DRY).
 */
export function isCustomerSessionExpired(
  session: { expiresAt: Date; createdAt: Date },
  now: Date = new Date(),
): boolean {
  const nowMs = now.getTime();
  if (session.expiresAt.getTime() <= nowMs) {
    return true;
  }
  return nowMs - session.createdAt.getTime() >= CUSTOMER_SESSION_MAX_AGE_MS;
}

/**
 * Hesap silme onay metnini Türkçe kurallarıyla normalize eder:
 * trim → tr-TR büyük harf → İ/İ karakterlerini I'ya indirger.
 * "HESABIMI SIL", "HESABIMI SİL", "hesabımı sil" gibi tüm geçerli yazımları eşler.
 */
export function normalizeCustomerDeleteConfirmation(value: string): string {
  return value
    .trim()
    .toLocaleUpperCase('tr-TR')
    .replace(/İ|I\u0307/g, 'I');
}
