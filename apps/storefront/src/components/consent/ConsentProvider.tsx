"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type {
  ConsentCategory,
  ConsentContextValue,
  CookieConsentState,
  OptionalConsentPreferences,
} from "./types";

export const CONSENT_STORAGE_KEY = "peyker_cookie_consent_v1";
const CONSENT_CHANGE_EVENT = "peyker:cookie-consent-changed";
const SSR_SENTINEL = "__SSR_UNHYDRATED__";

function subscribeConsentStore(callback: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === CONSENT_STORAGE_KEY) {
      callback();
    }
  };

  window.addEventListener("storage", handleStorage);
  window.addEventListener(CONSENT_CHANGE_EVENT, callback);

  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(CONSENT_CHANGE_EVENT, callback);
  };
}

function getClientConsentSnapshot(): string | null {
  try {
    return window.localStorage.getItem(CONSENT_STORAGE_KEY);
  } catch {
    return null;
  }
}

function getServerConsentSnapshot(): string {
  return SSR_SENTINEL;
}

function parseStoredConsent(raw: string | null): CookieConsentState | null {
  if (!raw || raw === SSR_SENTINEL) return null;

  try {
    const parsed = JSON.parse(raw) as Partial<CookieConsentState> | null;
    if (!parsed || typeof parsed !== "object") return null;
    if (parsed.necessary !== true || typeof parsed.decidedAt !== "string") {
      return null;
    }

    return {
      necessary: true,
      functional: Boolean(parsed.functional),
      analytics: Boolean(parsed.analytics),
      marketing: Boolean(parsed.marketing),
      decidedAt: parsed.decidedAt,
      version:
        typeof parsed.version === "string" && parsed.version.trim()
          ? parsed.version
          : "",
    };
  } catch {
    return null;
  }
}

function persistConsent(state: CookieConsentState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(state));
    window.dispatchEvent(new Event(CONSENT_CHANGE_EVENT));
  } catch {
    // Storage quota or private browsing restriction
  }
}

const ConsentContext = createContext<ConsentContextValue | undefined>(
  undefined,
);

interface ConsentProviderProps {
  legalVersion?: string;
  children: ReactNode;
}

export function ConsentProvider({
  legalVersion = "",
  children,
}: ConsentProviderProps) {
  const rawSnapshot = useSyncExternalStore(
    subscribeConsentStore,
    getClientConsentSnapshot,
    getServerConsentSnapshot,
  );

  const [isPreferencesOpen, setIsPreferencesOpen] = useState(false);

  const isHydrated = rawSnapshot !== SSR_SENTINEL;
  const consent = useMemo(
    () => parseStoredConsent(rawSnapshot),
    [rawSnapshot],
  );

  const savePreferences = useCallback(
    (prefs: OptionalConsentPreferences) => {
      const nextState: CookieConsentState = {
        necessary: true,
        functional: Boolean(prefs.functional),
        analytics: Boolean(prefs.analytics),
        marketing: Boolean(prefs.marketing),
        decidedAt: new Date().toISOString(),
        version: legalVersion,
      };
      persistConsent(nextState);
      setIsPreferencesOpen(false);
    },
    [legalVersion],
  );

  const acceptAll = useCallback(() => {
    savePreferences({
      functional: true,
      analytics: true,
      marketing: true,
    });
  }, [savePreferences]);

  const rejectOptional = useCallback(() => {
    savePreferences({
      functional: false,
      analytics: false,
      marketing: false,
    });
  }, [savePreferences]);

  const hasConsent = useCallback(
    (category: ConsentCategory): boolean => {
      if (category === "necessary") return true;
      if (!consent) return false;
      return Boolean(consent[category]);
    },
    [consent],
  );

  const openPreferences = useCallback(() => {
    setIsPreferencesOpen(true);
  }, []);

  const closePreferences = useCallback(() => {
    setIsPreferencesOpen(false);
  }, []);

  const isBannerVisible = isHydrated && consent === null && !isPreferencesOpen;

  const value = useMemo<ConsentContextValue>(
    () => ({
      consent,
      isHydrated,
      isBannerVisible,
      isPreferencesOpen,
      hasConsent,
      acceptAll,
      rejectOptional,
      savePreferences,
      openPreferences,
      closePreferences,
    }),
    [
      acceptAll,
      closePreferences,
      consent,
      hasConsent,
      isBannerVisible,
      isHydrated,
      isPreferencesOpen,
      openPreferences,
      rejectOptional,
      savePreferences,
    ],
  );

  return (
    <ConsentContext.Provider value={value}>{children}</ConsentContext.Provider>
  );
}

export function useConsent(): ConsentContextValue {
  const context = useContext(ConsentContext);
  if (!context) {
    throw new Error("useConsent must be used within a ConsentProvider");
  }
  return context;
}
