"use client";

import { useCallback, useState, type ChangeEvent } from "react";
import type { CheckoutFormFields } from "../utils/checkoutPayload";

const INITIAL_CHECKOUT_FORM: CheckoutFormFields = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  street: "",
  city: "",
  district: "",
  postalCode: "",
  paymentMethod: "CASH",
  notes: "",
};

interface UseCheckoutFormOptions {
  resetIdempotencyKey: () => void;
}

export function useCheckoutForm({
  resetIdempotencyKey,
}: UseCheckoutFormOptions) {
  const [form, setForm] = useState<CheckoutFormFields>(INITIAL_CHECKOUT_FORM);
  const [validationErrors, setValidationErrors] = useState<
    Record<string, string>
  >({});

  const clearFieldError = useCallback((field: string) => {
    setValidationErrors((prev) =>
      prev[field] ? { ...prev, [field]: "" } : prev,
    );
  }, []);

  const clearTurnstileError = useCallback(
    () => clearFieldError("turnstile"),
    [clearFieldError],
  );

  const clearLegalConsentError = useCallback(
    () => clearFieldError("legalConsent"),
    [clearFieldError],
  );

  const handleChange = useCallback(
    (
      e: ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) => {
      const { name, value } = e.target;
      resetIdempotencyKey();
      setForm((prev) => ({ ...prev, [name]: value }));
      setValidationErrors((prev) => {
        if (
          !prev[name] &&
          !(name === "firstName" && prev.lastName) &&
          !(name === "paymentMethod" && prev.phone)
        ) {
          return prev;
        }
        const next = { ...prev };
        if (next[name]) next[name] = "";
        if (name === "firstName" && next.lastName) next.lastName = "";
        if (name === "paymentMethod" && next.phone) next.phone = "";
        return next;
      });
    },
    [resetIdempotencyKey],
  );

  return {
    form,
    setForm,
    validationErrors,
    setValidationErrors,
    handleChange,
    clearTurnstileError,
    clearLegalConsentError,
  };
}
