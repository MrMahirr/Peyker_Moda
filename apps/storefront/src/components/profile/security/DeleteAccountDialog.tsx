"use client";

import { useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { AlertTriangle, Loader2, X } from "lucide-react";
import { PasswordInputField } from "@/components/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRestoreFocus } from "@/hooks/useRestoreFocus";

const REQUIRED_CONFIRMATION = "HESABIMI SIL" as const;
const CONFIRMATION_DISPLAY = "HESABIMI SİL";
const CONFIRMATION_PLACEHOLDER = "HESABIMI SİL yazın";

function normalizeConfirmationInput(value: string): string {
  return value
    .trim()
    .toLocaleUpperCase("tr-TR")
    .normalize("NFC")
    .replace(/İ/g, "I");
}

interface DeleteAccountDialogProps {
  open: boolean;
  hasPassword: boolean;
  isDeleting: boolean;
  error: string | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: (params: {
    confirmation: "HESABIMI SIL";
    password?: string;
  }) => Promise<void>;
}

export function DeleteAccountDialog({
  open,
  hasPassword,
  isDeleting,
  error,
  onOpenChange,
  onConfirm,
}: DeleteAccountDialogProps) {
  const { onOpenAutoFocus, onCloseAutoFocus } = useRestoreFocus();
  const [confirmation, setConfirmation] = useState("");
  const [password, setPassword] = useState("");

  const handleOpenChange = (nextOpen: boolean) => {
    if (isDeleting) return;
    if (!nextOpen) {
      setConfirmation("");
      setPassword("");
    }
    onOpenChange(nextOpen);
  };

  const isConfirmationValid =
    normalizeConfirmationInput(confirmation) === REQUIRED_CONFIRMATION;
  const isPasswordValid = !hasPassword || password.length > 0;
  const canSubmit = isConfirmationValid && isPasswordValid && !isDeleting;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    await onConfirm({
      confirmation: REQUIRED_CONFIRMATION,
      ...(hasPassword ? { password } : {}),
    });
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={handleOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="no-print fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          onOpenAutoFocus={onOpenAutoFocus}
          onCloseAutoFocus={onCloseAutoFocus}
          className="no-print fixed top-1/2 left-1/2 z-50 w-full max-w-[min(28rem,calc(100%-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl focus:outline-none"
        >
          <form onSubmit={handleSubmit}>
            <div className="flex items-start justify-between gap-4 border-b border-stone-200 px-5 py-4 sm:px-6">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600">
                  <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <DialogPrimitive.Title className="font-serif text-lg font-bold text-stone-900">
                    Hesabı Kalıcı Olarak Sil
                  </DialogPrimitive.Title>
                  <DialogPrimitive.Description className="text-sm leading-relaxed text-stone-600">
                    Bu işlem geri alınamaz. Kişisel verileriniz anonimleştirilir
                    ve tüm cihazlardaki oturumlarınız sonlandırılır.
                  </DialogPrimitive.Description>
                </div>
              </div>

              <DialogPrimitive.Close
                aria-label="Kapat"
                disabled={isDeleting}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:pointer-events-none disabled:opacity-50"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </DialogPrimitive.Close>
            </div>

            <div className="space-y-4 px-5 py-5 sm:px-6">
              {error && (
                <div
                  id="delete-account-error"
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm leading-relaxed text-rose-700"
                >
                  {error}
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="delete-account-confirmation">
                  Onaylamak için{" "}
                  <span className="font-mono font-bold text-rose-700">
                    {CONFIRMATION_DISPLAY}
                  </span>{" "}
                  yazın{" "}
                  <span className="text-rose-600" aria-hidden="true">
                    *
                  </span>
                </Label>
                <Input
                  id="delete-account-confirmation"
                  value={confirmation}
                  onChange={(e) => setConfirmation(e.target.value)}
                  placeholder={CONFIRMATION_PLACEHOLDER}
                  autoComplete="off"
                  disabled={isDeleting}
                  aria-required="true"
                  aria-invalid={Boolean(error) || undefined}
                  aria-describedby={error ? "delete-account-error" : undefined}
                  className="h-11 border-stone-200 bg-stone-50 font-mono"
                  required
                />
              </div>

              {hasPassword && (
                <PasswordInputField
                  id="delete-account-password"
                  name="deleteAccountPassword"
                  label="Mevcut Şifreniz"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  disabled={isDeleting}
                  ariaInvalid={Boolean(error)}
                  ariaDescribedBy={error ? "delete-account-error" : undefined}
                  compact
                />
              )}
            </div>

            <div className="flex flex-col-reverse gap-2.5 border-t border-stone-200 bg-stone-50 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
              <Button
                type="button"
                variant="outline"
                disabled={isDeleting}
                onClick={() => handleOpenChange(false)}
                className="min-h-[44px] border-stone-300 bg-white text-stone-800 hover:bg-stone-100"
              >
                Vazgeç
              </Button>
              <Button
                type="submit"
                disabled={!canSubmit}
                className="min-h-[44px] gap-2 bg-rose-600 text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isDeleting ? (
                  <>
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Siliniyor...</span>
                  </>
                ) : (
                  <span>Hesabımı Sil</span>
                )}
              </Button>
            </div>
          </form>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
