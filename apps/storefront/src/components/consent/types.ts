export type ConsentCategory =
  | "necessary"
  | "functional"
  | "analytics"
  | "marketing";

export interface OptionalConsentPreferences {
  functional: boolean;
  analytics: boolean;
  marketing: boolean;
}

export interface CookieConsentState extends OptionalConsentPreferences {
  necessary: true;
  decidedAt: string;
  version: string;
}

export interface ConsentContextValue {
  consent: CookieConsentState | null;
  isHydrated: boolean;
  isBannerVisible: boolean;
  isPreferencesOpen: boolean;
  hasConsent: (category: ConsentCategory) => boolean;
  acceptAll: () => void;
  rejectOptional: () => void;
  savePreferences: (prefs: OptionalConsentPreferences) => void;
  openPreferences: () => void;
  closePreferences: () => void;
}
