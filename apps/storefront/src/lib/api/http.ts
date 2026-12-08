import {
  emitAuthChange,
  ensureAuthCrossTabSync,
} from "@/lib/auth/authEvents";
import { normalizeCustomer } from "@/lib/auth/customer";
import {
  clearAccessToken,
  getAccessToken,
  getAccessTokenVersion,
  getSyncedSession,
  setAccessToken,
} from "@/lib/auth/tokenStore";
import { createApiErrorFromPayload } from "./apiError";
import { API_BASE_URL } from "./config";
import type { StoreCustomer } from "./types";

export { normalizeCustomer };

export const AUTH_CSRF_HEADER = "X-PM-Auth";
export const AUTH_CSRF_VALUE = "1";

const AUTH_REFRESH_LOCK_NAME = "pm-auth-refresh";
const LOCK_CONTENTION_THRESHOLD_MS = 10;

export interface AuthSessionResult {
  accessToken: string;
  customer: StoreCustomer;
}

export type RefreshSessionOutcome =
  | {
      status: "ok";
      session: AuthSessionResult;
    }
  | {
      status: "unauthorized";
      httpStatus: 401 | 403;
    }
  | {
      status: "transient-error";
      httpStatus?: number;
    };

export interface AuthFetchOptions extends RequestInit {
  /** Skip automatic 401 single-flight refresh & retry (e.g. for auth endpoints themselves). */
  skipAuthRefresh?: boolean;
  /** Include the X-PM-Auth CSRF header (enabled automatically for auth endpoints). */
  includeAuthCsrf?: boolean;
}

type SessionCustomerListener = (customer: StoreCustomer) => void;

const sessionCustomerListeners = new Set<SessionCustomerListener>();
let refreshInFlight: Promise<RefreshSessionOutcome> | null = null;

export function subscribeSessionCustomer(
  listener: SessionCustomerListener,
): () => void {
  sessionCustomerListeners.add(listener);
  return () => {
    sessionCustomerListeners.delete(listener);
  };
}

function notifySessionCustomer(customer: StoreCustomer): void {
  sessionCustomerListeners.forEach((listener) => {
    try {
      listener(customer);
    } catch {
      // Prevent subscriber errors from affecting auth refresh flow
    }
  });
}

export function expireAuthSession(): void {
  clearAccessToken();
  emitAuthChange("session-expired");
}

export async function safeParseJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export function unwrapApiData<T>(payload: unknown): T | undefined {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return payload as T | undefined;
  }

  const record = payload as Record<string, unknown>;
  if ("data" in record && record.data !== undefined) {
    return record.data as T;
  }

  return payload as T;
}

export function assertResponseOk(
  response: Response,
  payload: unknown,
  fallbackMessage: string,
): void {
  if (!response.ok) {
    throw createApiErrorFromPayload(response.status, payload, fallbackMessage);
  }
}

export async function parseJsonOrThrow<T>(
  response: Response,
  fallbackMessage: string,
): Promise<T> {
  const payload = await safeParseJson(response);
  assertResponseOk(response, payload, fallbackMessage);
  return payload as T;
}

export function parseAuthSessionPayload(
  payload: unknown,
): AuthSessionResult | null {
  const data = unwrapApiData<Record<string, unknown>>(payload);
  if (!data || typeof data !== "object") {
    return null;
  }

  const accessToken =
    typeof data.accessToken === "string" && data.accessToken.trim().length > 0
      ? data.accessToken
      : null;
  const rawCustomer = data.customer ?? data.user;

  if (!accessToken || !rawCustomer || typeof rawCustomer !== "object") {
    return null;
  }

  return {
    accessToken,
    customer: normalizeCustomer(rawCustomer),
  };
}

function getFreshSyncedSession(
  versionBeforeLock: number,
  tokenBeforeLock: string | null,
  startedAt: number,
): AuthSessionResult | null {
  const synced = getSyncedSession();
  if (!synced) {
    return null;
  }

  const isDifferentToken = synced.accessToken !== tokenBeforeLock;
  const isNewer =
    synced.version > versionBeforeLock || synced.updatedAt >= startedAt;

  if (!isDifferentToken || !isNewer) {
    return null;
  }

  return {
    accessToken: synced.accessToken,
    customer: synced.customer,
  };
}

function yieldMacrotask(): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, 0);
  });
}

async function withCrossTabRefreshLock(
  work: () => Promise<RefreshSessionOutcome>,
): Promise<RefreshSessionOutcome> {
  const lockManager =
    typeof navigator !== "undefined" &&
    "locks" in navigator &&
    navigator.locks &&
    typeof navigator.locks.request === "function"
      ? navigator.locks
      : null;

  if (!lockManager) {
    return work();
  }

  let workExecuted = false;
  try {
    const outcome = (await lockManager.request(
      AUTH_REFRESH_LOCK_NAME,
      async () => {
        workExecuted = true;
        return work();
      },
    )) as RefreshSessionOutcome;
    return outcome;
  } catch {
    if (workExecuted) {
      return { status: "transient-error" };
    }
    return work();
  }
}

