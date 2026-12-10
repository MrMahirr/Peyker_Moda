import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useRef,
    useState,
    type ReactNode,
} from 'react';
import axios from 'axios';
import api, { API_BASE_URL, runWithCrossTabRefreshLock } from '../lib/axios';
import { broadcastAuthLogout, broadcastTokensUpdated } from '../lib/authSync';
import { getRetryAfterSeconds } from '../lib/retryAfter';
import { AUTH_UNAUTHORIZED_EVENT, tokenStorage } from '../lib/tokenStorage';
import { resetTaxRateCache } from '../hooks/useTaxRate';

export type AuthErrorKind = 'connection' | 'rate-limit';

interface User {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: string;
    avatar?: string | null;
}

interface RawUserPayload {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role?: string;
    roleName?: string;
    avatar?: string | null;
}

interface AuthContextType {
    user: User | null;
    isAuthenticated: boolean;
    isLoading: boolean;
    isRetryingAuth: boolean;
    authError: string | null;
    authErrorKind: AuthErrorKind | null;
    retryAfterSeconds: number | null;
    retryAuth: () => Promise<void>;
    login: (credentials: Record<string, unknown>) => Promise<void>;
    logout: () => Promise<void>;
    updateUser: (partial: Partial<User>) => void;
}

const AUTH_ME_MAX_ATTEMPTS = 3;
const AUTH_ME_RETRY_BASE_DELAY_MS = 500;
const LOGOUT_LOCK_TIMEOUT_MS = 2_000;
const LOGOUT_TIMEOUT_MS = 5_000;
const AUTH_CONNECTION_ERROR_MESSAGE = 'Sunucuya ulaşılamıyor';
const AUTH_RATE_LIMIT_ERROR_MESSAGE =
    'Çok fazla deneme yapıldı, lütfen biraz sonra tekrar deneyin';

const normalizeUser = (raw: RawUserPayload): User => ({
    ...raw,
    role: raw.role || raw.roleName || '',
    avatar: raw.avatar ?? null,
});

const delay = (ms: number): Promise<void> =>
    new Promise((resolve) => {
        setTimeout(resolve, ms);
    });

const AUTH_RETRY_AFTER_HEADERS = [
    'retry-after',
    'retry-after-refresh-token',
    'retry-after-auth',
    'retry-after-default',
] as const;

type SessionCheckResult =
    | { status: 'ok'; user: User }
    | { status: 'unauthorized' }
    | { status: 'rate-limit'; retryAfterSeconds: number | null }
    | { status: 'connection-error' }
    | { status: 'aborted' };

