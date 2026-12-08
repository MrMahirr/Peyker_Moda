"use client";

import type { ChangeEvent, RefObject } from "react";
import { Mail, Phone, User } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ORDER_SHIPPING_LIMITS } from "@/lib/address/limits";
import type { CheckoutFormFields } from "./utils/checkoutPayload";

interface CheckoutPersonalInfoSectionProps {
  form: CheckoutFormFields;
  isGuest: boolean;
  fullNameMaxLength: number;
  phoneMaxLength: number;
  validationErrors: Record<string, string>;
  onChange: (
    e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
  ) => void;
  firstNameInputRef?: RefObject<HTMLInputElement | null>;
}

export function CheckoutPersonalInfoSection({
  form,
  isGuest,
  fullNameMaxLength,
  phoneMaxLength,
  validationErrors,
  onChange,
  firstNameInputRef,
}: CheckoutPersonalInfoSectionProps) {
  return (
    <section
      aria-labelledby="checkout-personal-info-heading"
      className="rounded-xl border border-stone-100 bg-white p-6 shadow-sm"
    >
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2
          id="checkout-personal-info-heading"
          className="flex items-center gap-2 text-lg font-semibold text-stone-900"
        >
          <User className="h-5 w-5 text-amber-600" aria-hidden="true" />
          <span>{isGuest ? "Misafir İletişim Bilgileri" : "Kişisel Bilgiler"}</span>
        </h2>
        {isGuest && (
          <span className="rounded-full border border-stone-200 bg-stone-50 px-2.5 py-0.5 text-xs font-medium text-stone-600">
            Misafir Siparişi
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="checkout-first-name" className="text-sm text-stone-700">
            Ad <span className="text-rose-500" aria-hidden="true">*</span>
          </Label>
          <Input
            ref={firstNameInputRef}
            id="checkout-first-name"
            name="firstName"
            autoComplete="given-name"
            placeholder="Adınız"
            maxLength={fullNameMaxLength}
            value={form.firstName}
            onChange={onChange}
            required
            aria-required="true"
            aria-invalid={Boolean(validationErrors.firstName)}
            aria-describedby={
              validationErrors.firstName ? "checkout-first-name-error" : undefined
            }
            className={`min-h-[44px] ${validationErrors.firstName ? "border-rose-500 focus-visible:ring-rose-500" : ""}`}
          />
          {validationErrors.firstName && (
            <p
              id="checkout-first-name-error"
              role="alert"
              className="text-xs text-rose-600"
            >
              {validationErrors.firstName}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="checkout-last-name" className="text-sm text-stone-700">
            Soyad <span className="text-rose-500" aria-hidden="true">*</span>
          </Label>
          <Input
            id="checkout-last-name"
            name="lastName"
            autoComplete="family-name"
            placeholder="Soyadınız"
            maxLength={fullNameMaxLength}
            value={form.lastName}
            onChange={onChange}
            required
            aria-required="true"
            aria-invalid={Boolean(validationErrors.lastName)}
            aria-describedby={
              validationErrors.lastName ? "checkout-last-name-error" : undefined
            }
            className={`min-h-[44px] ${validationErrors.lastName ? "border-rose-500 focus-visible:ring-rose-500" : ""}`}
          />
          {validationErrors.lastName && (
            <p
              id="checkout-last-name-error"
              role="alert"
              className="text-xs text-rose-600"
            >
              {validationErrors.lastName}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="checkout-email" className="text-sm text-stone-700">
            E-posta <span className="text-rose-500" aria-hidden="true">*</span>
          </Label>
          <div className="relative">
            <Mail
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
              aria-hidden="true"
            />
            <Input
              id="checkout-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="ornek@eposta.com"
              maxLength={ORDER_SHIPPING_LIMITS.email}
              value={form.email}
              onChange={onChange}
              required
              aria-required="true"
              aria-invalid={Boolean(validationErrors.email)}
              aria-describedby={
                validationErrors.email
                  ? "checkout-email-error"
                  : isGuest
                    ? "checkout-email-hint"
                    : undefined
              }
              className={`min-h-[44px] pl-10 ${validationErrors.email ? "border-rose-500 focus-visible:ring-rose-500" : ""}`}
            />
          </div>
          {validationErrors.email ? (
            <p
              id="checkout-email-error"
              role="alert"
              className="text-xs text-rose-600"
            >
              {validationErrors.email}
            </p>
          ) : isGuest ? (
            <p id="checkout-email-hint" className="text-xs text-stone-500">
              Sipariş onayı ve takip doğrulama kodu bu adrese gönderilecektir.
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="checkout-phone" className="text-sm text-stone-700">
            Telefon <span className="text-rose-500" aria-hidden="true">*</span>
          </Label>
          <div className="relative">
            <Phone
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
              aria-hidden="true"
            />
            <Input
              id="checkout-phone"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="05XX XXX XX XX"
              maxLength={phoneMaxLength}
              value={form.phone}
              onChange={onChange}
              required
              aria-required="true"
              aria-invalid={Boolean(validationErrors.phone)}
              aria-describedby={
                validationErrors.phone ? "checkout-phone-error" : undefined
              }
              className={`min-h-[44px] pl-10 ${validationErrors.phone ? "border-rose-500 focus-visible:ring-rose-500" : ""}`}
            />
          </div>
          {validationErrors.phone && (
            <p
              id="checkout-phone-error"
              role="alert"
              className="text-xs text-rose-600"
            >
              {validationErrors.phone}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
