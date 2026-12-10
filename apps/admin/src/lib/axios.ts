import axios, { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import {
    broadcastAuthLogout,
    broadcastTokensUpdated,
    dispatchLocalUnauthorized,
    waitForCrossTabTokenUpdate,
} from './authSync';
import { tokenStorage } from './tokenStorage';

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
    _retry?: boolean;
}

interface RefreshTokenResponse {
    accessToken?: string;
    refreshToken?: string;
    expiresIn?: number;
    data?: {
        accessToken?: string;
        refreshToken?: string;
        expiresIn?: number;
    };
}

interface QueuedRequest {
    resolve: (token: string) => void;
    reject: (error: unknown) => void;
}

export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';
const AUTH_EXCLUDED_PATHS = ['/auth/login', '/auth/refresh', '/auth/logout'];
const AUTH_REFRESH_LOCK_NAME = 'auth-refresh';
const REFRESH_TIMEOUT_MS = 12_000;
const REVOKE_TIMEOUT_MS = 5_000;
const LOCK_TIMEOUT_MS = 15_000;
const PRE_REFRESH_SYNC_WAIT_MS = 50;
const TERMINAL_401_SYNC_WAIT_MS = 300;
const TERMINAL_REFRESH_ERROR_STATUSES = new Set([400, 401, 403]);

const applyBasicAuthConfig = (config: InternalAxiosRequestConfig): InternalAxiosRequestConfig => {
    // Staging ortamı için HTTP Basic Authentication desteği
    const basicAuthUser = import.meta.env.VITE_BASIC_AUTH_USER;
    const basicAuthPass = import.meta.env.VITE_BASIC_AUTH_PASS;

    if (basicAuthUser && basicAuthPass) {
        const basicAuthToken = btoa(`${basicAuthUser}:${basicAuthPass}`);
        config.headers['X-Basic-Auth'] = `Basic ${basicAuthToken}`;
        // XMLHttpRequest ile otomatik basic auth için
        config.withCredentials = true;
        config.auth = {
            username: basicAuthUser,
            password: basicAuthPass,
        };
    }

    return config;
};

const isAuthExcludedRequest = (url?: string): boolean => {
    if (!url) {
        return false;
    }

    const normalizedPath = url.split('?')[0].replace(/\/+$/, '');
    return AUTH_EXCLUDED_PATHS.some(
        (path) =>
            normalizedPath === path ||
            normalizedPath.endsWith(path) ||
            normalizedPath === path.slice(1)
    );
};

const getBearerTokenFromConfig = (config: InternalAxiosRequestConfig): string | null => {
    const authHeader = AxiosHeaders.from(config.headers).get('Authorization');

    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
        return authHeader.slice(7);
    }

    return null;
};

const setBearerTokenOnConfig = (config: InternalAxiosRequestConfig, token: string): void => {
    const headers = AxiosHeaders.from(config.headers);
    headers.set('Authorization', `Bearer ${token}`);
    config.headers = headers;
};

const dispatchUnauthorized = (broadcast = true): void => {
    const generation = tokenStorage.clearTokens();
    if (broadcast) {
        broadcastAuthLogout(generation);
    }
    dispatchLocalUnauthorized();
};

const isTerminalRefreshError = (error: unknown): boolean => {
    if (!axios.isAxiosError(error)) {
        return false;
    }

    const status = error.response?.status;
    return typeof status === 'number' && TERMINAL_REFRESH_ERROR_STATUSES.has(status);
};

export const runWithCrossTabRefreshLock = async <T>(
    task: () => Promise<T>,
    timeoutMs: number = LOCK_TIMEOUT_MS,
): Promise<T> => {
    if (typeof navigator !== 'undefined' && typeof navigator.locks?.request === 'function') {
        if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
            return await navigator.locks.request(
                AUTH_REFRESH_LOCK_NAME,
                { signal: AbortSignal.timeout(timeoutMs) },
                () => task(),
            );
        }

        return await navigator.locks.request(AUTH_REFRESH_LOCK_NAME, () => task());
    }

    return task();
};

const revokeRefreshTokenBestEffort = async (refreshToken: string): Promise<void> => {
    try {
        await refreshClient.post(
            '/auth/logout',
            { refreshToken },
            { timeout: REVOKE_TIMEOUT_MS },
        );
    } catch {
        // Best-effort revocation after a concurrent logout
    }
};

const getRotatedAccessToken = (previousRefreshToken: string): string | null => {
    const latestRefreshToken = tokenStorage.getRefreshToken();
    const latestAccessToken = tokenStorage.getAccessToken();

    if (
        latestRefreshToken &&
        latestRefreshToken !== previousRefreshToken &&
        latestAccessToken
    ) {
        return latestAccessToken;
    }

    return null;
};

const api = axios.create({
    baseURL: API_BASE_URL,
    headers: {
        'Content-Type': 'application/json',
    },
});

export const refreshClient = axios.create({
    baseURL: API_BASE_URL,
    timeout: REFRESH_TIMEOUT_MS,
    headers: {
        'Content-Type': 'application/json',
    },
});

refreshClient.interceptors.request.use(
    (config) => applyBasicAuthConfig(config),
    (error) => Promise.reject(error)
);

api.interceptors.request.use(
    (config) => {
        const token = tokenStorage.getAccessToken();
        if (token) {
            setBearerTokenOnConfig(config, token);
        }

        return applyBasicAuthConfig(config);
    },
    (error) => Promise.reject(error)
);

