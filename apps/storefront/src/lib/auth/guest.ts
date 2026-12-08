"use client";

import { useAuth, type CustomerAuthStatus } from "./AuthProvider";

/**
 * Yalnızca oturum durumu açıkça "anonymous" olarak çözüldüğünde misafir sayılır.
 * "loading" durumu asla misafir kabul edilmez; istek başlıkları seçilmeden önce
 * oturum kontrolünün tamamlanması beklenmelidir.
 */
export function isGuestStatus(authStatus: CustomerAuthStatus): boolean {
  return authStatus === "anonymous";
}

export function isAuthStatusResolved(authStatus: CustomerAuthStatus): boolean {
  return authStatus !== "loading";
}

export function useIsGuest(): {
  isGuest: boolean;
  isAuthLoading: boolean;
  authStatus: CustomerAuthStatus;
} {
  const { status } = useAuth();
  return {
    isGuest: isGuestStatus(status),
    isAuthLoading: status === "loading",
    authStatus: status,
  };
}
