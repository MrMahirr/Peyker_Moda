import type { StoreCustomer } from "@/lib/api/types";
import { normalizeCustomer } from "./customer";
import { applyRemoteAccessToken, clearAccessToken } from "./tokenStore";

export type AuthChangeEventType =
  | "login"
  | "logout"
  | "session-expired"
  | "session-refreshed";

export interface AuthBroadcastSession {
  accessToken: string;
  customer: StoreCustomer;
}

export interface AuthChangeEventMeta {
  source: "local" | "remote";
  session?: AuthBroadcastSession;
  timestamp: number;
}

export interface EmitAuthChangeOptions {
  session?: AuthBroadcastSession;
  timestamp?: number;
}

export type AuthChangeListener = (
  type: AuthChangeEventType,
  meta: AuthChangeEventMeta,
) => void;

const AUTH_BROADCAST_CHANNEL = "pm-auth";
const AUTH_SYNC_STORAGE_KEY = "pm-auth-sync";

interface CrossTabAuthPayload {
  type: AuthChangeEventType;
  timestamp: number;
  nonce: string;
  session?: AuthBroadcastSession;
}

interface StorageFallbackAuthPayload {
  type: AuthChangeEventType;
  timestamp: number;
  nonce: string;
}

const listeners = new Set<AuthChangeListener>();
let channel: BroadcastChannel | null = null;
let transportInitialized = false;

function isAuthChangeEventType(value: unknown): value is AuthChangeEventType {
  return (
    value === "login" ||
    value === "logout" ||
    value === "session-expired" ||
    value === "session-refreshed"
  );
}

function parseBroadcastSession(value: unknown): AuthBroadcastSession | undefined {
  if (!value || typeof value !== "object") {
    return undefined;
  }

  const record = value as Record<string, unknown>;
  const accessToken =
    typeof record.accessToken === "string" &&
    record.accessToken.trim().length > 0
      ? record.accessToken.trim()
      : null;

  if (!accessToken || !record.customer || typeof record.customer !== "object") {
    return undefined;
  }

  return {
    accessToken,
    customer: normalizeCustomer(record.customer),
  };
}

function notifyListeners(
  type: AuthChangeEventType,
  meta: AuthChangeEventMeta,
): void {
  listeners.forEach((listener) => {
    try {
      listener(type, meta);
    } catch {
      // Prevent one failing subscriber from blocking others
    }
  });
}

function handleChannelMessage(event: MessageEvent<unknown>): void {
  const payload = event.data as Partial<CrossTabAuthPayload> | null;
  if (!payload || !isAuthChangeEventType(payload.type)) {
    return;
  }

  const timestamp =
    typeof payload.timestamp === "number" && Number.isFinite(payload.timestamp)
      ? payload.timestamp
      : Date.now();
  const session = parseBroadcastSession(payload.session);

  if (payload.type === "logout" || payload.type === "session-expired") {
    clearAccessToken();
  } else if (
    (payload.type === "login" || payload.type === "session-refreshed") &&
    session
  ) {
    const applied = applyRemoteAccessToken(
      session.accessToken,
      session.customer,
      timestamp,
    );
    if (!applied) {
      return;
    }
  }

  notifyListeners(payload.type, {
    source: "remote",
    session,
    timestamp,
  });
}

function handleStorageEvent(event: StorageEvent): void {
  if (event.key !== AUTH_SYNC_STORAGE_KEY || !event.newValue) return;
  try {
    const parsed = JSON.parse(
      event.newValue,
    ) as Partial<StorageFallbackAuthPayload>;
    if (!isAuthChangeEventType(parsed.type)) {
      return;
    }

    const timestamp =
      typeof parsed.timestamp === "number" && Number.isFinite(parsed.timestamp)
        ? parsed.timestamp
        : Date.now();

    if (parsed.type === "logout" || parsed.type === "session-expired") {
      clearAccessToken();
    }

    notifyListeners(parsed.type, {
      source: "remote",
      timestamp,
    });
  } catch {
    // Ignore malformed cross-tab sync payloads
  }
}

function ensureCrossTabTransport(): void {
  if (transportInitialized || typeof window === "undefined") return;
  transportInitialized = true;

  if (typeof BroadcastChannel !== "undefined") {
    try {
      channel = new BroadcastChannel(AUTH_BROADCAST_CHANNEL);
      channel.addEventListener("message", handleChannelMessage);
      return;
    } catch {
      channel = null;
    }
  }

  window.addEventListener("storage", handleStorageEvent);
}

export function ensureAuthCrossTabSync(): void {
  ensureCrossTabTransport();
}

function broadcastCrossTab(
  type: AuthChangeEventType,
  timestamp: number,
  session?: AuthBroadcastSession,
): void {
  if (typeof window === "undefined") return;
  ensureCrossTabTransport();

  const nonce = Math.random().toString(36).slice(2);

  if (channel) {
    const payload: CrossTabAuthPayload = {
      type,
      timestamp,
      nonce,
      ...(session ? { session } : {}),
    };

    try {
      channel.postMessage(payload);
    } catch {
      // Ignore BroadcastChannel post errors
    }
    return;
  }

  // Never persist access tokens or customer PII in localStorage fallback.
  const fallbackPayload: StorageFallbackAuthPayload = {
    type,
    timestamp,
    nonce,
  };

  try {
    window.localStorage.setItem(
      AUTH_SYNC_STORAGE_KEY,
      JSON.stringify(fallbackPayload),
    );
    window.localStorage.removeItem(AUTH_SYNC_STORAGE_KEY);
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function emitAuthChange(
  type: AuthChangeEventType,
  options?: EmitAuthChangeOptions,
): void {
  if (typeof window === "undefined") return;

  const timestamp =
    typeof options?.timestamp === "number" && Number.isFinite(options.timestamp)
      ? options.timestamp
      : Date.now();

  notifyListeners(type, {
    source: "local",
    session: options?.session,
    timestamp,
  });
  broadcastCrossTab(type, timestamp, options?.session);
}

export function subscribeAuthChange(listener: AuthChangeListener): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  ensureCrossTabTransport();
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}
