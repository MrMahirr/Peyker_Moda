export const TURNSTILE_SCRIPT_SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

export type TurnstileAction = "checkout" | "track";

export interface TurnstileRenderOptions {
  sitekey: string;
  action?: string;
  theme?: "light" | "dark" | "auto";
  size?: "normal" | "flexible" | "compact";
  language?: string;
  callback?: (token: string) => void;
  "expired-callback"?: () => void;
  "error-callback"?: (errorCode?: string) => void;
  "timeout-callback"?: () => void;
}

export interface TurnstileApi {
  render: (
    container: HTMLElement | string,
    options: TurnstileRenderOptions,
  ) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId?: string) => void;
  getResponse: (widgetId?: string) => string | undefined;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export function getTurnstileSiteKey(): string {
  return process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() || "";
}

export function isTurnstileEnabled(): boolean {
  return getTurnstileSiteKey().length > 0;
}

const TURNSTILE_GLOBAL_TIMEOUT_MS = 10_000;

let scriptLoadPromise: Promise<TurnstileApi> | null = null;

function waitForTurnstileGlobal(
  timeoutMs = TURNSTILE_GLOBAL_TIMEOUT_MS,
): Promise<TurnstileApi> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined") {
      reject(new Error("Turnstile yalnızca tarayıcıda yüklenebilir."));
      return;
    }

    if (window.turnstile) {
      resolve(window.turnstile);
      return;
    }

    const startedAt = Date.now();
    const intervalId = window.setInterval(() => {
      if (window.turnstile) {
        window.clearInterval(intervalId);
        resolve(window.turnstile);
        return;
      }

      if (Date.now() - startedAt >= timeoutMs) {
        window.clearInterval(intervalId);
        reject(new Error("Turnstile başlatılamadı."));
      }
    }, 50);
  });
}

/**
 * Cloudflare Turnstile explicit scriptini uygulama genelinde yalnızca bir kez yükler.
 * Yükleme başarısız olursa bir sonraki denemede yeniden yüklenebilmesi için önbelleği temizler.
 */
export function loadTurnstileScript(): Promise<TurnstileApi> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.reject(
      new Error("Turnstile yalnızca tarayıcı ortamında çalışır."),
    );
  }

  if (window.turnstile) {
    return Promise.resolve(window.turnstile);
  }

  if (scriptLoadPromise) {
    return scriptLoadPromise;
  }

  scriptLoadPromise = new Promise<TurnstileApi>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src="${TURNSTILE_SCRIPT_SRC}"]`,
    );

    const handleLoad = () => {
      waitForTurnstileGlobal(TURNSTILE_GLOBAL_TIMEOUT_MS)
        .then(resolve)
        .catch((err) => {
          scriptLoadPromise = null;
          reject(err);
        });
    };

    const handleError = () => {
      scriptLoadPromise = null;
      reject(new Error("Güvenlik doğrulama betiği yüklenemedi."));
    };

    if (existingScript) {
      if (window.turnstile) {
        resolve(window.turnstile);
        return;
      }

      let settled = false;
      const onExistingScriptError = () => {
        if (settled) return;
        settled = true;
        handleError();
      };

      existingScript.addEventListener("error", onExistingScriptError, {
        once: true,
      });

      waitForTurnstileGlobal(TURNSTILE_GLOBAL_TIMEOUT_MS)
        .then((api) => {
          if (settled) return;
          settled = true;
          existingScript.removeEventListener("error", onExistingScriptError);
          resolve(api);
        })
        .catch((err) => {
          if (settled) return;
          settled = true;
          existingScript.removeEventListener("error", onExistingScriptError);
          scriptLoadPromise = null;
          reject(err);
        });
      return;
    }

    const script = document.createElement("script");
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.addEventListener(
      "load",
      () => {
        script.dataset.turnstileLoaded = "true";
        handleLoad();
      },
      { once: true },
    );
    script.addEventListener(
      "error",
      () => {
        script.remove();
        handleError();
      },
      { once: true },
    );

    document.head.appendChild(script);
  });

  return scriptLoadPromise;
}
