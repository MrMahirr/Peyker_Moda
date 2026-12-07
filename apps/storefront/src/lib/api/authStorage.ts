import { emitAuthChange } from "@/lib/auth/authEvents";
import { clearCartStorage } from "@/lib/cart/storage";
import { getSafeRedirectPath } from "@/lib/utils/safeRedirect";
import type { StoreUser } from "./types";

const ACCESS_TOKEN_KEY = "accessToken";
const USER_STORAGE_KEY = "user";

export const getAccessToken = (): string | null => {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(ACCESS_TOKEN_KEY);
  } catch {
    return null;
  }
};

export const getStoredUser = (): StoreUser | null => {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoreUser;
  } catch {
    return null;
  }
};

export const setStoredUser = (user: StoreUser): void => {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
  } catch {
    // Ignore storage write failures
  }
};

export const setAuthSession = (accessToken: string, user: StoreUser): void => {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
    window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
  } catch {
    // Ignore storage write failures
  }
  emitAuthChange("login");
};

function removeAuthStorageItems(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(ACCESS_TOKEN_KEY);
    window.localStorage.removeItem(USER_STORAGE_KEY);
  } catch {
    // Ignore storage remove failures
  }
}

export const clearAuthSession = (emitEvent = true): void => {
  if (typeof window === "undefined") return;
  removeAuthStorageItems();
  if (emitEvent) {
    emitAuthChange("session-expired");
  }
};

export const clearAuthStorage = (): void => {
  if (typeof window === "undefined") return;
  clearAuthSession(false);
  clearCartStorage();
  emitAuthChange("logout");
};

export const getAuthHeaders = (
  includeContentType = false,
): Record<string, string> => {
  const token = getAccessToken();
  const headers: Record<string, string> = {};

  if (includeContentType) {
    headers["Content-Type"] = "application/json";
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return headers;
};

export const redirectToLogin = (returnUrl?: string): void => {
  if (typeof window === "undefined") return;
  const fallbackCandidate =
    window.location.pathname === "/giris"
      ? ""
      : `${window.location.pathname}${window.location.search}`;
  const targetReturnUrl = getSafeRedirectPath(
    returnUrl ?? fallbackCandidate,
    "",
  );

  if (
    !targetReturnUrl ||
    targetReturnUrl === "/giris" ||
    targetReturnUrl.startsWith("/giris?")
  ) {
    window.location.href = "/giris";
    return;
  }

  window.location.href = `/giris?returnUrl=${encodeURIComponent(targetReturnUrl)}`;
};
