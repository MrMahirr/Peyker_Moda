"use client";

import { useEffect, useRef, type FormEvent, type RefObject } from "react";
import { Hash, Loader2, Mail, Send } from "lucide-react";
import {
  TurnstileWidget,
  type TurnstileWidgetHandle,
} from "@/components/security/TurnstileWidget";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { OrderTrackingFieldErrors } from "./types";

interface OrderTrackingRequestFormProps {
  orderNumber: string;
  email: string;
  isSubmitting: boolean;
  turnstileRequired: boolean;
  turnstileToken: string | null;
  turnstileRef: RefObject<TurnstileWidgetHandle | null>;
  focusTrigger?: number;
  fieldErrors: OrderTrackingFieldErrors;
  onOrderNumberChange: (value: string) => void;
  onEmailChange: (value: string) => void;
  onTurnstileToken: (token: string | null) => void;
  onSubmit: (event: FormEvent) => void;
}

export function OrderTrackingRequestForm({
  orderNumber,
  email,
  isSubmitting,
  turnstileRequired,
  turnstileToken,
  turnstileRef,
  focusTrigger = 0,
  fieldErrors,
  onOrderNumberChange,
  onEmailChange,
  onTurnstileToken,
  onSubmit,
}: OrderTrackingRequestFormProps) {
  const orderNumberInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (focusTrigger <= 0) return;
    const frameId = window.requestAnimationFrame(() => {
      orderNumberInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [focusTrigger]);

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="rounded-2xl border border-stone-200/80 bg-white p-6 shadow-sm sm:p-8"
    >
      <div className="space-y-5">
        <div className="space-y-1.5">
          <Label
            htmlFor="track-order-number"
            className="text-sm font-medium text-stone-700"
          >
            Sipariş Numarası{" "}
            <span className="text-rose-500" aria-hidden="true">
              *
            </span>
          </Label>
          <div className="relative">
            <Hash
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
              aria-hidden="true"
            />
            <Input
              ref={orderNumberInputRef}
              id="track-order-number"
              name="orderNumber"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              placeholder="Örn: PM-20260824-14907"
              value={orderNumber}
              onChange={(e) => onOrderNumberChange(e.target.value)}
              disabled={isSubmitting}
              required
              aria-required="true"
              aria-invalid={Boolean(fieldErrors.orderNumber)}
              aria-describedby={
                fieldErrors.orderNumber
                  ? "track-order-number-error"
                  : "track-order-number-hint"
              }
              className={`min-h-[44px] pl-10 font-mono uppercase ${
                fieldErrors.orderNumber
                  ? "border-rose-500 focus-visible:ring-rose-500"
                  : ""
              }`}
            />
          </div>
          {fieldErrors.orderNumber ? (
            <p
              id="track-order-number-error"
              role="alert"
              className="text-xs text-rose-600"
            >
              {fieldErrors.orderNumber}
            </p>
          ) : (
            <p id="track-order-number-hint" className="text-xs text-stone-500">
              Sipariş onay e-postanızdaki PM ile başlayan numarayı girin.
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label
            htmlFor="track-order-email"
            className="text-sm font-medium text-stone-700"
          >
            E-posta Adresi{" "}
            <span className="text-rose-500" aria-hidden="true">
              *
            </span>
          </Label>
          <div className="relative">
            <Mail
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
              aria-hidden="true"
            />
            <Input
              id="track-order-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="ornek@eposta.com"
              maxLength={254}
              value={email}
              onChange={(e) => onEmailChange(e.target.value)}
              disabled={isSubmitting}
              required
              aria-required="true"
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={
                fieldErrors.email
                  ? "track-order-email-error"
                  : "track-order-email-hint"
              }
              className={`min-h-[44px] pl-10 ${
                fieldErrors.email
                  ? "border-rose-500 focus-visible:ring-rose-500"
                  : ""
              }`}
            />
          </div>
          {fieldErrors.email ? (
            <p
              id="track-order-email-error"
              role="alert"
              className="text-xs text-rose-600"
            >
              {fieldErrors.email}
            </p>
          ) : (
            <p id="track-order-email-hint" className="text-xs text-stone-500">
              6 haneli tek kullanımlık doğrulama kodu bu adrese gönderilecektir.
            </p>
          )}
        </div>

        <TurnstileWidget
          ref={turnstileRef}
          action="track"
          onToken={onTurnstileToken}
          onExpire={() => onTurnstileToken(null)}
          onError={() => onTurnstileToken(null)}
          errorMessage={fieldErrors.turnstile}
        />

        <Button
          type="submit"
          disabled={isSubmitting || (turnstileRequired && !turnstileToken)}
          className="h-12 min-h-[48px] w-full bg-stone-900 text-base font-medium text-white hover:bg-amber-600 disabled:cursor-not-allowed"
        >
          {isSubmitting ? (
            <>
              <Loader2
                className="mr-2 h-4 w-4 animate-spin"
                aria-hidden="true"
              />
              <span>Doğrulama Kodu Gönderiliyor...</span>
            </>
          ) : (
            <>
              <Send className="mr-2 h-4 w-4" aria-hidden="true" />
              <span>Doğrulama Kodu Gönder</span>
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
