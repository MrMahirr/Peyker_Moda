"use client";

import { useState } from "react";
import { Loader2, Mail, X } from "lucide-react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useResendVerificationEmail } from "./useResendVerificationEmail";

const DISMISS_SESSION_KEY_PREFIX = "pm_email_verify_banner_dismissed_";

function isDismissedInSession(customerId: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return (
      window.sessionStorage.getItem(
        `${DISMISS_SESSION_KEY_PREFIX}${customerId}`,
      ) === "1"
    );
  } catch {
    return false;
  }
}

function saveDismissedInSession(customerId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      `${DISMISS_SESSION_KEY_PREFIX}${customerId}`,
      "1",
    );
  } catch {
    // Ignore storage errors
  }
}

interface EmailVerificationBannerProps {
  variant?: "header" | "profile";
}

export function EmailVerificationBanner({
  variant = "header",
}: EmailVerificationBannerProps) {
  const { status, customer } = useAuth();
  const { sending, cooldownSeconds, canResend, resend } =
    useResendVerificationEmail();
  const [dismissedCustomerId, setDismissedCustomerId] = useState<string | null>(
    null,
  );

  if (status !== "authenticated" || !customer || customer.emailVerified) {
    return null;
  }

  if (variant === "header") {
    const isDismissed =
      dismissedCustomerId === customer.id || isDismissedInSession(customer.id);
    if (isDismissed) {
      return null;
    }

    const handleDismiss = () => {
      saveDismissedInSession(customer.id);
      setDismissedCustomerId(customer.id);
    };

    return (
      <div
        role="status"
        aria-live="polite"
        className="border-t border-amber-200/80 bg-amber-50/95 text-stone-800 backdrop-blur-md"
      >
        <div className="container mx-auto flex items-center justify-between gap-3 px-4 py-2 text-xs sm:text-sm md:px-8">
          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 flex-1">
            <Mail
              className="h-3.5 w-3.5 shrink-0 text-amber-700"
              aria-hidden="true"
            />
            <span className="font-medium text-stone-800">
              E-posta adresinizi doğrulayın
            </span>
            <span aria-hidden="true" className="text-amber-400">
              —
            </span>
            <button
              type="button"
              onClick={() => void resend()}
              disabled={!canResend}
              className="inline-flex items-center gap-1 rounded-sm font-semibold text-amber-800 underline decoration-amber-500/70 underline-offset-4 transition-colors hover:text-amber-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {sending && (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin"
                  aria-hidden="true"
                />
              )}
              {sending
                ? "Gönderiliyor..."
                : cooldownSeconds > 0
                  ? `Yeniden gönder (${cooldownSeconds} sn)`
                  : "Yeniden gönder"}
            </button>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="E-posta doğrulama bildirimini kapat"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-stone-500 transition-colors hover:bg-amber-100 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="mb-6 flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50/90 p-4 text-sm text-stone-800 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-800">
          <Mail className="h-4 w-4" aria-hidden="true" />
        </div>
        <div>
          <p className="font-semibold text-stone-900">
            E-posta adresinizi doğrulayın
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-stone-600">
            <span className="font-medium text-stone-800">{customer.email}</span>{" "}
            adresine gönderdiğimiz doğrulama bağlantısına tıklayarak hesabınızı
            onaylayın.
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={() => void resend()}
        disabled={!canResend}
        className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-lg border border-amber-300 bg-white px-4 py-2 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {sending && (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        )}
        {sending
          ? "Gönderiliyor..."
          : cooldownSeconds > 0
            ? `Yeniden gönder (${cooldownSeconds} sn)`
            : "Yeniden gönder"}
      </button>
    </div>
  );
}
