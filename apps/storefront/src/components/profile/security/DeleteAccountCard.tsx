"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { isApiError, storeApi, type StoreCustomer } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { DeleteAccountDialog } from "./DeleteAccountDialog";

interface DeleteAccountCardProps {
  customer: StoreCustomer;
}

export function DeleteAccountCard({ customer }: DeleteAccountCardProps) {
  const router = useRouter();
  const { clearAfterAccountDeletion } = useAuth();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleOpenChange = (nextOpen: boolean) => {
    setDialogOpen(nextOpen);
    if (!nextOpen) {
      setError(null);
    }
  };

  const handleConfirmDelete = async (params: {
    confirmation: "HESABIMI SIL";
    password?: string;
  }) => {
    setIsDeleting(true);
    setError(null);

    try {
      await storeApi.deleteAccount(params);
      setDialogOpen(false);
      clearAfterAccountDeletion();
      toast.success("Hesabınız başarıyla silindi.");
      router.replace("/");
    } catch (caught: unknown) {
      const message = isApiError(caught)
        ? caught.message
        : caught instanceof Error && caught.message
          ? caught.message
          : "Hesabınız şu anda silinemedi. Lütfen tekrar deneyin.";
      setError(message);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <section className="rounded-xl border border-rose-200/80 bg-rose-50/40 p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-700">
              <Trash2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-serif text-lg font-bold text-stone-900">
                Hesabı Sil
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-stone-600">
                Hesabınızı kalıcı olarak silebilirsiniz. Devam eden siparişiniz
                veya açık iade talebiniz bulunuyorsa hesap silme işlemi
                tamamlanamaz.
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setError(null);
              setDialogOpen(true);
            }}
            className="min-h-[44px] shrink-0 gap-2 border-rose-300 bg-white text-rose-700 hover:bg-rose-600 hover:text-white"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Hesabı Sil
          </Button>
        </div>
      </section>

      <DeleteAccountDialog
        open={dialogOpen}
        hasPassword={customer.hasPassword}
        isDeleting={isDeleting}
        error={error}
        onOpenChange={handleOpenChange}
        onConfirm={handleConfirmDelete}
      />
    </>
  );
}
