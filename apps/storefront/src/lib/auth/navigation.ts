import { getSafeRedirectPath } from "@/lib/utils/safeRedirect";

export function redirectToLogin(returnUrl?: string): void {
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
}
