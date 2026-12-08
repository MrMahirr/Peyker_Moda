"use client";

import { useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import type { CartUnavailableItem } from "@/lib/api/types";
import type { LegalCheckoutPreviewPayload } from "@/lib/legal";
import {
  CheckoutLegalModal,
  type CheckoutLegalTab,
} from "./CheckoutLegalModal";

interface CheckoutLegalConsentProps {
  accepted: boolean;
  onAcceptedChange: (accepted: boolean) => void;
  previewPayload: LegalCheckoutPreviewPayload;
  legalVersion: string;
  onVersionResolved?: (version: string) => void;
  onStoreOrdersBlocked?: (message: string) => void;
  onCartItemsUnavailable?: (
    message: string,
    items: CartUnavailableItem[],
  ) => void;
  resetHint?: string | null;
  hasError?: boolean;
  errorMessage?: string;
}

export function CheckoutLegalConsent({
  accepted,
  onAcceptedChange,
  previewPayload,
  legalVersion,
  onVersionResolved,
  onStoreOrdersBlocked,
  onCartItemsUnavailable,
  resetHint = null,
  hasError = false,
  errorMessage,
}: CheckoutLegalConsentProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [activeTab, setActiveTab] =
    useState<CheckoutLegalTab>("preInformation");

  const openDocument = (tab: CheckoutLegalTab) => {
    setActiveTab(tab);
    setModalOpen(true);
  };

  const handleAcceptFromModal = (resolvedVersion: string) => {
    onVersionResolved?.(resolvedVersion);
    onAcceptedChange(true);
    setModalOpen(false);
  };

  return (
    <>
      <div
        className={`rounded-xl border p-4 transition-colors sm:p-5 ${
          hasError && !accepted
            ? "border-rose-300 bg-rose-50/70"
            : accepted
              ? "border-amber-300/90 bg-amber-50/40"
              : "border-stone-200 bg-white"
        }`}
      >
        <div className="flex items-start gap-3.5">
          <div className="-m-2.5 flex min-h-[44px] min-w-[44px] items-center justify-center">
            <Checkbox
              id="checkout-legal-consent"
              checked={accepted}
              required
              aria-required="true"
              aria-invalid={Boolean(hasError && !accepted)}
              onCheckedChange={(checked) =>
                onAcceptedChange(checked === true)
              }
              aria-describedby={
                hasError && !accepted && errorMessage
                  ? "checkout-legal-consent-error checkout-legal-consent-hint"
                  : "checkout-legal-consent-hint"
              }
              className="h-5 w-5 border-stone-400 focus-visible:ring-amber-500 data-[state=checked]:border-stone-900 data-[state=checked]:bg-stone-900"
            />
          </div>

          <div className="flex-1 space-y-1.5 text-sm leading-relaxed text-stone-700">
            <label
              htmlFor="checkout-legal-consent"
              className="cursor-pointer select-none"
            >
              <button
                type="button"
                onClick={(event) => {
                  event.preventDefault();
                  openDocument("preInformation");
                }}
                className="rounded-sm font-semibold text-stone-900 underline decoration-amber-600/80 underline-offset-4 transition-colors hover:text-amber-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                Ön Bilgilendirme Formu&apos;nu
              </button>{" "}
              ve{" "}
              <button
                type="button"
                onClick={(event) => {
                  event.preventDefault();
                  openDocument("distanceSales");
                }}
                className="rounded-sm font-semibold text-stone-900 underline decoration-amber-600/80 underline-offset-4 transition-colors hover:text-amber-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                Mesafeli Satış Sözleşmesi&apos;ni
              </button>{" "}
              okudum, onaylıyorum.{" "}
              <span className="text-rose-600" aria-hidden="true">
                *
              </span>
            </label>

            {hasError && !accepted && errorMessage && (
              <p
                id="checkout-legal-consent-error"
                role="alert"
                className="text-xs font-medium text-rose-600"
              >
                {errorMessage}
              </p>
            )}

            {resetHint && !accepted ? (
              <p
                id="checkout-legal-consent-hint"
                role="status"
                className="text-xs font-medium text-amber-700"
              >
                {resetHint}
              </p>
            ) : (
              <p
                id="checkout-legal-consent-hint"
                className="text-xs text-stone-500"
              >
                {accepted
                  ? "Yasal bilgilendirme ve mesafeli satış sözleşmesi onaylandı."
                  : "Siparişi tamamlamak için her iki metni okuyup onaylamanız gerekir."}
              </p>
            )}
          </div>
        </div>
      </div>

      <CheckoutLegalModal
        open={modalOpen}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onOpenChange={setModalOpen}
        onAcceptAndClose={handleAcceptFromModal}
        onVersionResolved={onVersionResolved}
        onStoreOrdersBlocked={onStoreOrdersBlocked}
        onCartItemsUnavailable={onCartItemsUnavailable}
        previewPayload={previewPayload}
        legalVersion={legalVersion}
      />
    </>
  );
}
