export const ACCESS_TOKEN_KEY = 'token';
export const REFRESH_TOKEN_KEY = 'refreshToken';
export const AUTH_GENERATION_KEY = 'authGeneration';

export const AUTH_UNAUTHORIZED_EVENT = 'auth:unauthorized';

let memoryAccessToken: string | null = null;
let memoryRefreshToken: string | null = null;
let memoryAuthGeneration = 0;

type StorageReadResult = { ok: true; value: string | null } | { ok: false };

const normalizeAuthGeneration = (value: number): number => {
    if (!Number.isFinite(value) || value < 0) {
        return 0;
    }
    return Math.floor(value);
};

const parseAuthGeneration = (value: string | null): number => {
    if (!value) {
        return 0;
    }
    const parsed = Number.parseInt(value, 10);
    return normalizeAuthGeneration(parsed);
};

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
    getAuthGeneration(): number {
        const result = readStorageItem(AUTH_GENERATION_KEY);
        if (result.ok) {
            const stored = parseAuthGeneration(result.value);
            if (stored > memoryAuthGeneration) {
                memoryAuthGeneration = stored;
            }
        }
        return memoryAuthGeneration;
    },
    syncAuthGeneration(generation: number): number {
        const normalized = normalizeAuthGeneration(generation);
        const current = this.getAuthGeneration();
        const next = Math.max(current, normalized);
        memoryAuthGeneration = next;
        safeSetItem(AUTH_GENERATION_KEY, String(next));
        return next;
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
    clearTokens(syncedGeneration?: number): number {
        const current = this.getAuthGeneration();
        const next =
            typeof syncedGeneration === 'number' && Number.isFinite(syncedGeneration)
                ? Math.max(current, normalizeAuthGeneration(syncedGeneration))
                : current + 1;

        memoryAuthGeneration = next;
        memoryAccessToken = null;
        memoryRefreshToken = null;
        safeSetItem(AUTH_GENERATION_KEY, String(next));
        safeRemoveItem(ACCESS_TOKEN_KEY);
        safeRemoveItem(REFRESH_TOKEN_KEY);
        return next;
    },
    syncFromStorage(): void {
        const generation = readStorageItem(AUTH_GENERATION_KEY);
        if (generation.ok) {
            const stored = parseAuthGeneration(generation.value);
            if (stored > memoryAuthGeneration) {
                memoryAuthGeneration = stored;
            }
        }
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
