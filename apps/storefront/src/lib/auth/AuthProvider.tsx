"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  authService,
  type RegisterPayload,
} from "@/lib/api/authService";
import {
  refreshSessionWithOutcome,
  subscribeSessionCustomer,
  type RefreshSessionOutcome,
} from "@/lib/api/http";
import type { StoreCustomer } from "@/lib/api/types";
import {
  emitAuthChange,
  subscribeAuthChange,
} from "@/lib/auth/authEvents";
import {
  cleanupLegacyAuthStorage,
  clearAccessToken,
  getAccessToken,
  setAccessToken,
} from "@/lib/auth/tokenStore";
import { clearCartStorage } from "@/lib/cart/storage";
import { clearAllPaymentSessionTokens } from "@/lib/payment/paymentSession";

export type CustomerAuthStatus = "loading" | "authenticated" | "anonymous";

const BOOTSTRAP_RETRY_DELAYS_MS = [500, 1500] as const;

function delayWithSignal(ms: number, signal?: AbortSignal): Promise<boolean> {
  if (signal?.aborted) {
    return Promise.resolve(false);
  }

  return new Promise<boolean>((resolve) => {
    const onAbort = () => {
      window.clearTimeout(timerId);
      resolve(false);
    };

    const timerId = window.setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve(true);
    }, ms);

    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export interface AuthContextValue {
  status: CustomerAuthStatus;
  customer: StoreCustomer | null;
  connectionError: boolean;
  isRetryingSession: boolean;
  retrySessionCheck: () => Promise<void>;
  login: (email: string, password: string) => Promise<StoreCustomer>;
  register: (payload: RegisterPayload) => Promise<StoreCustomer>;
  loginWithGoogle: (idToken: string) => Promise<StoreCustomer>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  refreshCustomer: () => Promise<StoreCustomer | null>;
  updateCustomer: (nextCustomer: StoreCustomer) => void;
  clearAfterAccountDeletion: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<CustomerAuthStatus>("loading");
  const [customer, setCustomer] = useState<StoreCustomer | null>(null);
  const [connectionError, setConnectionError] = useState(false);
  const [isRetryingSession, setIsRetryingSession] = useState(false);

  const isMountedRef = useRef(true);
  const retryInFlightRef = useRef<Promise<void> | null>(null);

  const applyRefreshOutcome = useCallback(
    (outcome: RefreshSessionOutcome): boolean => {
      if (outcome.status === "ok") {
        setCustomer(outcome.session.customer);
        setStatus("authenticated");
        setConnectionError(false);
        return true;
      }

      if (outcome.status === "unauthorized") {
        clearAccessToken();
        setCustomer(null);
        setStatus("anonymous");
        setConnectionError(false);
        return true;
      }

      return false;
    },
    [],
  );

  useEffect(() => {
    isMountedRef.current = true;
    const controller = new AbortController();

    cleanupLegacyAuthStorage();

    const bootstrapSession = async () => {
      const firstOutcome = await refreshSessionWithOutcome();
      if (controller.signal.aborted) return;

      if (applyRefreshOutcome(firstOutcome)) {
        return;
      }

      for (const delayMs of BOOTSTRAP_RETRY_DELAYS_MS) {
        const completed = await delayWithSignal(delayMs, controller.signal);
        if (!completed || controller.signal.aborted) return;

        // If another tab or local login established a session while backing off, stop retrying.
        if (getAccessToken()) {
          setConnectionError(false);
          return;
        }

        const retryOutcome = await refreshSessionWithOutcome();
        if (controller.signal.aborted) return;

        if (applyRefreshOutcome(retryOutcome)) {
          return;
        }
      }

      // Transient error persisted after backoff retries:
      // Preserve current auth status (never downgrade to anonymous) and flag connection error.
      if (!getAccessToken()) {
        setConnectionError(true);
      }
    };

    void bootstrapSession();

    const unsubscribeCustomer = subscribeSessionCustomer((nextCustomer) => {
      if (controller.signal.aborted) return;
      setCustomer(nextCustomer);
      setStatus("authenticated");
      setConnectionError(false);
    });

    const unsubscribeAuth = subscribeAuthChange((eventType, meta) => {
      if (controller.signal.aborted) return;

      if (eventType === "logout" || eventType === "session-expired") {
        clearAccessToken();
        if (eventType === "logout") {
          clearAllPaymentSessionTokens();
        }
        setCustomer(null);
        setStatus("anonymous");
        setConnectionError(false);
        return;
      }

      if (
        (eventType === "login" || eventType === "session-refreshed") &&
        meta.source === "remote" &&
        meta.session
      ) {
        setCustomer(meta.session.customer);
        setStatus("authenticated");
        setConnectionError(false);
      }
    });

    return () => {
      isMountedRef.current = false;
      controller.abort();
      unsubscribeCustomer();
      unsubscribeAuth();
    };
  }, [applyRefreshOutcome]);

  const retrySessionCheck = useCallback(async (): Promise<void> => {
    if (retryInFlightRef.current) {
      return retryInFlightRef.current;
    }

    const run = (async () => {
      setIsRetryingSession(true);
      try {
        const outcome = await refreshSessionWithOutcome();
        if (!isMountedRef.current) return;

        if (!applyRefreshOutcome(outcome) && !getAccessToken()) {
          setConnectionError(true);
        }
      } finally {
        if (isMountedRef.current) {
          setIsRetryingSession(false);
        }
        retryInFlightRef.current = null;
      }
    })();

    retryInFlightRef.current = run;
    return run;
  }, [applyRefreshOutcome]);

  const applyAuthenticatedSession = useCallback(
    (accessToken: string, nextCustomer: StoreCustomer) => {
      const updatedAt = Date.now();
      setAccessToken(accessToken, {
        updatedAt,
        customer: nextCustomer,
      });
      setCustomer(nextCustomer);
      setStatus("authenticated");
      setConnectionError(false);
      emitAuthChange("login", {
        session: {
          accessToken,
          customer: nextCustomer,
        },
        timestamp: updatedAt,
      });
    },
    [],
  );

  const finalizeDeliberateLogout = useCallback(() => {
    clearAccessToken();
    clearAllPaymentSessionTokens();
    setCustomer(null);
    setStatus("anonymous");
    setConnectionError(false);
    clearCartStorage();
    emitAuthChange("logout");
  }, []);

  const login = useCallback(
    async (email: string, password: string): Promise<StoreCustomer> => {
      const result = await authService.login(email, password);
      applyAuthenticatedSession(result.accessToken, result.customer);
      return result.customer;
    },
    [applyAuthenticatedSession],
  );

  const register = useCallback(
    async (payload: RegisterPayload): Promise<StoreCustomer> => {
      const result = await authService.register(payload);
      applyAuthenticatedSession(result.accessToken, result.customer);
      return result.customer;
    },
    [applyAuthenticatedSession],
  );

  const loginWithGoogle = useCallback(
    async (idToken: string): Promise<StoreCustomer> => {
      const result = await authService.loginGoogle(idToken);
      applyAuthenticatedSession(result.accessToken, result.customer);
      return result.customer;
    },
    [applyAuthenticatedSession],
  );

  const logout = useCallback(async (): Promise<void> => {
    try {
      await authService.logout();
    } catch {
      // Logout is idempotent locally even if network fails
    } finally {
      finalizeDeliberateLogout();
    }
  }, [finalizeDeliberateLogout]);

  const logoutAll = useCallback(async (): Promise<void> => {
    await authService.logoutAll();
    finalizeDeliberateLogout();
  }, [finalizeDeliberateLogout]);

  const refreshCustomer = useCallback(async (): Promise<StoreCustomer | null> => {
    const current = await authService.getCurrentUser();
    if (current) {
      setCustomer(current);
      setStatus("authenticated");
      setConnectionError(false);
      return current;
    }
    return null;
  }, []);

  const updateCustomer = useCallback((nextCustomer: StoreCustomer) => {
    setCustomer(nextCustomer);
    setStatus("authenticated");
    setConnectionError(false);
  }, []);

  const clearAfterAccountDeletion = useCallback(() => {
    finalizeDeliberateLogout();
  }, [finalizeDeliberateLogout]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      customer,
      connectionError,
      isRetryingSession,
      retrySessionCheck,
      login,
      register,
      loginWithGoogle,
      logout,
      logoutAll,
      refreshCustomer,
      updateCustomer,
      clearAfterAccountDeletion,
    }),
    [
      clearAfterAccountDeletion,
      connectionError,
      customer,
      isRetryingSession,
      login,
      loginWithGoogle,
      logout,
      logoutAll,
      refreshCustomer,
      register,
      retrySessionCheck,
      status,
      updateCustomer,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}
