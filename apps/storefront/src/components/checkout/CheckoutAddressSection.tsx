"use client";

import type { ChangeEvent } from "react";
import { CheckCircle, MapPin } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ADDRESS_FIELD_LIMITS } from "@/lib/address/limits";
import type { AddressResponse } from "@/lib/api";
import type { CheckoutFormFields } from "./utils/checkoutPayload";

interface CheckoutAddressLimits {
  address: number;
  city: number;
  district: number;
  postalCode: number;
}

interface CheckoutAddressSectionProps {
  form: CheckoutFormFields;
  isAuthenticated: boolean;
  savedAddresses: AddressResponse[];
  selectedAddressId: string | "new";
  saveNewAddress: boolean;
  newAddressTitle: string;
  activeAddressLimits: CheckoutAddressLimits;
  validationErrors: Record<string, string>;
  onAddressSelect: (id: string | "new") => void;
  onChange: (
    e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
  ) => void;
  onToggleSaveNewAddress: () => void;
  onNewAddressTitleChange: (value: string) => void;
}

export function CheckoutAddressSection({
  form,
  isAuthenticated,
  savedAddresses,
  selectedAddressId,
  saveNewAddress,
  newAddressTitle,
  activeAddressLimits,
  validationErrors,
  onAddressSelect,
  onChange,
  onToggleSaveNewAddress,
  onNewAddressTitleChange,
}: CheckoutAddressSectionProps) {
  const isAddressLocked =
    isAuthenticated && selectedAddressId !== "new" && savedAddresses.length > 0;

  return (
    <section
      aria-labelledby="checkout-address-heading"
      className="rounded-xl border border-stone-100 bg-white p-6 shadow-sm"
    >
      <h2
        id="checkout-address-heading"
        className="mb-5 flex items-center gap-2 text-lg font-semibold text-stone-900"
      >
        <MapPin className="h-5 w-5 text-amber-600" aria-hidden="true" />
        <span>Teslimat Adresi</span>
      </h2>

      {isAuthenticated && savedAddresses.length > 0 && (
        <div className="mb-6 space-y-3">
          <p className="text-sm font-medium text-stone-600">
            Kayıtlı Adreslerinizden Seçin
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {savedAddresses.map((addr) => {
              const isSelected = selectedAddressId === addr.id;
              return (
                <button
                  key={addr.id}
                  type="button"
                  onClick={() => onAddressSelect(addr.id)}
                  aria-pressed={isSelected}
                  className={`min-h-[64px] rounded-lg border p-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                    isSelected
                      ? "border-amber-500 bg-amber-50 ring-1 ring-amber-500"
                      : "border-stone-200 hover:border-stone-300"
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between font-medium text-stone-900">
                    <span>{addr.title}</span>
                    {isSelected && (
                      <CheckCircle
                        className="h-4 w-4 text-amber-600"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <p className="line-clamp-2 text-sm text-stone-500">
                    {addr.address}, {addr.district}/{addr.city}
                  </p>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => onAddressSelect("new")}
              aria-pressed={selectedAddressId === "new"}
              className={`flex min-h-[64px] items-center justify-center rounded-lg border p-3.5 font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                selectedAddressId === "new"
                  ? "border-amber-500 bg-amber-50 text-stone-900 ring-1 ring-amber-500"
                  : "border-stone-200 text-stone-700 hover:border-stone-300"
              }`}
            >
              + Yeni Adres Ekle
            </button>
          </div>
        </div>
      )}

      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="checkout-street" className="text-sm text-stone-700">
            Açık Adres <span className="text-rose-500" aria-hidden="true">*</span>
          </Label>
          <Input
            id="checkout-street"
            name="street"
            autoComplete="street-address"
            placeholder="Mahalle, sokak, bina ve daire numarası"
            maxLength={activeAddressLimits.address}
            value={form.street}
            onChange={onChange}
            disabled={isAddressLocked}
            required
            aria-required="true"
            aria-invalid={Boolean(validationErrors.street)}
            aria-describedby={
              validationErrors.street ? "checkout-street-error" : undefined
            }
            className={`min-h-[44px] ${validationErrors.street ? "border-rose-500 focus-visible:ring-rose-500" : ""}`}
          />
          {validationErrors.street && (
            <p
              id="checkout-street-error"
              role="alert"
              className="text-xs text-rose-600"
            >
              {validationErrors.street}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="checkout-district" className="text-sm text-stone-700">
              İlçe <span className="text-rose-500" aria-hidden="true">*</span>
            </Label>
            <Input
              id="checkout-district"
              name="district"
              autoComplete="address-level2"
              placeholder="İlçe"
              maxLength={activeAddressLimits.district}
              value={form.district}
              onChange={onChange}
              disabled={isAddressLocked}
              required
              aria-required="true"
              aria-invalid={Boolean(validationErrors.district)}
              aria-describedby={
                validationErrors.district ? "checkout-district-error" : undefined
              }
              className={`min-h-[44px] ${validationErrors.district ? "border-rose-500 focus-visible:ring-rose-500" : ""}`}
            />
            {validationErrors.district && (
              <p
                id="checkout-district-error"
                role="alert"
                className="text-xs text-rose-600"
              >
                {validationErrors.district}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="checkout-city" className="text-sm text-stone-700">
              Şehir <span className="text-rose-500" aria-hidden="true">*</span>
            </Label>
            <Input
              id="checkout-city"
              name="city"
              autoComplete="address-level1"
              placeholder="Şehir"
              maxLength={activeAddressLimits.city}
              value={form.city}
              onChange={onChange}
              disabled={isAddressLocked}
              required
              aria-required="true"
              aria-invalid={Boolean(validationErrors.city)}
              aria-describedby={
                validationErrors.city ? "checkout-city-error" : undefined
              }
              className={`min-h-[44px] ${validationErrors.city ? "border-rose-500 focus-visible:ring-rose-500" : ""}`}
            />
            {validationErrors.city && (
              <p
                id="checkout-city-error"
                role="alert"
                className="text-xs text-rose-600"
              >
                {validationErrors.city}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="checkout-postal-code" className="text-sm text-stone-700">
              Posta Kodu
            </Label>
            <Input
              id="checkout-postal-code"
              name="postalCode"
              autoComplete="postal-code"
              placeholder="Posta Kodu"
              maxLength={activeAddressLimits.postalCode}
              value={form.postalCode}
              onChange={onChange}
              disabled={isAddressLocked}
              aria-invalid={Boolean(validationErrors.postalCode)}
              aria-describedby={
                validationErrors.postalCode
                  ? "checkout-postal-code-error"
                  : undefined
              }
              className={`min-h-[44px] ${validationErrors.postalCode ? "border-rose-500 focus-visible:ring-rose-500" : ""}`}
            />
            {validationErrors.postalCode && (
              <p
                id="checkout-postal-code-error"
                role="alert"
                className="text-xs text-rose-600"
              >
                {validationErrors.postalCode}
              </p>
            )}
          </div>
        </div>
      </div>

      {isAuthenticated && selectedAddressId === "new" && (
        <div className="mt-6 border-t border-stone-100 pt-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              id="checkout-save-address"
              role="checkbox"
              aria-checked={saveNewAddress}
              onClick={onToggleSaveNewAddress}
              className="-ml-2.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <span
                className={`flex h-5 w-5 items-center justify-center rounded border-2 transition-colors ${
                  saveNewAddress
                    ? "border-amber-600 bg-amber-600"
                    : "border-stone-300 bg-white"
                }`}
              >
                {saveNewAddress && (
                  <CheckCircle
                    className="h-3.5 w-3.5 text-white"
                    aria-hidden="true"
                  />
                )}
              </span>
            </button>
            <Label
              htmlFor="checkout-save-address"
              className="cursor-pointer select-none text-sm text-stone-700"
            >
              Bu adresi sonraki alışverişlerim için kaydet
            </Label>
          </div>
          {saveNewAddress && (
            <div className="mt-3 ml-8 space-y-1.5">
              <Label
                htmlFor="checkout-new-address-title"
                className="text-xs text-stone-600"
              >
                Adres Başlığı
              </Label>
              <Input
                id="checkout-new-address-title"
                placeholder="Örn: Ev, İş"
                maxLength={ADDRESS_FIELD_LIMITS.title}
                value={newAddressTitle}
                onChange={(e) => onNewAddressTitleChange(e.target.value)}
                aria-invalid={Boolean(validationErrors.newAddressTitle)}
                aria-describedby={
                  validationErrors.newAddressTitle
                    ? "checkout-new-address-title-error"
                    : undefined
                }
                className={`min-h-[44px] max-w-xs ${validationErrors.newAddressTitle ? "border-rose-500 focus-visible:ring-rose-500" : ""}`}
              />
              {validationErrors.newAddressTitle && (
                <p
                  id="checkout-new-address-title-error"
                  role="alert"
                  className="text-xs text-rose-600"
                >
                  {validationErrors.newAddressTitle}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
