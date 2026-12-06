import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { storeApi } from "@/lib/api";
import { getSafeRedirectPath } from "@/lib/utils/safeRedirect";

import { AuthStatus } from "../types";

export const useProtectedRoute = (redirectTo: string) => {
  const router = useRouter();
  const [authStatus, setAuthStatus] = useState<AuthStatus>("checking");

  useEffect(() => {
    const authCheckTimeout = window.setTimeout(() => {
      const isLoggedIn = storeApi.isLoggedIn();

      if (!isLoggedIn) {
        const currentPath = getSafeRedirectPath(
          window.location.pathname + window.location.search,
          "/profil",
        );
        sessionStorage.setItem("redirectAfterLogin", currentPath);
        router.push(getSafeRedirectPath(redirectTo, "/giris"));
        setAuthStatus("unauthenticated");
        return;
      }

      setAuthStatus("authenticated");
    }, 0);

    return () => window.clearTimeout(authCheckTimeout);
  }, [redirectTo, router]);

  return { authStatus };
};