async function performNetworkRefresh(): Promise<RefreshSessionOutcome> {
  try {
    const response = await fetch(`${API_BASE_URL}/store/auth/refresh`, {
      method: "POST",
      headers: {
        [AUTH_CSRF_HEADER]: AUTH_CSRF_VALUE,
      },
      credentials: "include",
      cache: "no-store",
    });

    if (response.status === 401 || response.status === 403) {
      return {
        status: "unauthorized",
        httpStatus: response.status,
      };
    }

    if (!response.ok) {
      return {
        status: "transient-error",
        httpStatus: response.status,
      };
    }

    const raw = await safeParseJson(response);
    const parsed = parseAuthSessionPayload(raw);
    if (!parsed) {
      return {
        status: "transient-error",
        httpStatus: response.status,
      };
    }

    const updatedAt = Date.now();
    setAccessToken(parsed.accessToken, {
      updatedAt,
      customer: parsed.customer,
    });
    notifySessionCustomer(parsed.customer);
    emitAuthChange("session-refreshed", {
      session: parsed,
      timestamp: updatedAt,
    });

    return {
      status: "ok",
      session: parsed,
    };
  } catch {
    return {
      status: "transient-error",
    };
  }
}

export async function refreshSessionWithOutcome(): Promise<RefreshSessionOutcome> {
  if (typeof window === "undefined") {
    return { status: "unauthorized", httpStatus: 401 };
  }

  if (refreshInFlight) {
    return refreshInFlight;
  }

  ensureAuthCrossTabSync();

  const tokenBeforeLock = getAccessToken();
  const versionBeforeLock = getAccessTokenVersion();
  const startedAt = Date.now();

  refreshInFlight = (async (): Promise<RefreshSessionOutcome> => {
    try {
      return await withCrossTabRefreshLock(async () => {
        const immediateSynced = getFreshSyncedSession(
          versionBeforeLock,
          tokenBeforeLock,
          startedAt,
        );
        if (immediateSynced) {
          notifySessionCustomer(immediateSynced.customer);
          return { status: "ok", session: immediateSynced };
        }

        // If this tab waited behind another tab holding the lock, allow one
        // event-loop turn so any queued BroadcastChannel update lands first.
        if (Date.now() - startedAt >= LOCK_CONTENTION_THRESHOLD_MS) {
          await yieldMacrotask();
          const delayedSynced = getFreshSyncedSession(
            versionBeforeLock,
            tokenBeforeLock,
            startedAt,
          );
          if (delayedSynced) {
            notifySessionCustomer(delayedSynced.customer);
            return { status: "ok", session: delayedSynced };
          }
        }

        return performNetworkRefresh();
      });
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

export async function refreshSessionSingleFlight(): Promise<AuthSessionResult | null> {
  const outcome = await refreshSessionWithOutcome();
  return outcome.status === "ok" ? outcome.session : null;
}

function buildRequestHeaders(
  initHeaders: HeadersInit | undefined,
  token: string | null,
  includeAuthCsrf: boolean,
): Headers {
  const headers = new Headers(initHeaders);

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  } else {
    headers.delete("Authorization");
  }

  if (includeAuthCsrf && !headers.has(AUTH_CSRF_HEADER)) {
    headers.set(AUTH_CSRF_HEADER, AUTH_CSRF_VALUE);
  }

  return headers;
}

export async function authFetch(
  input: RequestInfo | URL,
  options: AuthFetchOptions = {},
): Promise<Response> {
  const {
    skipAuthRefresh = false,
    includeAuthCsrf = false,
    headers: initHeaders,
    ...restInit
  } = options;

  // SSR / server-side safety: skip browser-only token refresh logic
  if (typeof window === "undefined") {
    const serverHeaders = new Headers(initHeaders);
    if (includeAuthCsrf && !serverHeaders.has(AUTH_CSRF_HEADER)) {
      serverHeaders.set(AUTH_CSRF_HEADER, AUTH_CSRF_VALUE);
    }
    return fetch(input, {
      ...restInit,
      headers: serverHeaders,
    });
  }

  let waitedRefreshOutcome: RefreshSessionOutcome | null = null;
  if (!skipAuthRefresh && !getAccessToken() && refreshInFlight !== null) {
    waitedRefreshOutcome = await refreshInFlight;
  }

  const tokenUsed = getAccessToken();
  const response = await fetch(input, {
    ...restInit,
    headers: buildRequestHeaders(initHeaders, tokenUsed, includeAuthCsrf),
    credentials: "include",
  });

  if (response.status !== 401 || skipAuthRefresh || restInit.signal?.aborted) {
    return response;
  }

  // If another concurrent request or tab already rotated to a newer access token, retry once with it.
  const latestToken = getAccessToken();
  if (latestToken && latestToken !== tokenUsed) {
    const retryResponse = await fetch(input, {
      ...restInit,
      headers: buildRequestHeaders(initHeaders, latestToken, includeAuthCsrf),
      credentials: "include",
    });
    if (retryResponse.status === 401) {
      expireAuthSession();
    }
    return retryResponse;
  }

  // If we had no token and already waited for an in-flight refresh that did not yield a token,
  // avoid triggering a redundant refresh immediately.
  if (!tokenUsed && waitedRefreshOutcome) {
    if (waitedRefreshOutcome.status === "unauthorized") {
      expireAuthSession();
    }
    return response;
  }

  const refreshOutcome = await refreshSessionWithOutcome();
  if (refreshOutcome.status !== "ok") {
    if (refreshOutcome.status === "unauthorized") {
      expireAuthSession();
    }
    return response;
  }

  if (restInit.signal?.aborted) {
    return response;
  }

  const retryResponse = await fetch(input, {
    ...restInit,
    headers: buildRequestHeaders(
      initHeaders,
      refreshOutcome.session.accessToken,
      includeAuthCsrf,
    ),
    credentials: "include",
  });

  if (retryResponse.status === 401) {
    expireAuthSession();
  }

  return retryResponse;
}