const fetchCurrentUser = async (
    shouldAbort: () => boolean,
): Promise<SessionCheckResult> => {
    for (let attempt = 1; attempt <= AUTH_ME_MAX_ATTEMPTS; attempt += 1) {
        try {
            const response = await api.get('/auth/me');
            if (shouldAbort()) {
                return { status: 'aborted' };
            }

            const me = (response.data?.data || response.data) as RawUserPayload;
            return { status: 'ok', user: normalizeUser(me) };
        } catch (error) {
            if (shouldAbort()) {
                return { status: 'aborted' };
            }

            if (axios.isAxiosError(error) && error.response?.status === 401) {
                console.error('Session expired or invalid token');
                return { status: 'unauthorized' };
            }

            if (axios.isAxiosError(error) && error.response?.status === 429) {
                console.warn('Auth verification rate limited (429)');
                return {
                    status: 'rate-limit',
                    retryAfterSeconds: getRetryAfterSeconds(
                        error.response?.headers,
                        AUTH_RETRY_AFTER_HEADERS,
                    ),
                };
            }

            if (attempt < AUTH_ME_MAX_ATTEMPTS) {
                await delay(AUTH_ME_RETRY_BASE_DELAY_MS * 2 ** (attempt - 1));
                if (shouldAbort()) {
                    return { status: 'aborted' };
                }
                continue;
            }

            console.error('Failed to verify session:', error);
            return { status: 'connection-error' };
        }
    }

    return { status: 'connection-error' };
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
    const [user, setUser] = useState<User | null>(null);
    const [isLoading, setIsLoading] = useState(() =>
        Boolean(tokenStorage.getAccessToken() || tokenStorage.getRefreshToken()),
    );
    const [isRetryingAuth, setIsRetryingAuth] = useState(false);
    const [authError, setAuthError] = useState<string | null>(null);
    const [authErrorKind, setAuthErrorKind] = useState<AuthErrorKind | null>(null);
    const [retryAfterUntil, setRetryAfterUntil] = useState<number | null>(null);
    const [retryAfterSeconds, setRetryAfterSeconds] = useState<number | null>(null);
    const retryAfterUntilRef = useRef<number | null>(null);
    const authEpochRef = useRef(0);
    const isMountedRef = useRef(true);

    const clearAuthErrorState = useCallback(() => {
        retryAfterUntilRef.current = null;
        setAuthError(null);
        setAuthErrorKind(null);
        setRetryAfterUntil(null);
        setRetryAfterSeconds(null);
    }, []);

    useEffect(() => {
        if (retryAfterUntil === null) {
            return;
        }

        const intervalId = window.setInterval(() => {
            const remaining = Math.ceil((retryAfterUntil - Date.now()) / 1000);
            if (remaining <= 0) {
                retryAfterUntilRef.current = null;
                setRetryAfterUntil(null);
                setRetryAfterSeconds(null);
                window.clearInterval(intervalId);
                return;
            }
            setRetryAfterSeconds(remaining);
        }, 1000);

        return () => {
            window.clearInterval(intervalId);
        };
    }, [retryAfterUntil]);

    const applySessionResult = useCallback(
        (result: SessionCheckResult) => {
            if (result.status === 'aborted') {
                return;
            }

            if (result.status === 'ok') {
                setUser(result.user);
                clearAuthErrorState();
                setIsLoading(false);
                setIsRetryingAuth(false);
                return;
            }

            if (result.status === 'unauthorized') {
                if (tokenStorage.getAccessToken() || tokenStorage.getRefreshToken()) {
                    const generation = tokenStorage.clearTokens();
                    broadcastAuthLogout(generation);
                }
                setUser(null);
                clearAuthErrorState();
                setIsLoading(false);
                setIsRetryingAuth(false);
                return;
            }

            if (result.status === 'rate-limit') {
                const retryAfter = result.retryAfterSeconds;
                const until = retryAfter !== null ? Date.now() + retryAfter * 1000 : null;
                retryAfterUntilRef.current = until;
                setUser(null);
                setAuthError(AUTH_RATE_LIMIT_ERROR_MESSAGE);
                setAuthErrorKind('rate-limit');
                setRetryAfterUntil(until);
                setRetryAfterSeconds(retryAfter);
                setIsLoading(false);
                setIsRetryingAuth(false);
                return;
            }

            retryAfterUntilRef.current = null;
            setUser(null);
            setAuthError(AUTH_CONNECTION_ERROR_MESSAGE);
            setAuthErrorKind('connection');
            setRetryAfterUntil(null);
            setRetryAfterSeconds(null);
            setIsLoading(false);
            setIsRetryingAuth(false);
        },
        [clearAuthErrorState],
    );

    useEffect(() => {
        isMountedRef.current = true;
        if (tokenStorage.getAccessToken() || tokenStorage.getRefreshToken()) {
            const epoch = ++authEpochRef.current;
            void fetchCurrentUser(
                () => !isMountedRef.current || authEpochRef.current !== epoch,
            ).then((result) => {
                if (!isMountedRef.current || authEpochRef.current !== epoch) {
                    return;
                }
                applySessionResult(result);
            });
        }

        // Global 401 veya diğer sekmelerden gelen çıkış olaylarını yakala
        const handleUnauthorized = () => {
            authEpochRef.current += 1;
            console.warn('Unauthorized access detected, performing automatic logout...');
            if (tokenStorage.getAccessToken() || tokenStorage.getRefreshToken()) {
                tokenStorage.clearTokens();
            }
            setUser(null);
            clearAuthErrorState();
            setIsLoading(false);
            setIsRetryingAuth(false);
        };

        window.addEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized as EventListener);

        return () => {
            isMountedRef.current = false;
            window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized as EventListener);
        };
    }, [applySessionResult, clearAuthErrorState]);

    const retryAuth = useCallback(async () => {
        if (retryAfterUntilRef.current !== null && Date.now() < retryAfterUntilRef.current) {
            return;
        }

        if (!tokenStorage.getAccessToken() && !tokenStorage.getRefreshToken()) {
            setUser(null);
            clearAuthErrorState();
            setIsLoading(false);
            setIsRetryingAuth(false);
            return;
        }

        const epoch = ++authEpochRef.current;
        setIsRetryingAuth(true);

        const result = await fetchCurrentUser(
            () => !isMountedRef.current || authEpochRef.current !== epoch,
        );
        if (!isMountedRef.current || authEpochRef.current !== epoch) {
            return;
        }

        applySessionResult(result);
    }, [applySessionResult, clearAuthErrorState]);

    const login = useCallback(
        async (credentials: Record<string, unknown>) => {
            try {
                const res = await api.post('/auth/login', credentials);
                const data = res.data?.data || res.data;

                if (data.accessToken) {
                    authEpochRef.current += 1;
                    tokenStorage.setTokens(data.accessToken, data.refreshToken);
                    broadcastTokensUpdated(
                        data.accessToken,
                        data.refreshToken,
                        tokenStorage.getAuthGeneration(),
                    );
                    clearAuthErrorState();
                    setIsLoading(false);
                    setIsRetryingAuth(false);

                    if (data.user) {
                        setUser(normalizeUser(data.user as RawUserPayload));
                    } else {
                        const meRes = await api.get('/auth/me');
                        const me = (meRes.data?.data || meRes.data) as RawUserPayload;
                        setUser(normalizeUser(me));
                    }
                }
            } catch (error) {
                console.error('Login Error:', error);
                throw error;
            }
        },
        [clearAuthErrorState],
    );

    const logout = useCallback(async () => {
        authEpochRef.current += 1;

        const refreshToken = tokenStorage.getRefreshToken();
        const generation = tokenStorage.clearTokens();
        broadcastAuthLogout(generation);
        resetTaxRateCache();
        setUser(null);
        clearAuthErrorState();
        setIsLoading(false);
        setIsRetryingAuth(false);

        if (!refreshToken) {
            return;
        }

        try {
            await runWithCrossTabRefreshLock(
                () => Promise.resolve(),
                LOGOUT_LOCK_TIMEOUT_MS,
            );
        } catch {
            // Lock timed out or aborted — proceed with best-effort revocation
        }

        try {
            const headers: Record<string, string> = { 'Content-Type': 'application/json' };
            const basicAuthUser = import.meta.env.VITE_BASIC_AUTH_USER;
            const basicAuthPass = import.meta.env.VITE_BASIC_AUTH_PASS;
            const hasBasicAuth = Boolean(basicAuthUser && basicAuthPass);
            if (hasBasicAuth) {
                const basicAuth = `Basic ${btoa(`${basicAuthUser}:${basicAuthPass}`)}`;
                headers['X-Basic-Auth'] = basicAuth;
                headers.Authorization = basicAuth;
            }

            await fetch(`${API_BASE_URL.replace(/\/$/, '')}/auth/logout`, {
                method: 'POST',
                keepalive: true,
                credentials: hasBasicAuth ? 'include' : 'same-origin',
                headers,
                body: JSON.stringify({ refreshToken }),
                signal: AbortSignal.timeout(LOGOUT_TIMEOUT_MS),
            });
        } catch (error) {
            console.error('Logout request failed:', error);
        }
    }, [clearAuthErrorState]);

    const updateUser = useCallback((partial: Partial<User>) => {
        setUser((prev) => (prev ? { ...prev, ...partial } : prev));
    }, []);

    return (
        <AuthContext.Provider
            value={{
                user,
                isAuthenticated: !!user,
                isLoading,
                isRetryingAuth,
                authError,
                authErrorKind,
                retryAfterSeconds,
                retryAuth,
                login,
                logout,
                updateUser,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
