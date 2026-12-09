"use client";

import { ProtectedRouteConnectionError } from "./protected-route/ProtectedRouteConnectionError";
import { ProtectedRouteLoader } from "./protected-route/ProtectedRouteLoader";
import { useProtectedRoute } from "./protected-route/hooks/useProtectedRoute";
import { ProtectedRouteProps } from "./protected-route/types";

export default function ProtectedRoute({
  children,
  redirectTo = "/giris",
}: ProtectedRouteProps) {
  const { authStatus, isRetrying, onRetry } = useProtectedRoute(redirectTo);

  // "unauthenticated": yönlendirme tamamlanana kadar da yükleme ekranı gösterilir.
  if (authStatus === "checking" || authStatus === "unauthenticated") {
    return <ProtectedRouteLoader />;
  }

  if (authStatus === "connection-error") {
    return (
      <ProtectedRouteConnectionError
        isRetrying={isRetrying}
        onRetry={onRetry}
      />
    );
  }

  return <>{children}</>;
}
