import {
    ACCESS_TOKEN_KEY,
    AUTH_GENERATION_KEY,
    AUTH_UNAUTHORIZED_EVENT,
    REFRESH_TOKEN_KEY,
    tokenStorage,
} from './tokenStorage';

const AUTH_BROADCAST_CHANNEL_NAME = 'auth';

type AuthBroadcastMessage =
    | {
          type: 'TOKENS_UPDATED';
          accessToken: string;
          refreshToken?: string | null;
          generation?: number;
      }
    | {
          type: 'LOGOUT';
          generation?: number;
      };

const tokenUpdateListeners = new Set<() => void>();

let authChannel: BroadcastChannel | null = null;
let listenersInitialized = false;

const notifyTokenUpdateListeners = (): void => {
    tokenUpdateListeners.forEach((listener) => listener());
};

export const dispatchLocalUnauthorized = (): void => {
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(AUTH_UNAUTHORIZED_EVENT));
    }
};

const isValidGeneration = (value: unknown): value is number | undefined =>
    value === undefined || (typeof value === 'number' && Number.isFinite(value) && value >= 0);

const isValidAuthBroadcastMessage = (data: unknown): data is AuthBroadcastMessage => {
    if (!data || typeof data !== 'object' || !('type' in data)) {
        return false;
    }

    const message = data as { type?: unknown; accessToken?: unknown; generation?: unknown };
    if (!isValidGeneration(message.generation)) {
        return false;
    }

    if (message.type === 'LOGOUT') {
        return true;
    }

    return (
        message.type === 'TOKENS_UPDATED' &&
        typeof message.accessToken === 'string' &&
        message.accessToken.length > 0
    );
};

const handleBroadcastMessage = (event: MessageEvent<unknown>): void => {
    if (!isValidAuthBroadcastMessage(event.data)) {
        return;
    }

    if (event.data.type === 'TOKENS_UPDATED') {
        if (
            typeof event.data.generation === 'number' &&
            event.data.generation < tokenStorage.getAuthGeneration()
        ) {
            return;
        }

        tokenStorage.setTokens(event.data.accessToken, event.data.refreshToken ?? null);
        if (typeof event.data.generation === 'number') {
            tokenStorage.syncAuthGeneration(event.data.generation);
        }
        notifyTokenUpdateListeners();
        return;
    }

    if (event.data.type === 'LOGOUT') {
        tokenStorage.clearTokens(event.data.generation);
        dispatchLocalUnauthorized();
    }
};

const handleStorageEvent = (event: StorageEvent): void => {
    if (event.key === null) {
        tokenStorage.clearTokens();
        dispatchLocalUnauthorized();
        return;
    }

    if (
        event.key !== ACCESS_TOKEN_KEY &&
        event.key !== REFRESH_TOKEN_KEY &&
        event.key !== AUTH_GENERATION_KEY
    ) {
        return;
    }

    tokenStorage.syncFromStorage();

    if (event.key === AUTH_GENERATION_KEY) {
        if (!tokenStorage.getAccessToken() && !tokenStorage.getRefreshToken()) {
            dispatchLocalUnauthorized();
        }
        return;
    }

    if (event.newValue) {
        notifyTokenUpdateListeners();
        return;
    }

    if (!tokenStorage.getAccessToken() && !tokenStorage.getRefreshToken()) {
        dispatchLocalUnauthorized();
    }
};

const ensureSyncInitialized = (): void => {
    if (listenersInitialized || typeof window === 'undefined') {
        return;
    }

    listenersInitialized = true;
    window.addEventListener('storage', handleStorageEvent);

    if (typeof BroadcastChannel !== 'undefined') {
        try {
            authChannel = new BroadcastChannel(AUTH_BROADCAST_CHANNEL_NAME);
            authChannel.addEventListener('message', handleBroadcastMessage);
        } catch {
            authChannel = null;
        }
    }
};

const disposeSync = (): void => {
    if (!listenersInitialized) {
        return;
    }

    if (typeof window !== 'undefined') {
        window.removeEventListener('storage', handleStorageEvent);
    }

    if (authChannel) {
        authChannel.removeEventListener('message', handleBroadcastMessage);
        try {
            authChannel.close();
        } catch {
            // Ignore close errors during HMR teardown
        }
        authChannel = null;
    }

    tokenUpdateListeners.clear();
    listenersInitialized = false;
};

const postAuthBroadcast = (message: AuthBroadcastMessage): void => {
    ensureSyncInitialized();
    if (!authChannel) {
        return;
    }

    try {
        authChannel.postMessage(message);
    } catch {
        // Ignore broadcast errors; localStorage 'storage' event acts as fallback
    }
};

export const broadcastTokensUpdated = (
    accessToken: string,
    refreshToken?: string | null,
    generation: number = tokenStorage.getAuthGeneration(),
): void => {
    postAuthBroadcast({
        type: 'TOKENS_UPDATED',
        accessToken,
        refreshToken: refreshToken ?? null,
        generation,
    });
};

export const broadcastAuthLogout = (
    generation: number = tokenStorage.getAuthGeneration(),
): void => {
    postAuthBroadcast({ type: 'LOGOUT', generation });
};

export const waitForCrossTabTokenUpdate = (
    resolveToken: () => string | null,
    timeoutMs: number,
): Promise<string | null> => {
    ensureSyncInitialized();

    const immediate = resolveToken();
    if (immediate) {
        return Promise.resolve(immediate);
    }

    if (timeoutMs <= 0) {
        return Promise.resolve(null);
    }

    return new Promise<string | null>((resolve) => {
        let settled = false;

        const finish = (token: string | null) => {
            if (settled) {
                return;
            }
            settled = true;
            clearTimeout(timerId);
            tokenUpdateListeners.delete(onUpdate);
            resolve(token);
        };

        const onUpdate = () => {
            const token = resolveToken();
            if (token) {
                finish(token);
            }
        };

        const timerId = setTimeout(() => {
            tokenStorage.syncFromStorage();
            finish(resolveToken());
        }, timeoutMs);

        tokenUpdateListeners.add(onUpdate);
    });
};

ensureSyncInitialized();

if (import.meta.hot) {
    import.meta.hot.dispose(() => {
        disposeSync();
    });
}
