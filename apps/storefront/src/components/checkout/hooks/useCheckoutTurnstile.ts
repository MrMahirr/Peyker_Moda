"use client";

import { useCallback, useRef, useState } from "react";
import type { TurnstileWidgetHandle } from "@/components/security/TurnstileWidget";
import { isTurnstileEnabled } from "@/lib/security/turnstile";

interface UseCheckoutTurnstileOptions {
  isGuest: boolean;
  onClearTurnstileError?: () => void;
}

export function useCheckoutTurnstile({
  isGuest,
  onClearTurnstileError,
}: UseCheckoutTurnstileOptions) {
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileWidgetHandle | null>(null);
  const turnstileRequired = isGuest && isTurnstileEnabled();

  const handleTurnstileToken = useCallback(
    (token: string | null) => {
      setTurnstileToken(token);
      if (token) {
        onClearTurnstileError?.();
      }
    },
    [onClearTurnstileError],
  );

  const handleTurnstileExpire = useCallback(() => {
    setTurnstileToken(null);
  }, []);

  const handleTurnstileError = useCallback(() => {
    setTurnstileToken(null);
  }, []);

  const resetTurnstile = useCallback(() => {
    turnstileRef.current?.reset();
    setTurnstileToken(null);
  }, []);

  return {
    turnstileToken,
    turnstileRef,
    turnstileRequired,
    handleTurnstileToken,
    handleTurnstileExpire,
    handleTurnstileError,
    resetTurnstile,
  };
}
