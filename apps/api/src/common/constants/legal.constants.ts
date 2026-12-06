export const LEGAL_CONTRACTS_VERSION = '2026-12-06';

export const DEFAULT_DELIVERY_ESTIMATE =
  'Siparişiniz 1-3 iş günü içinde kargoya verilir; yasal azami teslim süresi 30 gündür.';

export const MARKETING_CONSENT_CHANNELS = ['register', 'profile'] as const;

export type MarketingConsentChannel =
  (typeof MARKETING_CONSENT_CHANNELS)[number];