let isRefreshing = false;
let failedQueue: QueuedRequest[] = [];

const processQueue = (error: unknown, token: string | null = null): void => {
    const pending = failedQueue;
    failedQueue = [];

    pending.forEach(({ resolve, reject }) => {
        if (error || !token) {
            reject(error);
        } else {
            resolve(token);
        }
    });
};

const refreshAccessToken = async (
    initialRefreshToken: string,
    originalError: AxiosError,
): Promise<string> => {
    const initialGeneration = tokenStorage.getAuthGeneration();

    try {
        return await runWithCrossTabRefreshLock(async () => {
            if (tokenStorage.getAuthGeneration() !== initialGeneration) {
                throw originalError;
            }

            const rotatedAccessToken = await waitForCrossTabTokenUpdate(
                () => getRotatedAccessToken(initialRefreshToken),
                PRE_REFRESH_SYNC_WAIT_MS,
            );
            if (tokenStorage.getAuthGeneration() !== initialGeneration) {
                throw originalError;
            }
            if (rotatedAccessToken) {
                return rotatedAccessToken;
            }

            const currentRefreshToken = tokenStorage.getRefreshToken();
            if (!currentRefreshToken) {
                if (tokenStorage.getAuthGeneration() === initialGeneration) {
                    dispatchUnauthorized(false);
                }
                throw originalError;
            }

            const generationBeforeRefresh = tokenStorage.getAuthGeneration();

            try {
                const response = await refreshClient.post<RefreshTokenResponse>('/auth/refresh', {
                    refreshToken: currentRefreshToken,
                });
                const payload = response.data?.data ?? response.data;
                const newAccessToken = payload?.accessToken;
                const newRefreshToken = payload?.refreshToken;

                if (tokenStorage.getAuthGeneration() !== generationBeforeRefresh) {
                    if (newRefreshToken) {
                        void revokeRefreshTokenBestEffort(newRefreshToken);
                    }
                    throw originalError;
                }

                if (!newAccessToken) {
                    throw new Error('Refresh response did not include an access token');
                }

                tokenStorage.setTokens(newAccessToken, newRefreshToken);
                broadcastTokensUpdated(
                    newAccessToken,
                    newRefreshToken,
                    generationBeforeRefresh,
                );
                return newAccessToken;
            } catch (refreshError) {
                if (tokenStorage.getAuthGeneration() !== generationBeforeRefresh) {
                    throw originalError;
                }

                const checkRecoveredToken = () =>
                    getRotatedAccessToken(currentRefreshToken) ??
                    getRotatedAccessToken(initialRefreshToken);

                const recoveredAccessToken = checkRecoveredToken();
                if (recoveredAccessToken) {
                    return recoveredAccessToken;
                }

                if (isTerminalRefreshError(refreshError)) {
                    const lateRotatedAccessToken = await waitForCrossTabTokenUpdate(
                        checkRecoveredToken,
                        TERMINAL_401_SYNC_WAIT_MS,
                    );
                    if (tokenStorage.getAuthGeneration() !== generationBeforeRefresh) {
                        throw originalError;
                    }
                    if (lateRotatedAccessToken) {
                        return lateRotatedAccessToken;
                    }

                    dispatchUnauthorized(true);
                }

                throw refreshError;
            }
        });
    } catch (lockError) {
        if (tokenStorage.getAuthGeneration() !== initialGeneration) {
            throw originalError;
        }

        const recoveredAccessToken = getRotatedAccessToken(initialRefreshToken);
        if (recoveredAccessToken) {
            return recoveredAccessToken;
        }

        throw lockError;
    }
};

api.interceptors.response.use(
    (response) => response,
    async (error: AxiosError) => {
        const originalRequest = error.config as RetryableRequestConfig | undefined;

        if (
            error.response?.status !== 401 ||
            !originalRequest ||
            originalRequest._retry ||
            isAuthExcludedRequest(originalRequest.url)
        ) {
            return Promise.reject(error);
        }

        const currentAccessToken = tokenStorage.getAccessToken();
        const failedToken = getBearerTokenFromConfig(originalRequest);
        if (!isRefreshing && currentAccessToken && failedToken && currentAccessToken !== failedToken) {
            originalRequest._retry = true;
            setBearerTokenOnConfig(originalRequest, currentAccessToken);
            return api(originalRequest);
        }

        if (isRefreshing) {
            originalRequest._retry = true;
            return new Promise<string>((resolve, reject) => {
                failedQueue.push({ resolve, reject });
            }).then((newToken) => {
                setBearerTokenOnConfig(originalRequest, newToken);
                return api(originalRequest);
            });
        }

        originalRequest._retry = true;
        const refreshToken = tokenStorage.getRefreshToken();

        if (!refreshToken) {
            dispatchUnauthorized();
            return Promise.reject(error);
        }

        isRefreshing = true;

        let newAccessToken: string | null = null;
        let caughtError: unknown = null;

        try {
            newAccessToken = await refreshAccessToken(refreshToken, error);
        } catch (refreshError) {
            caughtError = refreshError;
        } finally {
            isRefreshing = false;
        }

        if (caughtError || !newAccessToken) {
            const rejectionError = caughtError ?? error;
            processQueue(rejectionError, null);
            return Promise.reject(rejectionError);
        }

        processQueue(null, newAccessToken);
        setBearerTokenOnConfig(originalRequest, newAccessToken);
        return api(originalRequest);
    }
);

export default api;
