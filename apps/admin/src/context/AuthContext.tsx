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
import api, { refreshClient } from '../lib/axios';
import { broadcastAuthLogout, broadcastTokensUpdated } from '../lib/authSync';
import { AUTH_UNAUTHORIZED_EVENT, tokenStorage } from '../lib/tokenStorage';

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
    retryAuth: () => Promise<void>;
    login: (credentials: Record<string, unknown>) => Promise<void>;
    logout: () => Promise<void>;
    updateUser: (partial: Partial<User>) => void;
}

const AUTH_ME_MAX_ATTEMPTS = 3;
const AUTH_ME_RETRY_BASE_DELAY_MS = 500;
const LOGOUT_TIMEOUT_MS = 5_000;
const AUTH_CONNECTION_ERROR_MESSAGE = 'Sunucuya ulaşılamıyor';

const normalizeUser = (raw: RawUserPayload): User => ({
    ...raw,
    role: raw.role || raw.roleName || '',
    avatar: raw.avatar ?? null,
});

const delay = (ms: number): Promise<void> =>
    new Promise((resolve) => {
        setTimeout(resolve, ms);
    });

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
    const [user, setUser] = useState<User | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isRetryingAuth, setIsRetryingAuth] = useState(false);
    const [authError, setAuthError] = useState<string | null>(null);
    const authEpochRef = useRef(0);
    const isMountedRef = useRef(true);

    const verifySession = useCallback(async (isManualRetry: boolean) => {
        const epoch = ++authEpochRef.current;

        if (!tokenStorage.getAccessToken() && !tokenStorage.getRefreshToken()) {
            setUser(null);
            setAuthError(null);
            setIsLoading(false);
            setIsRetryingAuth(false);
            return;
        }

        if (isManualRetry) {
            setIsRetryingAuth(true);
        }

        for (let attempt = 1; attempt <= AUTH_ME_MAX_ATTEMPTS; attempt += 1) {
            try {
                const response = await api.get('/auth/me');
                if (!isMountedRef.current || authEpochRef.current !== epoch) {
                    return;
                }

                const me = (response.data?.data || response.data) as RawUserPayload;
                setUser(normalizeUser(me));
                setAuthError(null);
                setIsLoading(false);
                setIsRetryingAuth(false);
                return;
            } catch (error) {
                if (!isMountedRef.current || authEpochRef.current !== epoch) {
                    return;
                }

                if (axios.isAxiosError(error) && error.response?.status === 401) {
                    console.error('Session expired or invalid token');
                    tokenStorage.clearTokens();
                    setUser(null);
                    setAuthError(null);
                    setIsLoading(false);
                    setIsRetryingAuth(false);
                    return;
                }

                if (attempt < AUTH_ME_MAX_ATTEMPTS) {
                    await delay(AUTH_ME_RETRY_BASE_DELAY_MS * 2 ** (attempt - 1));
                    if (!isMountedRef.current || authEpochRef.current !== epoch) {
                        return;
                    }
                    continue;
                }

                console.error('Failed to verify session:', error);
                setUser(null);
                setAuthError(AUTH_CONNECTION_ERROR_MESSAGE);
                setIsLoading(false);
                setIsRetryingAuth(false);
            }
        }
    }, []);

    useEffect(() => {
        isMountedRef.current = true;
        void verifySession(false);

        // Global 401 veya diğer sekmelerden gelen çıkış olaylarını yakala
        const handleUnauthorized = () => {
            authEpochRef.current += 1;
            console.warn('Unauthorized access detected, performing automatic logout...');
            tokenStorage.clearTokens();
            setUser(null);
            setAuthError(null);
            setIsLoading(false);
            setIsRetryingAuth(false);
        };

        window.addEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized as EventListener);

        return () => {
            isMountedRef.current = false;
            window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized as EventListener);
        };
    }, [verifySession]);

    const retryAuth = useCallback(async () => {
        await verifySession(true);
    }, [verifySession]);

    const login = useCallback(async (credentials: Record<string, unknown>) => {
        try {
            const res = await api.post('/auth/login', credentials);
            const data = res.data?.data || res.data;

            if (data.accessToken) {
                authEpochRef.current += 1;
                tokenStorage.setTokens(data.accessToken, data.refreshToken);
                broadcastTokensUpdated(data.accessToken, data.refreshToken);
                setAuthError(null);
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
    }, []);

    const logout = useCallback(async () => {
        const epoch = ++authEpochRef.current;
        const refreshToken = tokenStorage.getRefreshToken();

        try {
            if (refreshToken) {
                await refreshClient.post(
                    '/auth/logout',
                    { refreshToken },
                    { timeout: LOGOUT_TIMEOUT_MS },
                );
            }
        } catch (error) {
            console.error('Logout request failed:', error);
        } finally {
            if (authEpochRef.current === epoch) {
                tokenStorage.clearTokens();
                broadcastAuthLogout();
                setUser(null);
                setAuthError(null);
                setIsLoading(false);
                setIsRetryingAuth(false);
            }
        }
    }, []);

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
