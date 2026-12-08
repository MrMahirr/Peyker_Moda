import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { isApiError, storeApi } from "@/lib/api";
import { validateSaveAddressLimits } from "@/lib/address/limits";
import { Address, AddressFormData } from "../types";
import { buildAddressPayload } from "./useAddressForm";

function getErrorMessage(error: unknown, fallback: string): string {
  if (isApiError(error) && error.message) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function useAddresses() {
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const fetchAddresses = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const data = await storeApi.getAddresses();
      setAddresses(data as Address[]);
    } catch (caughtError) {
      const normalizedError =
        caughtError instanceof Error
          ? caughtError
          : new Error("Adresler yüklenemedi.");
      setError(normalizedError);
      console.error("Failed to load addresses:", caughtError);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAddresses();
  }, [fetchAddresses]);

  const saveAddress = useCallback(
    async (
      formData: AddressFormData,
      editingId: string | null,
    ): Promise<boolean> => {
      const validationErrors = validateSaveAddressLimits(formData);
      const firstValidationError = Object.values(validationErrors).find(Boolean);
      if (firstValidationError) {
        toast.error(firstValidationError);
        return false;
      }

      setSaving(true);
      try {
        if (editingId) {
          await storeApi.updateAddress(editingId, buildAddressPayload(formData));
          toast.success("Adres güncellendi.");
        } else {
          await storeApi.addAddress(
            buildAddressPayload(formData, {
              isDefault: addresses.length === 0,
            }),
          );
          toast.success("Yeni adres eklendi.");
        }

        await fetchAddresses();
        return true;
      } catch (caughtError) {
        toast.error(
          getErrorMessage(
            caughtError,
            editingId ? "Adres güncellenemedi." : "Adres eklenemedi.",
          ),
        );
        return false;
      } finally {
        setSaving(false);
      }
    },
    [addresses.length, fetchAddresses],
  );

  const deleteAddress = useCallback(async (id: string) => {
    try {
      await storeApi.deleteAddress(id);
      setAddresses((currentAddresses) =>
        currentAddresses.filter((address) => address.id !== id),
      );
      toast.success("Adres silindi.");
    } catch (caughtError) {
      toast.error(getErrorMessage(caughtError, "Adres silinemedi."));
    }
  }, []);

  const setDefaultAddress = useCallback(
    async (id: string) => {
      try {
        await storeApi.setDefaultAddress(id);
        await fetchAddresses();
        toast.success("Varsayılan adres güncellendi.");
      } catch (caughtError) {
        toast.error(
          getErrorMessage(caughtError, "Varsayılan adres güncellenemedi."),
        );
      }
    },
    [fetchAddresses],
  );

  return {
    addresses,
    loading,
    saving,
    error,
    refetch: fetchAddresses,
    saveAddress,
    deleteAddress,
    setDefaultAddress,
  };
}
