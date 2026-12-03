export const ACCESS_TOKEN_KEY = 'token';
export const REFRESH_TOKEN_KEY = 'refreshToken';

export const AUTH_UNAUTHORIZED_EVENT = 'auth:unauthorized';

let memoryAccessToken: string | null = null;
let memoryRefreshToken: string | null = null;

type StorageReadResult = { ok: true; value: string | null } | { ok: false };

const readStorageItem = (key: string): StorageReadResult => {
    try {
        return { ok: true, value: localStorage.getItem(key) };
    } catch {
        return { ok: false };
    }
};

const safeSetItem = (key: string, value: string): void => {
    try {
        if (localStorage.getItem(key) !== value) {
            localStorage.setItem(key, value);
        }
    } catch {
        // Ignore storage write errors (e.g. private browsing or quota limits)
    }
};

const safeRemoveItem = (key: string): void => {
    try {
        localStorage.removeItem(key);
    } catch {
        // Ignore storage remove errors
    }
};

export const tokenStorage = {
    getAccessToken(): string | null {
        const result = readStorageItem(ACCESS_TOKEN_KEY);
        if (result.ok) {
            memoryAccessToken = result.value;
            return result.value;
        }
        return memoryAccessToken;
    },
    getRefreshToken(): string | null {
        const result = readStorageItem(REFRESH_TOKEN_KEY);
        if (result.ok) {
            memoryRefreshToken = result.value;
            return result.value;
        }
        return memoryRefreshToken;
    },
    setTokens(accessToken: string, refreshToken?: string | null): void {
        memoryAccessToken = accessToken;
        if (refreshToken) {
            memoryRefreshToken = refreshToken;
        }
        safeSetItem(ACCESS_TOKEN_KEY, accessToken);
        if (refreshToken) {
            safeSetItem(REFRESH_TOKEN_KEY, refreshToken);
        }
    },
    clearTokens(): void {
        memoryAccessToken = null;
        memoryRefreshToken = null;
        safeRemoveItem(ACCESS_TOKEN_KEY);
        safeRemoveItem(REFRESH_TOKEN_KEY);
    },
    syncFromStorage(): void {
        const access = readStorageItem(ACCESS_TOKEN_KEY);
        if (access.ok) {
            memoryAccessToken = access.value;
        }
        const refresh = readStorageItem(REFRESH_TOKEN_KEY);
        if (refresh.ok) {
            memoryRefreshToken = refresh.value;
        }
    },
};
