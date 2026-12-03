import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useAuth } from '@/context/AuthContext';
import { AUTH_UNAUTHORIZED_EVENT } from '@/lib/tokenStorage';
import {
    DEFAULT_TAX_RATE,
    settingsService,
} from '@/features/settings/services/settings.service';

export { DEFAULT_TAX_RATE };

export type TaxRateStatus = 'loading' | 'ready' | 'error';

const TAX_RATE_CHANNEL_NAME = 'tax-rate';
const TAX_RATE_STORAGE_KEY = 'peyker_tax_rate_sync';
const FOCUS_REFETCH_THROTTLE_MS = 60_000;
const PERIODIC_REFRESH_MS = 5 * 60_000;

interface TaxRateStoreState {
    taxRate: number;
    isLoaded: boolean;
    loading: boolean;
    error: string | null;
}

interface TaxRateSyncMessage {
    type: 'TAX_RATE_UPDATED';
    taxRate: number;
    updatedAt: number;
}

let storeState: TaxRateStoreState = {
    taxRate: DEFAULT_TAX_RATE,
    isLoaded: false,
    loading: false,
    error: null,
};

let inFlightRequest: Promise<number> | null = null;
let requestGeneration = 0;
let authenticatedSubscribers = 0;
let lastFetchAttemptAt = 0;
let lastSyncedAt = 0;
let runtimeSyncActive = false;
let taxRateChannel: BroadcastChannel | null = null;
let periodicRefreshTimer: number | null = null;

const listeners = new Set<() => void>();

const isValidTaxRate = (value: unknown): value is number =>
    typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100;

const emitChange = () => {
    for (const listener of listeners) {
        listener();
    }
};

const setStoreState = (next: Partial<TaxRateStoreState>) => {
    const updated = { ...storeState, ...next };
    if (
        updated.taxRate === storeState.taxRate &&
        updated.isLoaded === storeState.isLoaded &&
        updated.loading === storeState.loading &&
        updated.error === storeState.error
    ) {
        return;
    }
    storeState = updated;
    emitChange();
};

const parseSyncMessage = (data: unknown): TaxRateSyncMessage | null => {
    if (!data || typeof data !== 'object') {
        return null;
    }

    const candidate = data as { type?: unknown; taxRate?: unknown; updatedAt?: unknown };
    if (
        candidate.type !== 'TAX_RATE_UPDATED' ||
        !isValidTaxRate(candidate.taxRate) ||
        typeof candidate.updatedAt !== 'number' ||
        !Number.isFinite(candidate.updatedAt)
    ) {
        return null;
    }

    return {
        type: 'TAX_RATE_UPDATED',
        taxRate: candidate.taxRate,
        updatedAt: candidate.updatedAt,
    };
};

const applyCrossTabTaxRate = (message: TaxRateSyncMessage): void => {
    if (authenticatedSubscribers === 0) {
        return;
    }

    if (message.updatedAt < lastSyncedAt) {
        return;
    }

    if (
        message.updatedAt === lastSyncedAt &&
        message.taxRate === storeState.taxRate &&
        storeState.isLoaded
    ) {
        return;
    }

    lastSyncedAt = message.updatedAt;
    lastFetchAttemptAt = Date.now();
    requestGeneration += 1;
    inFlightRequest = null;
    setStoreState({
        taxRate: message.taxRate,
        isLoaded: true,
        loading: false,
        error: null,
    });
};

const broadcastTaxRateUpdated = (taxRate: number): void => {
    if (typeof window === 'undefined') {
        return;
    }

    const updatedAt = Date.now();
    lastSyncedAt = Math.max(lastSyncedAt, updatedAt);
    const payload: TaxRateSyncMessage = {
        type: 'TAX_RATE_UPDATED',
        taxRate,
        updatedAt,
    };

    if (taxRateChannel) {
        try {
            taxRateChannel.postMessage(payload);
        } catch {
            // Fallback to localStorage storage event below
        }
    } else if (typeof BroadcastChannel !== 'undefined') {
        try {
            const tempChannel = new BroadcastChannel(TAX_RATE_CHANNEL_NAME);
            tempChannel.postMessage(payload);
            tempChannel.close();
        } catch {
            // Fallback to localStorage storage event below
        }
    }

    try {
        window.localStorage.setItem(TAX_RATE_STORAGE_KEY, JSON.stringify(payload));
    } catch {
        // Ignore storage errors (private mode / quota)
    }
};

const handleBroadcastMessage = (event: MessageEvent<unknown>): void => {
    const message = parseSyncMessage(event.data);
    if (message) {
        applyCrossTabTaxRate(message);
    }
};

const handleStorageEvent = (event: StorageEvent): void => {
    if (event.key !== TAX_RATE_STORAGE_KEY || !event.newValue) {
        return;
    }

    try {
        const parsed: unknown = JSON.parse(event.newValue);
        const message = parseSyncMessage(parsed);
        if (message) {
            applyCrossTabTaxRate(message);
        }
    } catch {
        // Ignore malformed storage payloads
    }
};

const triggerThrottledRefetch = (): void => {
    if (authenticatedSubscribers === 0) {
        return;
    }

    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
    }

    if (Date.now() - lastFetchAttemptAt < FOCUS_REFETCH_THROTTLE_MS) {
        return;
    }

    void fetchTaxRate(true);
};

const handleWindowFocus = (): void => {
    triggerThrottledRefetch();
};

const handleVisibilityChange = (): void => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        triggerThrottledRefetch();
    }
};

