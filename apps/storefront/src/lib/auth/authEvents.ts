export type AuthChangeEventType = "login" | "logout" | "session-expired";

const AUTH_CHANGE_CUSTOM_EVENT = "peyker:auth-change";
const AUTH_SYNC_STORAGE_KEY = "peyker-auth-sync";
const ACCESS_TOKEN_STORAGE_KEY = "accessToken";

interface AuthChangeDetail {
  type: AuthChangeEventType;
}

function isAuthChangeEventType(value: unknown): value is AuthChangeEventType {
  return (
    value === "login" || value === "logout" || value === "session-expired"
  );
}

export function emitAuthChange(type: AuthChangeEventType): void {
  if (typeof window === "undefined") return;

  try {
    window.dispatchEvent(
      new CustomEvent<AuthChangeDetail>(AUTH_CHANGE_CUSTOM_EVENT, {
        detail: { type },
      }),
    );
  } catch {
    // Ignore event dispatch failures in restricted environments
  }

  try {
    window.localStorage.setItem(
      AUTH_SYNC_STORAGE_KEY,
      JSON.stringify({ type, timestamp: Date.now() }),
    );
  } catch {
    // Ignore storage write errors (e.g. private browsing quota)
  }
}

export function subscribeAuthChange(
  listener: (type: AuthChangeEventType) => void,
): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const handleCustomEvent = (event: Event) => {
    const detail = (event as CustomEvent<AuthChangeDetail>).detail;
    if (isAuthChangeEventType(detail?.type)) {
      listener(detail.type);
    }
  };

  const handleStorageEvent = (event: StorageEvent) => {
    if (event.key === AUTH_SYNC_STORAGE_KEY && event.newValue) {
      try {
        const parsed = JSON.parse(event.newValue) as { type?: unknown };
        if (isAuthChangeEventType(parsed.type)) {
          listener(parsed.type);
        }
      } catch {
        // Ignore malformed cross-tab sync payloads
      }
      return;
    }

    if (event.key === ACCESS_TOKEN_STORAGE_KEY) {
      if (!event.newValue && event.oldValue) {
        listener("session-expired");
      } else if (event.newValue && !event.oldValue) {
        listener("login");
      }
    }
  };

  window.addEventListener(AUTH_CHANGE_CUSTOM_EVENT, handleCustomEvent);
  window.addEventListener("storage", handleStorageEvent);

  return () => {
    window.removeEventListener(AUTH_CHANGE_CUSTOM_EVENT, handleCustomEvent);
    window.removeEventListener("storage", handleStorageEvent);
  };
}
