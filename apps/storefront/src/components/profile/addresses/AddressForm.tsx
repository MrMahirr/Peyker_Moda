"use client";

import { FormEvent } from "react";
import { motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ADDRESS_FIELD_LIMITS,
  type SaveAddressValidationErrors,
} from "@/lib/address/limits";
import { AddressFormData } from "./types";
import { AddressTypeSelector } from "./AddressTypeSelector";

interface AddressFormProps {
  formData: AddressFormData;
  editingId: string | null;
  saving?: boolean;
  validationErrors?: SaveAddressValidationErrors;
  onSubmit: () => void;
  onCancel: () => void;
  onFieldChange: <Key extends keyof AddressFormData>(
    field: Key,
    value: AddressFormData[Key],
  ) => void;
}

export function AddressForm({
  formData,
  editingId,
  saving = false,
  validationErrors = {},
  onSubmit,
  onCancel,
  onFieldChange,
}: AddressFormProps) {
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit();
  };

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      className="bg-white rounded-xl p-6 shadow-sm border border-stone-100 mb-6"
    >
      <h3 className="text-lg font-bold mb-4">
        {editingId ? "Adresi Düzenle" : "Yeni Adres Ekle"}
      </h3>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="title">
              Adres Başlığı{" "}
              <span className="text-rose-600" aria-hidden="true">
                *
              </span>
            </Label>
            <Input
              id="title"
              placeholder="Örn: Ev Adresim"
              maxLength={ADDRESS_FIELD_LIMITS.title}
              value={formData.title}
              onChange={(event) => onFieldChange("title", event.target.value)}
              aria-required="true"
              aria-invalid={Boolean(validationErrors.title)}
              aria-describedby={
                validationErrors.title ? "address-title-error" : undefined
              }
              className={validationErrors.title ? "border-rose-500" : undefined}
              required
            />
            {validationErrors.title && (
              <p
                id="address-title-error"
                role="alert"
                className="text-xs text-rose-600"
              >
                {validationErrors.title}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <span
              id="address-type-label"
              className="block text-sm leading-none font-medium select-none"
            >
              Adres Tipi
            </span>
            <AddressTypeSelector
              labelledBy="address-type-label"
              value={formData.type}
              onChange={(type) => onFieldChange("type", type)}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="fullName">
              Ad Soyad{" "}
              <span className="text-rose-600" aria-hidden="true">
                *
              </span>
            </Label>
            <Input
              id="fullName"
              autoComplete="name"
              placeholder="Ad Soyad"
              maxLength={ADDRESS_FIELD_LIMITS.fullName}
              value={formData.fullName}
              onChange={(event) =>
                onFieldChange("fullName", event.target.value)
              }
              aria-required="true"
              aria-invalid={Boolean(validationErrors.fullName)}
              aria-describedby={
                validationErrors.fullName ? "address-fullname-error" : undefined
              }
              className={
                validationErrors.fullName ? "border-rose-500" : undefined
              }
              required
            />
            {validationErrors.fullName && (
              <p
                id="address-fullname-error"
                role="alert"
                className="text-xs text-rose-600"
              >
                {validationErrors.fullName}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="phone">
              Telefon{" "}
              <span className="text-rose-600" aria-hidden="true">
                *
              </span>
            </Label>
            <Input
              id="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="+90 555 123 4567"
              maxLength={ADDRESS_FIELD_LIMITS.phone}
              value={formData.phone}
              onChange={(event) => onFieldChange("phone", event.target.value)}
              aria-required="true"
              aria-invalid={Boolean(validationErrors.phone)}
              aria-describedby={
                validationErrors.phone ? "address-phone-error" : undefined
              }
              className={validationErrors.phone ? "border-rose-500" : undefined}
              required
            />
            {validationErrors.phone && (
              <p
                id="address-phone-error"
                role="alert"
                className="text-xs text-rose-600"
              >
                {validationErrors.phone}
              </p>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="address">
            Açık Adres{" "}
            <span className="text-rose-600" aria-hidden="true">
              *
            </span>
          </Label>
          <Input
            id="address"
            autoComplete="street-address"
            placeholder="Mahalle, sokak, bina no, daire no"
            maxLength={ADDRESS_FIELD_LIMITS.address}
            value={formData.address}
            onChange={(event) => onFieldChange("address", event.target.value)}
            aria-required="true"
            aria-invalid={Boolean(validationErrors.address)}
            aria-describedby={
              validationErrors.address ? "address-street-error" : undefined
            }
            className={validationErrors.address ? "border-rose-500" : undefined}
            required
          />
          {validationErrors.address && (
            <p
              id="address-street-error"
              role="alert"
              className="text-xs text-rose-600"
            >
              {validationErrors.address}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-2">
            <Label htmlFor="city">
              İl{" "}
              <span className="text-rose-600" aria-hidden="true">
                *
              </span>
            </Label>
            <Input
              id="city"
              autoComplete="address-level1"
              placeholder="İstanbul"
              maxLength={ADDRESS_FIELD_LIMITS.city}
              value={formData.city}
              onChange={(event) => onFieldChange("city", event.target.value)}
              aria-required="true"
              aria-invalid={Boolean(validationErrors.city)}
              aria-describedby={
                validationErrors.city ? "address-city-error" : undefined
              }
              className={validationErrors.city ? "border-rose-500" : undefined}
              required
            />
            {validationErrors.city && (
              <p
                id="address-city-error"
                role="alert"
                className="text-xs text-rose-600"
              >
                {validationErrors.city}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="district">
              İlçe{" "}
              <span className="text-rose-600" aria-hidden="true">
                *
              </span>
            </Label>
            <Input
              id="district"
              autoComplete="address-level2"
              placeholder="Kadıköy"
              maxLength={ADDRESS_FIELD_LIMITS.district}
              value={formData.district}
              onChange={(event) =>
                onFieldChange("district", event.target.value)
              }
              aria-required="true"
              aria-invalid={Boolean(validationErrors.district)}
              aria-describedby={
                validationErrors.district ? "address-district-error" : undefined
              }
              className={
                validationErrors.district ? "border-rose-500" : undefined
              }
              required
            />
            {validationErrors.district && (
              <p
                id="address-district-error"
                role="alert"
                className="text-xs text-rose-600"
              >
                {validationErrors.district}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="postalCode">Posta Kodu</Label>
            <Input
              id="postalCode"
              autoComplete="postal-code"
              placeholder="34000"
              maxLength={ADDRESS_FIELD_LIMITS.postalCode}
              value={formData.postalCode}
              onChange={(event) =>
                onFieldChange("postalCode", event.target.value)
              }
              aria-invalid={Boolean(validationErrors.postalCode)}
              aria-describedby={
                validationErrors.postalCode
                  ? "address-postalcode-error"
                  : undefined
              }
              className={
                validationErrors.postalCode ? "border-rose-500" : undefined
              }
            />
            {validationErrors.postalCode && (
              <p
                id="address-postalcode-error"
                role="alert"
                className="text-xs text-rose-600"
              >
                {validationErrors.postalCode}
              </p>
            )}
          </div>
        </div>

        <div className="flex gap-3 pt-4">
          <Button
            type="submit"
            disabled={saving}
            className="bg-stone-900 hover:bg-amber-600 text-white"
          >
            {saving && (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            {editingId ? "Güncelle" : "Kaydet"}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={saving}
          >
            İptal
          </Button>
        </div>
      </form>
    </motion.div>
  );
}
