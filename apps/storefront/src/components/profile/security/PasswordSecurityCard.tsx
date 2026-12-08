"use client";

import { useState } from "react";
import { KeyRound, Loader2, MailCheck } from "lucide-react";
import { toast } from "sonner";
import {
  AuthAlert,
  PasswordInputField,
  PasswordStrengthIndicator,
} from "@/components/auth";
import { Button } from "@/components/ui/button";
import { isApiError, storeApi, type StoreCustomer } from "@/lib/api";

interface PasswordSecurityCardProps {
  customer: StoreCustomer;
}

export function PasswordSecurityCard({ customer }: PasswordSecurityCardProps) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    newPassword?: string;
    confirmPassword?: string;
  }>({});
  const [showFallbackCreateLink, setShowFallbackCreateLink] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);

  const [sendingCreateLink, setSendingCreateLink] = useState(false);
  const [createLinkSent, setCreateLinkSent] = useState(false);
  const [createLinkError, setCreateLinkError] = useState<string | null>(null);

  const handleSendPasswordCreateLink = async () => {
    if (!customer.email || sendingCreateLink) return;

    setCreateLinkError(null);
    setSendingCreateLink(true);
    try {
      await storeApi.forgotPassword(customer.email);
      setCreateLinkSent(true);
      toast.success("Şifre oluşturma bağlantısı e-posta adresinize gönderildi.");
    } catch (caught: unknown) {
      const message = isApiError(caught)
        ? caught.message
        : caught instanceof Error && caught.message
          ? caught.message
          : "Bağlantı gönderilemedi. Lütfen tekrar deneyin.";
      setCreateLinkError(message);
      toast.error(message);
    } finally {
      setSendingCreateLink(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setShowFallbackCreateLink(false);
    setSuccess(null);

    if (newPassword.length < 8) {
      const msg = "Yeni şifreniz en az 8 karakter olmalıdır.";
      setFieldErrors({ newPassword: msg });
      document.getElementById("security-new-password")?.focus();
      return;
    }

    if (newPassword !== confirmPassword) {
      const msg = "Yeni şifreler eşleşmiyor.";
      setFieldErrors({ confirmPassword: msg });
      document.getElementById("security-confirm-password")?.focus();
      return;
    }

    if (currentPassword === newPassword) {
      const msg = "Yeni şifreniz mevcut şifrenizden farklı olmalıdır.";
      setFieldErrors({ newPassword: msg });
      document.getElementById("security-new-password")?.focus();
      return;
    }

    setSubmitting(true);
    try {
      await storeApi.changePassword({
        currentPassword,
        newPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      const message =
        "Şifreniz başarıyla güncellendi. Diğer cihazlardaki oturumlarınız kapatıldı.";
      setSuccess(message);
      toast.success(message);
    } catch (caught: unknown) {
      const message = isApiError(caught)
        ? caught.message
        : caught instanceof Error && caught.message
          ? caught.message
          : "Şifre güncellenemedi. Lütfen bilgilerinizi kontrol edin.";
      if (
        isApiError(caught) &&
        caught.status === 400 &&
        message.toLocaleLowerCase("tr-TR").includes("şifre yok")
      ) {
        setShowFallbackCreateLink(true);
      }
      setError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  if (!customer.hasPassword) {
    return (
      <section className="rounded-xl border border-stone-200/80 bg-stone-50/60 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-700">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="flex-1 space-y-3">
            <div>
              <h3 className="font-serif text-lg font-bold text-stone-900">
                Şifre Oluştur
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-stone-600">
                Hesabınızda henüz bir şifre tanımlı değil.{" "}
                <span className="font-medium text-stone-800">
                  {customer.email}
                </span>{" "}
                adresine şifre oluşturma bağlantısı göndererek hesabınız için
                şifre belirleyebilirsiniz.
              </p>
            </div>

            {createLinkError && (
              <AuthAlert variant="error" className="mb-0">
                {createLinkError}
              </AuthAlert>
            )}

            {createLinkSent && (
              <AuthAlert variant="success" className="mb-0">
                <span className="inline-flex items-center gap-2">
                  <MailCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    E-posta adresinize ({customer.email}) şifre oluşturma
                    bağlantısı gönderdik. Gelen kutunuzu kontrol edin.
                  </span>
                </span>
              </AuthAlert>
            )}

            <div>
              <Button
                type="button"
                onClick={() => void handleSendPasswordCreateLink()}
                disabled={sendingCreateLink}
                className="min-h-[44px] bg-stone-900 text-white hover:bg-amber-600"
              >
                {sendingCreateLink ? (
                  <>
                    <Loader2
                      className="mr-2 h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                    Gönderiliyor...
                  </>
                ) : createLinkSent ? (
                  "Bağlantıyı Yeniden Gönder"
                ) : (
                  "Şifre Oluştur"
                )}
              </Button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-xl border border-stone-200/80 bg-stone-50/60 p-5 sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-stone-900 text-white">
          <KeyRound className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h3 className="font-serif text-lg font-bold text-stone-900">
            Şifre Değiştir
          </h3>
          <p className="mt-1 text-sm text-stone-600">
            Şifrenizi güncellediğinizde mevcut cihazınız hariç diğer tüm
            cihazlardaki oturumlar kapatılır.
          </p>
        </div>
      </div>

      {error && (
        <AuthAlert id="password-change-error" variant="error" className="mb-5">
          <p>{error}</p>
          {showFallbackCreateLink && (
            <div className="mt-3">
              <Button
                type="button"
                size="sm"
                onClick={() => void handleSendPasswordCreateLink()}
                disabled={sendingCreateLink}
                className="bg-stone-900 text-white hover:bg-amber-600"
              >
                {sendingCreateLink
                  ? "Gönderiliyor..."
                  : "Şifre Oluşturma Bağlantısı Gönder"}
              </Button>
            </div>
          )}
        </AuthAlert>
      )}

      {success && (
        <AuthAlert variant="success" className="mb-5">
          {success}
        </AuthAlert>
      )}

      <form onSubmit={handleChangePassword} className="space-y-4">
        <PasswordInputField
          id="security-current-password"
          name="currentPassword"
          label="Mevcut Şifre"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          autoComplete="current-password"
          disabled={submitting}
          ariaInvalid={
            Boolean(error) &&
            !fieldErrors.newPassword &&
            !fieldErrors.confirmPassword
          }
          ariaDescribedBy={
            error && !fieldErrors.newPassword && !fieldErrors.confirmPassword
              ? "password-change-error"
              : undefined
          }
          inputClassName="bg-white"
          compact
        />

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <PasswordInputField
              id="security-new-password"
              name="newPassword"
              label="Yeni Şifre"
              placeholder="En az 8 karakter"
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                if (fieldErrors.newPassword) {
                  setFieldErrors((prev) => ({
                    ...prev,
                    newPassword: undefined,
                  }));
                }
              }}
              minLength={8}
              autoComplete="new-password"
              disabled={submitting}
              error={fieldErrors.newPassword}
              inputClassName="bg-white"
              compact
            />
            <PasswordStrengthIndicator password={newPassword} />
          </div>

          <PasswordInputField
            id="security-confirm-password"
            name="confirmPassword"
            label="Yeni Şifre Tekrar"
            placeholder="Yeni şifrenizi tekrar girin"
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              if (fieldErrors.confirmPassword) {
                setFieldErrors((prev) => ({
                  ...prev,
                  confirmPassword: undefined,
                }));
              }
            }}
            minLength={8}
            autoComplete="new-password"
            disabled={submitting}
            error={fieldErrors.confirmPassword}
            inputClassName="bg-white"
            compact
          />
        </div>

        <div className="flex justify-end pt-2">
          <Button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] min-w-[160px] bg-stone-900 text-white hover:bg-amber-600"
          >
            {submitting ? (
              <>
                <Loader2
                  className="mr-2 h-4 w-4 animate-spin"
                  aria-hidden="true"
                />
                Güncelleniyor...
              </>
            ) : (
              "Şifreyi Güncelle"
            )}
          </Button>
        </div>
      </form>
    </section>
  );
}
