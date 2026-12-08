"use client";

import type { ChangeEvent, FormEvent, RefObject } from "react";
import {
  TurnstileWidget,
  type TurnstileWidgetHandle,
} from "@/components/security/TurnstileWidget";
import type { AddressResponse, CartUnavailableItem } from "@/lib/api";
import type { LegalCheckoutPreviewPayload } from "@/lib/legal";
import { CheckoutAddressSection } from "./CheckoutAddressSection";
import { CheckoutLegalConsent } from "./CheckoutLegalConsent";
import { CheckoutPaymentMethodSection } from "./CheckoutPaymentMethodSection";
import { CheckoutPersonalInfoSection } from "./CheckoutPersonalInfoSection";
import { CheckoutSubmitButton } from "./CheckoutSubmitButton";
import type { CheckoutFormFields } from "./utils/checkoutPayload";

interface CheckoutFormProps {
  form: CheckoutFormFields;
  isGuest: boolean;
  isAuthenticated: boolean;
  savedAddresses: AddressResponse[];
  selectedAddressId: string | "new";
  saveNewAddress: boolean;
  newAddressTitle: string;
  activeAddressLimits: {
    fullName: number;
    phone: number;
    address: number;
    city: number;
    district: number;
    postalCode: number;
  };
  cardPaymentEnabled: boolean;
  validationErrors: Record<string, string>;
  firstNameInputRef: RefObject<HTMLInputElement | null>;
  legalAccepted: boolean;
  legalResetNotice: boolean;
  legalPreviewPayload: LegalCheckoutPreviewPayload;
  effectiveLegalVersion: string;
  isStoreOrdersBlocked: boolean;
  turnstileRef: RefObject<TurnstileWidgetHandle | null>;
  turnstileRequired: boolean;
  turnstileToken: string | null;
  loading: boolean;
  redirecting: boolean;
  isCalculatingCart: boolean;
  isSubmitDisabled: boolean;
  displayTotal: number | null;
  onSubmit: (e: FormEvent) => void;
  onChange: (
    e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
  ) => void;
  onAddressSelect: (id: string | "new") => void;
  onToggleSaveNewAddress: () => void;
  onNewAddressTitleChange: (value: string) => void;
  onLegalAcceptedChange: (checked: boolean) => void;
  onLegalVersionResolved: (version: string) => void;
  onStoreOrdersBlocked: (message: string) => void;
  onCartItemsUnavailable: (
    message: string,
    items: CartUnavailableItem[],
  ) => void;
  onTurnstileToken: (token: string | null) => void;
  onTurnstileExpire: () => void;
  onTurnstileError: () => void;
}

export function CheckoutForm({
  form,
  isGuest,
  isAuthenticated,
  savedAddresses,
  selectedAddressId,
  saveNewAddress,
  newAddressTitle,
  activeAddressLimits,
  cardPaymentEnabled,
  validationErrors,
  firstNameInputRef,
  legalAccepted,
  legalResetNotice,
  legalPreviewPayload,
  effectiveLegalVersion,
  isStoreOrdersBlocked,
  turnstileRef,
  turnstileRequired,
  turnstileToken,
  loading,
  redirecting,
  isCalculatingCart,
  isSubmitDisabled,
  displayTotal,
  onSubmit,
  onChange,
  onAddressSelect,
  onToggleSaveNewAddress,
  onNewAddressTitleChange,
  onLegalAcceptedChange,
  onLegalVersionResolved,
  onStoreOrdersBlocked,
  onCartItemsUnavailable,
  onTurnstileToken,
  onTurnstileExpire,
  onTurnstileError,
}: CheckoutFormProps) {
  return (
    <form onSubmit={onSubmit} noValidate className="flex-1 space-y-8">
      <CheckoutPersonalInfoSection
        form={form}
        isGuest={isGuest}
        fullNameMaxLength={activeAddressLimits.fullName}
        phoneMaxLength={activeAddressLimits.phone}
        validationErrors={validationErrors}
        onChange={onChange}
        firstNameInputRef={firstNameInputRef}
      />

      <CheckoutAddressSection
        form={form}
        isAuthenticated={isAuthenticated}
        savedAddresses={savedAddresses}
        selectedAddressId={selectedAddressId}
        saveNewAddress={saveNewAddress}
        newAddressTitle={newAddressTitle}
        activeAddressLimits={activeAddressLimits}
        validationErrors={validationErrors}
        onAddressSelect={onAddressSelect}
        onChange={onChange}
        onToggleSaveNewAddress={onToggleSaveNewAddress}
        onNewAddressTitleChange={onNewAddressTitleChange}
      />

      <CheckoutPaymentMethodSection
        paymentMethod={form.paymentMethod}
        notes={form.notes}
        cardPaymentEnabled={cardPaymentEnabled}
        notesError={validationErrors.notes}
        onChange={onChange}
      />

      <CheckoutLegalConsent
        accepted={legalAccepted}
        onAcceptedChange={onLegalAcceptedChange}
        previewPayload={legalPreviewPayload}
        legalVersion={effectiveLegalVersion}
        onVersionResolved={onLegalVersionResolved}
        onStoreOrdersBlocked={onStoreOrdersBlocked}
        onCartItemsUnavailable={onCartItemsUnavailable}
        resetHint={
          legalResetNotice
            ? "Sipariş bilgileri değişti, lütfen sözleşmeleri yeniden onaylayın."
            : null
        }
        hasError={Boolean(validationErrors.legalConsent)}
        errorMessage={validationErrors.legalConsent}
      />

      {isGuest && (
        <TurnstileWidget
          ref={turnstileRef}
          action="checkout"
          onToken={onTurnstileToken}
          onExpire={onTurnstileExpire}
          onError={onTurnstileError}
          errorMessage={validationErrors.turnstile}
        />
      )}

      <CheckoutSubmitButton
        loading={loading}
        redirecting={redirecting}
        isCalculatingCart={isCalculatingCart}
        disabled={isSubmitDisabled}
        displayTotal={displayTotal}
        isStoreOrdersBlocked={isStoreOrdersBlocked}
        legalAccepted={legalAccepted}
        effectiveLegalVersion={effectiveLegalVersion}
        turnstileRequired={turnstileRequired}
        turnstileToken={turnstileToken}
      />
    </form>
  );
}
