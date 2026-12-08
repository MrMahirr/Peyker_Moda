import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { useAuth } from "@/lib/auth/AuthProvider";
import { getSafeRedirectPath } from "@/lib/utils/safeRedirect";

import { AuthStatus } from "../types";

export const useProtectedRoute = (redirectTo: string) => {
  const router = useRouter();
  const { status, connectionError, isRetryingSession, retrySessionCheck } =
    useAuth();

  useEffect(() => {
    if (status !== "anonymous") {
      return;
    }

    const currentPath = getSafeRedirectPath(
      window.location.pathname + window.location.search,
      "/profil",
    );
    try {
      sessionStorage.setItem("redirectAfterLogin", currentPath);
    } catch {
      // Ignore storage errors in restricted environments
    }

    const safeTarget = getSafeRedirectPath(redirectTo, "/giris");
    if (
      safeTarget === "/giris" &&
      currentPath &&
      currentPath !== "/giris" &&
      !currentPath.startsWith("/giris?")
    ) {
      router.replace(`/giris?returnUrl=${encodeURIComponent(currentPath)}`);
      return;
    }

    router.replace(safeTarget);
  }, [redirectTo, router, status]);

  const authStatus: AuthStatus =
    status === "authenticated"
      ? "authenticated"
      : status === "anonymous"
        ? "unauthenticated"
        : connectionError
          ? "connection-error"
          : "checking";

  return {
    authStatus,
    isRetrying: isRetryingSession,
    onRetry: retrySessionCheck,
  };
};
