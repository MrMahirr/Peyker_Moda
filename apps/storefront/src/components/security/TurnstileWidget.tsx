"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { AlertCircle, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import {
  getTurnstileSiteKey,
  loadTurnstileScript,
  type TurnstileAction,
} from "@/lib/security/turnstile";

export interface TurnstileWidgetHandle {
  reset: () => void;
}

export interface TurnstileWidgetProps {
  action: TurnstileAction;
  onToken: (token: string | null) => void;
  onExpire?: () => void;
  onError?: (errorCode?: string) => void;
  id?: string;
  className?: string;
  errorMessage?: string;
}

export const TurnstileWidget = forwardRef<
  TurnstileWidgetHandle,
  TurnstileWidgetProps
>(function TurnstileWidget(
  { action, onToken, onExpire, onError, id, className, errorMessage },
  ref,
) {
  const siteKey = getTurnstileSiteKey();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);
  const onExpireRef = useRef(onExpire);
  const onErrorRef = useRef(onError);

  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [widgetSize, setWidgetSize] = useState<"compact" | "flexible" | null>(
    null,
  );
  const [retryNonce, setRetryNonce] = useState(0);

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  const reset = useCallback(() => {
    onTokenRef.current(null);
    const currentWidgetId = widgetIdRef.current;
    if (
      currentWidgetId &&
      typeof window !== "undefined" &&
      window.turnstile
    ) {
      try {
        window.turnstile.reset(currentWidgetId);
      } catch {
        // Ignore widget reset errors if unmounted or not yet initialized
      }
    }
  }, []);

  useImperativeHandle(ref, () => ({ reset }), [reset]);

  useEffect(() => {
    if (!siteKey) return;
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    const resolveFallbackSize = (): "compact" | "flexible" => {
      if (
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(max-width: 359px)").matches
      ) {
        return "compact";
      }
      return "flexible";
    };

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        const width = entry.contentRect.width;
        const nextSize: "compact" | "flexible" =
          width > 0
            ? width < 300
              ? "compact"
              : "flexible"
            : resolveFallbackSize();
        setWidgetSize((prev) => (prev === nextSize ? prev : nextSize));
      });
      observer.observe(wrapper);
      return () => observer.disconnect();
    }

    if (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function"
    ) {
      const mediaQuery = window.matchMedia("(max-width: 359px)");
      const updateFromMedia = () => {
        setWidgetSize(mediaQuery.matches ? "compact" : "flexible");
      };
      const frameId = window.requestAnimationFrame(updateFromMedia);
      mediaQuery.addEventListener("change", updateFromMedia);
      return () => {
        window.cancelAnimationFrame(frameId);
        mediaQuery.removeEventListener("change", updateFromMedia);
      };
    }
  }, [siteKey]);

  useEffect(() => {
    if (!siteKey) {
      onTokenRef.current(null);
      return;
    }

    if (!widgetSize) {
      return;
    }

    let cancelled = false;

    const mountWidget = async () => {
      try {
        const turnstile = await loadTurnstileScript();
        if (cancelled || !containerRef.current) return;

        if (widgetIdRef.current) {
          try {
            turnstile.remove(widgetIdRef.current);
          } catch {
            // Ignore remove errors on remount
          }
          widgetIdRef.current = null;
        }

        onTokenRef.current(null);
        containerRef.current.innerHTML = "";

        const widgetId = turnstile.render(containerRef.current, {
          sitekey: siteKey,
          action,
          theme: "light",
          size: widgetSize,
          language: "tr",
          callback: (token: string) => {
            if (!cancelled) {
              setStatus("ready");
              onTokenRef.current(token);
            }
          },
          "expired-callback": () => {
            if (!cancelled) {
              onTokenRef.current(null);
              onExpireRef.current?.();
            }
          },
          "timeout-callback": () => {
            if (!cancelled) {
              onTokenRef.current(null);
              onExpireRef.current?.();
            }
          },
          "error-callback": (errorCode?: string) => {
            if (!cancelled) {
              onTokenRef.current(null);
              onErrorRef.current?.(errorCode);
            }
          },
        });

        widgetIdRef.current = widgetId;
        if (!cancelled) {
          setStatus("ready");
        }
      } catch {
        if (!cancelled) {
          setStatus("error");
          onTokenRef.current(null);
          onErrorRef.current?.("SCRIPT_LOAD_FAILED");
        }
      }
    };

    void mountWidget();

    return () => {
      cancelled = true;
      const mountedId = widgetIdRef.current;
      widgetIdRef.current = null;
      if (mountedId && typeof window !== "undefined" && window.turnstile) {
        try {
          window.turnstile.remove(mountedId);
        } catch {
          // Ignore cleanup errors
        }
      }
    };
  }, [siteKey, action, widgetSize, retryNonce]);

  if (!siteKey) {
    return null;
  }

  const handleRetryLoad = () => {
    setStatus("loading");
    setRetryNonce((prev) => prev + 1);
  };

  return (
    <div
      ref={wrapperRef}
      id={id}
      className={`overflow-hidden rounded-xl border p-0 transition-colors sm:p-4 ${
        errorMessage
          ? "border-rose-300 bg-rose-50/60"
          : "border-stone-200/90 bg-stone-50/70"
      } ${className ?? ""}`}
    >
      <div className="mb-2.5 flex items-center gap-2 px-3 pt-3 text-xs font-medium text-stone-600 sm:mb-3 sm:px-0 sm:pt-0">
        <ShieldCheck
          className="h-4 w-4 shrink-0 text-amber-600"
          aria-hidden="true"
        />
        <span>Güvenlik Doğrulaması</span>
      </div>

      {status === "loading" && (
        <div
          role="status"
          aria-live="polite"
          className="mx-3 mb-3 flex min-h-[65px] items-center justify-center gap-2 rounded-lg border border-dashed border-stone-200 bg-white/80 px-4 text-xs text-stone-500 sm:mx-0 sm:mb-0"
        >
          <Loader2
            className="h-4 w-4 animate-spin text-amber-600"
            aria-hidden="true"
          />
          <span>Güvenlik doğrulaması yükleniyor...</span>
        </div>
      )}

      {status === "error" && (
        <div
          role="alert"
          className="mx-3 mb-3 flex flex-col items-start justify-between gap-3 rounded-lg border border-rose-200 bg-white px-4 py-3 text-xs text-rose-700 sm:mx-0 sm:mb-0 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-2">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
              aria-hidden="true"
            />
            <span>
              Güvenlik doğrulaması yüklenemedi. İnternet bağlantınızı veya
              reklam engelleyicinizi kontrol edip tekrar deneyin.
            </span>
          </div>
          <button
            type="button"
            onClick={handleRetryLoad}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 transition-colors hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tekrar Dene</span>
          </button>
        </div>
      )}

      <div
        ref={containerRef}
        className={
          status === "error"
            ? "hidden"
            : `w-full max-w-full overflow-hidden pb-3 sm:pb-0 ${
                widgetSize === "compact"
                  ? "flex min-h-[140px] justify-center"
                  : "min-h-[65px]"
              }`
        }
      />

      {errorMessage && (
        <p
          role="alert"
          className="mt-2 px-3 pb-3 text-xs font-medium text-rose-600 sm:px-0 sm:pb-0"
        >
          {errorMessage}
        </p>
      )}
    </div>
  );
});
