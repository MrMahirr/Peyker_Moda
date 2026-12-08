import type { StoreCustomer } from "@/lib/api/types";

export interface StoredAuthSession {
  accessToken: string;
  customer: StoreCustomer;
  version: number;
  updatedAt: number;
}

export interface SetAccessTokenOptions {
  updatedAt?: number;
  customer?: StoreCustomer | null;
}

let accessToken: string | null = null;
let syncedCustomer: StoreCustomer | null = null;
let tokenVersion = 0;
let tokenUpdatedAt = 0;
let legacyCleaned = false;

const LEGACY_AUTH_STORAGE_KEYS = ["accessToken", "user", "token"] as const;

export function getAccessToken(): string | null {
  return accessToken;
}

export function getAccessTokenVersion(): number {
  return tokenVersion;
}

export function getAccessTokenUpdatedAt(): number {
  return tokenUpdatedAt;
}

export function getSyncedSession(): StoredAuthSession | null {
  if (!accessToken || !syncedCustomer) {
    return null;
  }

  return {
    accessToken,
    customer: syncedCustomer,
    version: tokenVersion,
    updatedAt: tokenUpdatedAt,
  };
}

export function setAccessToken(
  token: string | null,
  options?: SetAccessTokenOptions,
): void {
  const normalizedToken = token && token.trim().length > 0 ? token : null;
  if (!normalizedToken) {
    clearAccessToken();
    return;
  }

  accessToken = normalizedToken;
  tokenVersion += 1;
  tokenUpdatedAt =
    typeof options?.updatedAt === "number" && Number.isFinite(options.updatedAt)
      ? options.updatedAt
      : Date.now();

  if (options && "customer" in options) {
    syncedCustomer = options.customer ?? null;
  }
}

export function applyRemoteAccessToken(
  token: string,
  customer: StoreCustomer,
  updatedAt: number,
): boolean {
  const normalizedToken = token.trim();
  if (!normalizedToken) {
    return false;
  }

  const effectiveTimestamp =
    Number.isFinite(updatedAt) && updatedAt > 0 ? updatedAt : Date.now();

  if (accessToken && effectiveTimestamp < tokenUpdatedAt) {
    return false;
  }

  accessToken = normalizedToken;
  syncedCustomer = customer;
  tokenVersion += 1;
  tokenUpdatedAt = effectiveTimestamp;
  return true;
}

export function clearAccessToken(): void {
  accessToken = null;
  syncedCustomer = null;
  tokenUpdatedAt = 0;
}

export function cleanupLegacyAuthStorage(): void {
  if (legacyCleaned || typeof window === "undefined") return;
  legacyCleaned = true;

  try {
    for (const key of LEGACY_AUTH_STORAGE_KEYS) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
}
