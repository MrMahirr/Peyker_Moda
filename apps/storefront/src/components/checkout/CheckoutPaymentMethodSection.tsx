"use client";

import type { ChangeEvent } from "react";
import { CreditCard, Truck } from "lucide-react";
import { ORDER_NOTE_MAX_LENGTH } from "@/lib/address/limits";
import { PaymentProviderNotice } from "./PaymentProviderNotice";
import type { CheckoutFormFields } from "./utils/checkoutPayload";

interface CheckoutPaymentMethodSectionProps {
  paymentMethod: CheckoutFormFields["paymentMethod"];
  notes: string;
  cardPaymentEnabled: boolean;
  notesError?: string;
  onChange: (
    e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
  ) => void;
}

export function CheckoutPaymentMethodSection({
  paymentMethod,
  notes,
  cardPaymentEnabled,
  notesError,
  onChange,
}: CheckoutPaymentMethodSectionProps) {
  const paymentMethods = [
    { value: "CASH", label: "Kapıda Ödeme", icon: Truck },
    ...(cardPaymentEnabled
      ? [
          {
            value: "CREDIT_CARD",
            label: "Kredi / Banka Kartı",
            icon: CreditCard,
          },
        ]
      : []),
  ];

  return (
    <>
      {/* Ödeme Yöntemi */}
      <section
        aria-labelledby="checkout-payment-method-heading"
        className="rounded-xl border border-stone-100 bg-white p-6 shadow-sm"
      >
        <h2
          id="checkout-payment-method-heading"
          className="mb-4 flex items-center gap-2 text-lg font-semibold text-stone-900"
        >
          <CreditCard className="h-5 w-5 text-amber-600" aria-hidden="true" />
          <span>Ödeme Yöntemi</span>
        </h2>
        <div
          role="radiogroup"
          aria-labelledby="checkout-payment-method-heading"
          className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2"
        >
          {paymentMethods.map((method) => (
            <label
              key={method.value}
              className={`flex min-h-[56px] cursor-pointer items-center gap-3 rounded-lg border-2 p-4 transition-all focus-within:ring-2 focus-within:ring-amber-500 ${
                paymentMethod === method.value
                  ? "border-amber-500 bg-amber-50"
                  : "border-stone-200 hover:border-stone-300"
              }`}
            >
              <input
                type="radio"
                name="paymentMethod"
                value={method.value}
                checked={paymentMethod === method.value}
                onChange={onChange}
                className="sr-only"
              />
              <method.icon
                className={`h-5 w-5 ${paymentMethod === method.value ? "text-amber-600" : "text-stone-400"}`}
                aria-hidden="true"
              />
              <span
                className={paymentMethod === method.value ? "font-medium" : ""}
              >
                {method.label}
              </span>
            </label>
          ))}
        </div>

        {paymentMethod === "CASH" && (
          <p className="rounded-lg bg-stone-50 p-4 text-sm text-stone-500">
            Ödemeyi siparişiniz teslim edildiğinde nakit veya kredi kartı ile
            kuryeye yapabilirsiniz.
          </p>
        )}
        {paymentMethod === "CREDIT_CARD" && <PaymentProviderNotice />}
      </section>

      {/* Sipariş Notu */}
      <section className="rounded-xl border border-stone-100 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-lg font-semibold text-stone-900">
          <label htmlFor="checkout-order-notes">Sipariş Notu (Opsiyonel)</label>
        </h2>
        <textarea
          id="checkout-order-notes"
          name="notes"
          rows={3}
          maxLength={ORDER_NOTE_MAX_LENGTH}
          aria-describedby={
            notesError
              ? "checkout-order-notes-error checkout-order-notes-counter"
              : "checkout-order-notes-counter"
          }
          aria-invalid={Boolean(notesError)}
          placeholder="Teslimat ile ilgili özel taleplerinizi yazabilirsiniz..."
          className={`w-full resize-none rounded-lg border p-3 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 ${notesError ? "border-rose-500" : "border-stone-200"}`}
          value={notes}
          onChange={onChange}
        />
        <div className="mt-1 flex items-start justify-between gap-3">
          <span
            id={notesError ? "checkout-order-notes-error" : undefined}
            className="text-xs text-rose-600"
            role={notesError ? "alert" : undefined}
          >
            {notesError}
          </span>
          <span
            id="checkout-order-notes-counter"
            className="shrink-0 text-xs text-stone-500"
          >
            {notes.length}/{ORDER_NOTE_MAX_LENGTH}
          </span>
        </div>
      </section>
    </>
  );
}
