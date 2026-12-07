"use client";

import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { AddressForm } from "./addresses/AddressForm";
import { AddressList } from "./addresses/AddressList";
import { AddressesHeader } from "./addresses/AddressesHeader";
import { AddressesLoadingState } from "./addresses/AddressesLoadingState";
import { EmptyAddressesState } from "./addresses/EmptyAddressesState";
import { useAddressForm } from "./addresses/hooks/useAddressForm";
import { useAddresses } from "./addresses/hooks/useAddresses";

export default function AddressesContent() {
  const {
    addresses,
    loading,
    saving,
    error,
    refetch,
    saveAddress,
    deleteAddress,
    setDefaultAddress,
  } = useAddresses();
  const {
    isOpen,
    editingId,
    formData,
    validationErrors,
    openCreateForm,
    openEditForm,
    closeForm,
    updateField,
    validateForm,
  } = useAddressForm();

  const handleSubmit = async () => {
    const errors = validateForm();
    const firstError = Object.values(errors).find(Boolean);
    if (firstError) {
      toast.error(firstError);
      return;
    }

    const saved = await saveAddress(formData, editingId);
    if (saved) {
      closeForm();
    }
  };

  if (loading) return <AddressesLoadingState />;

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center space-y-3"
      >
        <p className="text-sm font-medium text-rose-700">
          {error.message || "Adresler yüklenirken bir hata oluştu."}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void refetch()}
          className="border-rose-200 bg-white text-rose-700 hover:bg-rose-100"
        >
          Tekrar Dene
        </Button>
      </div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
      <AddressesHeader isFormOpen={isOpen} onAddClick={openCreateForm} />

      <AnimatePresence>
        {isOpen && (
          <AddressForm
            formData={formData}
            editingId={editingId}
            saving={saving}
            validationErrors={validationErrors}
            onSubmit={handleSubmit}
            onCancel={closeForm}
            onFieldChange={updateField}
          />
        )}
      </AnimatePresence>

      {addresses.length === 0 && !isOpen ? (
        <EmptyAddressesState onAddClick={openCreateForm} />
      ) : (
        <AddressList
          addresses={addresses}
          onEdit={openEditForm}
          onDelete={deleteAddress}
          onSetDefault={setDefaultAddress}
        />
      )}
    </motion.div>
  );
}
