"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { isApiError, storeApi } from "@/lib/api";

const RESEND_COOLDOWN_SECONDS = 60;

export function useResendVerificationEmail() {
  const [sending, setSending] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;

    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  const resend = useCallback(async () => {
    if (sending || cooldownSeconds > 0) return;

    setSending(true);
    try {
      await storeApi.resendVerificationEmail();
      toast.success("Doğrulama e-postası gönderildi. Gelen kutunuzu kontrol edin.");
      setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
    } catch (caught: unknown) {
      const message = isApiError(caught)
        ? caught.message
        : caught instanceof Error && caught.message
          ? caught.message
          : "Doğrulama e-postası gönderilemedi. Lütfen daha sonra tekrar deneyin.";
      toast.error(message);
    } finally {
      setSending(false);
    }
  }, [cooldownSeconds, sending]);

  return {
    sending,
    cooldownSeconds,
    canResend: !sending && cooldownSeconds === 0,
    resend,
  };
}
