"use client";

import { useEffect, useRef, useState } from "react";

const OTP_LENGTH = 6;
const SIX_DIGIT_OTP_REGEX = /^\d{6}$/;

interface OtpCodeInputProps {
  id?: string;
  value: string;
  onChange: (nextValue: string) => void;
  disabled?: boolean;
  hasError?: boolean;
  describedBy?: string;
  autoFocus?: boolean;
}

function sanitizeDigits(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, OTP_LENGTH);
}

function createInitialSlots(value: string): string[] {
  return Array.from({ length: OTP_LENGTH }, (_, index) =>
    value[index] && /^\d$/.test(value[index]) ? value[index] : "",
  );
}

/**
 * 6 haneli tek kullanımlık doğrulama kodu girişi.
 * Sabit uzunluklu 6 hücreli dizi durumu tutar; one-time-code otomatik doldurma,
 * yapıştırma ve tam klavye navigasyonu destekler.
 */
export function OtpCodeInput({
  id = "order-track-otp",
  value,
  onChange,
  disabled = false,
  hasError = false,
  describedBy,
  autoFocus = true,
}: OtpCodeInputProps) {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [slots, setSlots] = useState<string[]>(() => createInitialSlots(value));

  useEffect(() => {
    if (autoFocus && !disabled) {
      const frameId = window.requestAnimationFrame(() => {
        inputRefs.current[0]?.focus();
      });
      return () => window.cancelAnimationFrame(frameId);
    }
  }, [autoFocus, disabled]);

  const focusIndex = (index: number) => {
    const clamped = Math.max(0, Math.min(OTP_LENGTH - 1, index));
    inputRefs.current[clamped]?.focus();
    inputRefs.current[clamped]?.select();
  };

  const commitSlots = (nextSlots: string[], nextFocusIndex?: number) => {
    const fixedSlots = Array.from({ length: OTP_LENGTH }, (_, idx) => {
      const cell = nextSlots[idx] ?? "";
      return /^\d$/.test(cell) ? cell : "";
    });
    setSlots(fixedSlots);

    const joined = fixedSlots.join("");
    onChange(SIX_DIGIT_OTP_REGEX.test(joined) ? joined : "");

    if (nextFocusIndex !== undefined) {
      focusIndex(nextFocusIndex);
    }
  };

  const handleInputChange = (index: number, rawInput: string) => {
    const cleaned = sanitizeDigits(rawInput);

    if (!cleaned) {
      const next = [...slots];
      next[index] = "";
      commitSlots(next, index);
      return;
    }

    // Dolu bir hücreye tek rakam yazıldığında yalnızca ilgili hücreyi güncelle
    if (cleaned.length === 2 && slots[index]) {
      const replacement =
        cleaned[0] === slots[index] ? cleaned[1] : cleaned[0];
      const next = [...slots];
      next[index] = replacement;
      commitSlots(next, index < OTP_LENGTH - 1 ? index + 1 : index);
      return;
    }

    // Çoklu rakam (one-time-code otomatik doldurma veya yapıştırma)
    if (cleaned.length > 1) {
      const next = [...slots];
      const startIndex = cleaned.length >= OTP_LENGTH ? 0 : index;
      for (
        let offset = 0;
        offset < cleaned.length && startIndex + offset < OTP_LENGTH;
        offset += 1
      ) {
        next[startIndex + offset] = cleaned[offset];
      }
      const focusTarget = Math.min(
        OTP_LENGTH - 1,
        startIndex + cleaned.length,
      );
      commitSlots(next, focusTarget);
      return;
    }

    const next = [...slots];
    next[index] = cleaned;
    commitSlots(next, index < OTP_LENGTH - 1 ? index + 1 : index);
  };

  const handlePaste = (
    index: number,
    event: React.ClipboardEvent<HTMLInputElement>,
  ) => {
    event.preventDefault();
    const pastedText = event.clipboardData.getData("text");
    const cleaned = sanitizeDigits(pastedText);
    if (!cleaned) return;

    const next = [...slots];
    const startIndex = cleaned.length >= OTP_LENGTH ? 0 : index;
    for (
      let offset = 0;
      offset < cleaned.length && startIndex + offset < OTP_LENGTH;
      offset += 1
    ) {
      next[startIndex + offset] = cleaned[offset];
    }
    const focusTarget = Math.min(OTP_LENGTH - 1, startIndex + cleaned.length);
    commitSlots(next, focusTarget);
  };

  const handleKeyDown = (
    index: number,
    event: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (event.key === "Backspace") {
      event.preventDefault();
      if (slots[index]) {
        const next = [...slots];
        next[index] = "";
        commitSlots(next, index);
      } else if (index > 0) {
        focusIndex(index - 1);
      }
      return;
    }

    if (event.key === "Delete") {
      event.preventDefault();
      if (slots[index]) {
        const next = [...slots];
        next[index] = "";
        commitSlots(next, index);
      }
      return;
    }

    if (event.key === "ArrowLeft") {
      event.preventDefault();
      if (index > 0) focusIndex(index - 1);
      return;
    }

    if (event.key === "ArrowRight") {
      event.preventDefault();
      if (index < OTP_LENGTH - 1) focusIndex(index + 1);
      return;
    }

    if (event.key === "Home") {
      event.preventDefault();
      focusIndex(0);
      return;
    }

    if (event.key === "End") {
      event.preventDefault();
      focusIndex(OTP_LENGTH - 1);
    }
  };

  return (
    <div
      role="group"
      aria-label="6 haneli doğrulama kodu"
      className="grid grid-cols-6 gap-2 sm:gap-3"
    >
      {slots.map((digit, index) => (
        <input
          key={index}
          ref={(el) => {
            inputRefs.current[index] = el;
          }}
          id={index === 0 ? id : `${id}-${index + 1}`}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={index === 0 ? "one-time-code" : "off"}
          enterKeyHint={index === OTP_LENGTH - 1 ? "done" : "next"}
          maxLength={OTP_LENGTH}
          value={digit}
          disabled={disabled}
          aria-label={`Doğrulama kodu ${index + 1}. hane`}
          aria-required="true"
          aria-invalid={hasError}
          aria-describedby={describedBy}
          onChange={(e) => handleInputChange(index, e.target.value)}
          onPaste={(e) => handlePaste(index, e)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onFocus={(e) => e.currentTarget.select()}
          className={`min-h-[48px] h-12 sm:h-14 w-full rounded-xl border bg-white text-center font-mono text-xl font-bold text-stone-900 shadow-xs transition-all focus:outline-none focus:ring-2 focus:ring-amber-500 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:opacity-60 ${
            hasError
              ? "border-rose-400 bg-rose-50/40 focus:border-rose-500 focus:ring-rose-500"
              : digit
                ? "border-amber-500 bg-amber-50/30"
                : "border-stone-200 hover:border-stone-300"
          }`}
        />
      ))}
    </div>
  );
}
