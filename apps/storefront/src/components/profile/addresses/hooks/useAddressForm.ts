import { useState } from "react";
import type { AddressPayload } from "@/lib/api";
import {
  validateSaveAddressLimits,
  type SaveAddressValidationErrors,
} from "@/lib/address/limits";
import { Address, AddressFormData, EMPTY_ADDRESS_FORM } from "../types";

export function buildAddressPayload(
  formData: AddressFormData,
  options?: { isDefault?: boolean },
): AddressPayload {
  const payload: AddressPayload = {
    title: formData.title.trim(),
    fullName: formData.fullName.trim(),
    phone: formData.phone.trim(),
    address: formData.address.trim(),
    city: formData.city.trim(),
    district: formData.district.trim(),
    type: formData.type === "work" ? "work" : "home",
  };

  const trimmedPostalCode = formData.postalCode.trim();
  if (trimmedPostalCode) {
    payload.postalCode = trimmedPostalCode;
  }

  if (typeof options?.isDefault === "boolean") {
    payload.isDefault = options.isDefault;
  }

  return payload;
}

export function useAddressForm() {
  const [isOpen, setIsOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<AddressFormData>(EMPTY_ADDRESS_FORM);
  const [validationErrors, setValidationErrors] =
    useState<SaveAddressValidationErrors>({});

  const openCreateForm = () => {
    setFormData(EMPTY_ADDRESS_FORM);
    setValidationErrors({});
    setEditingId(null);
    setIsOpen(true);
  };

  const openEditForm = (address: Address) => {
    setFormData({
      title: address.title ?? "",
      fullName: address.fullName ?? "",
      phone: address.phone ?? "",
      address: address.address ?? "",
      city: address.city ?? "",
      district: address.district ?? "",
      postalCode: address.postalCode ?? "",
      type: address.type === "work" ? "work" : "home",
    });
    setValidationErrors({});
    setEditingId(address.id);
    setIsOpen(true);
  };

  const closeForm = () => {
    setIsOpen(false);
    setEditingId(null);
    setFormData(EMPTY_ADDRESS_FORM);
    setValidationErrors({});
  };

  const updateField = <Key extends keyof AddressFormData>(
    field: Key,
    value: AddressFormData[Key],
  ) => {
    setFormData((currentData) => ({
      ...currentData,
      [field]: value,
    }));
    const fieldName: keyof AddressFormData = field;
    if (fieldName !== "type") {
      setValidationErrors((prev) =>
        prev[fieldName] ? { ...prev, [fieldName]: undefined } : prev,
      );
    }
  };

  const validateForm = (): SaveAddressValidationErrors => {
    const errors = validateSaveAddressLimits(formData);
    setValidationErrors(errors);
    return errors;
  };

  return {
    isOpen,
    editingId,
    formData,
    validationErrors,
    openCreateForm,
    openEditForm,
    closeForm,
    updateField,
    validateForm,
  };
}