const handlePeriodicRefresh = (): void => {
    if (authenticatedSubscribers === 0) {
        return;
    }

    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
    }

    void fetchTaxRate(true);
};

const startRuntimeSync = (): void => {
    if (runtimeSyncActive || typeof window === 'undefined') {
        return;
    }

    runtimeSyncActive = true;
    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('storage', handleStorageEvent);
    if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    if (typeof BroadcastChannel !== 'undefined') {
        try {
            taxRateChannel = new BroadcastChannel(TAX_RATE_CHANNEL_NAME);
            taxRateChannel.addEventListener('message', handleBroadcastMessage);
        } catch {
            taxRateChannel = null;
        }
    }

    periodicRefreshTimer = window.setInterval(handlePeriodicRefresh, PERIODIC_REFRESH_MS);
};

const stopRuntimeSync = (): void => {
    if (!runtimeSyncActive) {
        return;
    }

    if (typeof window !== 'undefined') {
        window.removeEventListener('focus', handleWindowFocus);
        window.removeEventListener('storage', handleStorageEvent);
    }

    if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
    }

    if (taxRateChannel) {
        taxRateChannel.removeEventListener('message', handleBroadcastMessage);
        try {
            taxRateChannel.close();
        } catch {
            // Ignore close errors during teardown / HMR
        }
        taxRateChannel = null;
    }

    if (periodicRefreshTimer !== null) {
        clearInterval(periodicRefreshTimer);
        periodicRefreshTimer = null;
    }

    runtimeSyncActive = false;
};

const subscribe = (listener: () => void) => {
    const wasEmpty = listeners.size === 0;
    listeners.add(listener);
    if (wasEmpty) {
        startRuntimeSync();
    }
    return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
            stopRuntimeSync();
        }
    };
};

const getSnapshot = (): TaxRateStoreState => storeState;

export const resetTaxRateCache = () => {
    requestGeneration += 1;
    inFlightRequest = null;
    lastFetchAttemptAt = 0;
    lastSyncedAt = 0;
    if (
        storeState.taxRate !== DEFAULT_TAX_RATE ||
        storeState.isLoaded ||
        storeState.loading ||
        storeState.error !== null
    ) {
        storeState = {
            taxRate: DEFAULT_TAX_RATE,
            isLoaded: false,
            loading: false,
            error: null,
        };
        emitChange();
    }
};

const fetchTaxRate = async (force = false): Promise<number> => {
    if (!force && storeState.isLoaded) {
        return storeState.taxRate;
    }

    if (inFlightRequest) {
        return inFlightRequest;
    }

    const generation = requestGeneration;
    lastFetchAttemptAt = Date.now();
    setStoreState({ loading: true, error: null });

    inFlightRequest = settingsService
        .getTaxRate()
        .then((response) => {
            if (generation !== requestGeneration) {
                return storeState.taxRate;
            }
            const parsed = Number(response?.taxRate);
            const resolved = isValidTaxRate(parsed) ? parsed : DEFAULT_TAX_RATE;
            setStoreState({
                taxRate: resolved,
                isLoaded: true,
                loading: false,
                error: null,
            });
            return resolved;
        })
        .catch((err: unknown) => {
            if (generation !== requestGeneration) {
                return storeState.taxRate;
            }
            console.error('KDV oranı alınamadı:', err);
            setStoreState({
                loading: false,
                error: storeState.isLoaded ? null : 'KDV oranı yüklenemedi.',
            });
            return storeState.taxRate;
        })
        .finally(() => {
            if (generation === requestGeneration) {
                inFlightRequest = null;
            }
        });

    return inFlightRequest;
};

const handleAuthUnauthorized = (): void => {
    resetTaxRateCache();
};

if (typeof window !== 'undefined') {
    window.addEventListener(AUTH_UNAUTHORIZED_EVENT, handleAuthUnauthorized);
}

if (import.meta.hot) {
    import.meta.hot.dispose(() => {
        if (typeof window !== 'undefined') {
            window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, handleAuthUnauthorized);
        }
        stopRuntimeSync();
        listeners.clear();
        authenticatedSubscribers = 0;
        inFlightRequest = null;
    });
}

export const useTaxRate = () => {
    const { isAuthenticated } = useAuth();
    const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

    useEffect(() => {
        if (!isAuthenticated) {
            resetTaxRateCache();
            return;
        }

        authenticatedSubscribers += 1;

        if (!storeState.isLoaded && !inFlightRequest) {
            void fetchTaxRate(false);
        }

        return () => {
            authenticatedSubscribers = Math.max(0, authenticatedSubscribers - 1);
        };
    }, [isAuthenticated]);

    const refresh = useCallback(async () => {
        return fetchTaxRate(true);
    }, []);

    const updateTaxRate = useCallback(async (nextTaxRate: number) => {
        const response = await settingsService.updateTaxRate(nextTaxRate);
        const parsed = Number(response?.taxRate ?? nextTaxRate);
        const resolved = isValidTaxRate(parsed) ? parsed : nextTaxRate;
        lastFetchAttemptAt = Date.now();
        requestGeneration += 1;
        inFlightRequest = null;
        setStoreState({
            taxRate: resolved,
            isLoaded: true,
            loading: false,
            error: null,
        });
        broadcastTaxRateUpdated(resolved);
        return resolved;
    }, []);

    const status: TaxRateStatus = state.isLoaded
        ? 'ready'
        : state.error
          ? 'error'
          : 'loading';

    return {
        taxRate: state.taxRate,
        status,
        retry: refresh,
        isLoaded: state.isLoaded,
        loading: state.loading,
        error: state.error,
        refresh,
        updateTaxRate,
    };
};
