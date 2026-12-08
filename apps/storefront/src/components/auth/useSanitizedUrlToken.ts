"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

/**
 * Reads a sensitive query parameter (such as a password reset or email
 * verification token) into React state and removes it from the address bar via
 * `history.replaceState` so it does not remain in browser history or referrers.
 */
export function useSanitizedUrlToken(paramName = "token"): string {
  const searchParams = useSearchParams();
  const urlToken = searchParams.get(paramName)?.trim() || "";
  const [storedToken, setStoredToken] = useState<string>(() => urlToken);

  useEffect(() => {
    if (!urlToken) {
      return;
    }

    let active = true;

    void Promise.resolve().then(() => {
      if (!active) return;

      setStoredToken((prev) => (prev === urlToken ? prev : urlToken));

      try {
        const currentUrl = new URL(window.location.href);
        if (currentUrl.searchParams.has(paramName)) {
          currentUrl.searchParams.delete(paramName);
          const cleanUrl = `${currentUrl.pathname}${currentUrl.search}${currentUrl.hash}`;
          window.history.replaceState(window.history.state, "", cleanUrl);
        }
      } catch {
        // Ignore history API errors in restricted environments
      }
    });

    return () => {
      active = false;
    };
  }, [paramName, urlToken]);

  return urlToken || storedToken;
}
