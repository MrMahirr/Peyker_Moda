import type { PaymentProviderKey } from '../types';

export const PAYMENT_PROVIDER_LABELS: Record<PaymentProviderKey, string> = {
    iyzico: 'iyzico',
    paytr: 'PayTR',
};

export const DEFAULT_PAYMENT_PROVIDER: PaymentProviderKey = 'iyzico';

const PAYMENT_PROVIDER_PANELS: Record<PaymentProviderKey, { from: string; in: string }> = {
    iyzico: { from: 'iyzico panelinden', in: 'iyzico panelinde' },
    paytr: { from: "PayTR Mağaza Paneli'nden", in: "PayTR Mağaza Paneli'nde" },
};

const PAYMENT_PROVIDER_CAPABILITIES: Record<PaymentProviderKey, { supportsCancel: boolean }> = {
    iyzico: { supportsCancel: true },
    paytr: { supportsCancel: false },
};

export const PAYMENT_PROVIDER_ENV_KEYS: Record<PaymentProviderKey, string[]> = {
    iyzico: ['IYZICO_API_KEY', 'IYZICO_SECRET_KEY'],
    paytr: ['PAYTR_MERCHANT_ID', 'PAYTR_MERCHANT_KEY', 'PAYTR_MERCHANT_SALT'],
};

export const getPaymentProviderLabel = (key: string): string =>
    PAYMENT_PROVIDER_LABELS[key as PaymentProviderKey] ?? key;

export const getPaymentProviderPanelName = (key: string): string =>
    PAYMENT_PROVIDER_PANELS[key as PaymentProviderKey]?.from ?? 'ödeme sağlayıcısı panelinden';

export const getPaymentProviderPanelPossessive = (key: string): string =>
    PAYMENT_PROVIDER_PANELS[key as PaymentProviderKey]?.in ?? 'ödeme sağlayıcısı panelinde';

export const paymentProviderSupportsCancel = (key: string): boolean =>
    PAYMENT_PROVIDER_CAPABILITIES[key as PaymentProviderKey]?.supportsCancel ?? false;

export const getPaytrCallbackUrl = (apiBaseUrl: string, origin: string): string => {
    const base = apiBaseUrl.replace(/\/$/, '').replace(/\/api$/, '');
    return new URL(`${base}/api/payments/callback/paytr`, origin).href;
};

export const PAYMENT_PROVIDER_KEYS = Object.keys(PAYMENT_PROVIDER_LABELS) as PaymentProviderKey[];
