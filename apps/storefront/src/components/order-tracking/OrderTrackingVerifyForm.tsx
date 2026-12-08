"use client";

import type { FormEvent, RefObject } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  KeyRound,
  Loader2,
  MailCheck,
  RefreshCw,
} from "lucide-react";
import {
  TurnstileWidget,
  type TurnstileWidgetHandle,
} from "@/components/security/TurnstileWidget";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { OtpCodeInput } from "./OtpCodeInput";
import type { OrderTrackingFieldErrors } from "./types";

interface OrderTrackingVerifyFormProps {
  orderNumber: string;
  email: string;
  code: string;
  otpResetNonce: number;
  statusMessage: string | null;
  resendCountdown: number;
  isVerifying: boolean;
  isResending: boolean;
  turnstileRequired: boolean;
  resendTurnstileToken: string | null;
  resendTurnstileRef: RefObject<TurnstileWidgetHandle | null>;
  fieldErrors: OrderTrackingFieldErrors;
  onCodeChange: (value: string) => void;
  onResendTurnstileToken: (token: string | null) => void;
  onVerifySubmit: (event: FormEvent) => void;
  onResendCode: () => void;
  onChangeDetails: () => void;
}

export function OrderTrackingVerifyForm({
  orderNumber,
  email,
  code,
  otpResetNonce,
  statusMessage,
  resendCountdown,
  isVerifying,
  isResending,
  turnstileRequired,
  resendTurnstileToken,
  resendTurnstileRef,
  fieldErrors,
  onCodeChange,
  onResendTurnstileToken,
  onVerifySubmit,
  onResendCode,
  onChangeDetails,
}: OrderTrackingVerifyFormProps) {
  const isCodeComplete = /^\d{6}$/.test(code);

  return (
    <div className="rounded-2xl border border-stone-200/80 bg-white p-6 shadow-sm sm:p-8">
      {/* Girilen Bilgiler Özeti */}
      <div className="mb-5 flex flex-col gap-3 rounded-xl border border-stone-200/80 bg-stone-50/80 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-0.5 text-sm">
          <p className="font-mono font-semibold text-stone-900">{orderNumber}</p>
          <p className="truncate text-xs text-stone-500">{email}</p>
        </div>
        <button
          type="button"
          onClick={onChangeDetails}
          disabled={isVerifying || isResending}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 self-start rounded-lg px-3 py-2 text-xs font-semibold text-stone-700 transition-colors hover:bg-stone-200/70 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 sm:self-center"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Bilgileri Değiştir</span>
        </button>
      </div>

      {/* Kod Gönderildi Bildirimi */}
      {statusMessage && (
        <div
          role="status"
          aria-live="polite"
          className="mb-6 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3.5 text-sm text-emerald-950"
        >
          <MailCheck
            className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600"
            aria-hidden="true"
          />
          <div className="space-y-0.5">
            <p className="font-semibold text-emerald-950">Kod gönderildi</p>
            <p className="text-xs leading-relaxed text-emerald-900/90">
              {statusMessage}
            </p>
          </div>
        </div>
      )}

      <form onSubmit={onVerifySubmit} noValidate className="space-y-6">
        <div className="space-y-2.5">
          <Label
            htmlFor="order-track-otp"
            className="flex items-center gap-1.5 text-sm font-medium text-stone-800"
          >
            <KeyRound
              className="h-4 w-4 text-amber-600"
              aria-hidden="true"
            />
            <span>
              6 Haneli Doğrulama Kodu{" "}
              <span className="text-rose-600" aria-hidden="true">
                *
              </span>
            </span>
          </Label>

          <OtpCodeInput
            key={otpResetNonce}
            id="order-track-otp"
            value={code}
            onChange={onCodeChange}
            disabled={isVerifying}
            hasError={Boolean(fieldErrors.code)}
            describedBy={
              fieldErrors.code ? "order-track-otp-error" : "order-track-otp-hint"
            }
            autoFocus
          />

          {fieldErrors.code ? (
            <p
              id="order-track-otp-error"
              role="alert"
              className="text-xs font-medium text-rose-600"
            >
              {fieldErrors.code}
            </p>
          ) : (
            <p id="order-track-otp-hint" className="text-xs text-stone-500">
              Kodu e-postanızdan kopyalayıp doğrudan yapıştırabilirsiniz. Spam /
              Gereksiz klasörünü de kontrol edin.
            </p>
          )}
        </div>

        <Button
          type="submit"
          disabled={isVerifying || !isCodeComplete}
          className="h-12 min-h-[48px] w-full bg-stone-900 text-base font-medium text-white hover:bg-amber-600 disabled:cursor-not-allowed"
        >
          {isVerifying ? (
            <>
              <Loader2
                className="mr-2 h-4 w-4 animate-spin"
                aria-hidden="true"
              />
              <span>Doğrulanıyor...</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="mr-2 h-4 w-4" aria-hidden="true" />
              <span>Kodu Doğrula ve Siparişi Görüntüle</span>
            </>
          )}
        </Button>
      </form>

      {/* Tekrar Kod Gönderme Bölümü */}
      <div className="mt-6 border-t border-stone-100 pt-5">
        {resendCountdown > 0 ? (
          <div
            aria-live="off"
            className="flex items-center justify-center gap-2 text-xs text-stone-500"
          >
            <Clock className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
            <span>
              Yeni kod isteyebilmek için{" "}
              <strong className="font-mono font-semibold text-stone-800">
                {resendCountdown} saniye
              </strong>{" "}
              bekleyin.
            </span>
          </div>
        ) : (
          <div className="space-y-3">
            {turnstileRequired && (
              <TurnstileWidget
                ref={resendTurnstileRef}
                action="track"
                onToken={onResendTurnstileToken}
                onExpire={() => onResendTurnstileToken(null)}
                onError={() => onResendTurnstileToken(null)}
                errorMessage={fieldErrors.turnstile}
              />
            )}

            <div className="flex flex-col items-center gap-2 sm:flex-row sm:justify-between">
              <span className="text-xs text-stone-500">
                Doğrulama kodu ulaşmadı mı?
              </span>
              <Button
                type="button"
                variant="outline"
                disabled={
                  isResending ||
                  isVerifying ||
                  (turnstileRequired && !resendTurnstileToken)
                }
                onClick={onResendCode}
                className="min-h-[44px] gap-2 border-stone-300 text-sm text-stone-800 hover:bg-stone-100"
              >
                {isResending ? (
                  <>
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Gönderiliyor...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    <span>Kodu Tekrar Gönder</span>
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
