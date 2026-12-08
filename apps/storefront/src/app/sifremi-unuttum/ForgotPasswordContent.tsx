"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, KeyRound, MailCheck } from "lucide-react";
import {
  AuthAlert,
  AuthPageShell,
  AuthSubmitButton,
  EmailInputField,
} from "@/components/auth";
import { Button } from "@/components/ui/button";
import { isApiError, storeApi } from "@/lib/api";

const FORGOT_PASSWORD_SUCCESS_MESSAGE =
  "Hesabınız varsa e-postanıza bir bağlantı gönderdik. Mağazadan alışveriş yaptıysanız bu bağlantıyla şifre oluşturabilirsiniz.";

export function ForgotPasswordContent() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Lütfen e-posta adresinizi girin.");
      return;
    }

    setLoading(true);
    try {
      await storeApi.forgotPassword(trimmedEmail);
      setSubmitted(true);
    } catch (caught: unknown) {
      if (isApiError(caught) && caught.status === 429) {
        setError(
          caught.message ||
            "Çok fazla istek gönderdiniz. Lütfen bir süre sonra tekrar deneyin.",
        );
      } else {
        setError(
          caught instanceof Error && caught.message
            ? caught.message
            : "İstek gönderilemedi. Lütfen tekrar deneyin.",
        );
      }
    } finally {
      setLoading(false);
    }
  };

  if (submitted) {
    return (
      <AuthPageShell
        title="E-postanızı Kontrol Edin"
        subtitle="Şifre sıfırlama bağlantısı gönderildi"
        icon={<MailCheck className="h-6 w-6" aria-hidden="true" />}
      >
        <AuthAlert variant="success">
          {FORGOT_PASSWORD_SUCCESS_MESSAGE}
        </AuthAlert>

        <div className="space-y-3">
          <Button
            asChild
            className="h-12 w-full bg-stone-900 text-base font-medium text-white hover:bg-amber-600"
          >
            <Link href="/giris">Giriş Sayfasına Dön</Link>
          </Button>
          <button
            type="button"
            onClick={() => {
              setSubmitted(false);
              setError("");
            }}
            className="w-full rounded-lg py-2.5 text-center text-sm font-medium text-stone-600 transition-colors hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            Farklı bir e-posta adresi dene
          </button>
        </div>
      </AuthPageShell>
    );
  }

  return (
    <AuthPageShell
      title="Şifremi Unuttum"
      subtitle="E-posta adresinizi girin, şifre sıfırlama bağlantısı gönderelim."
      icon={<KeyRound className="h-6 w-6" aria-hidden="true" />}
    >
      {error && (
        <AuthAlert id="forgot-password-error" variant="error">
          {error}
        </AuthAlert>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        <EmailInputField
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={loading}
          ariaInvalid={Boolean(error)}
          ariaDescribedBy={error ? "forgot-password-error" : undefined}
        />

        <AuthSubmitButton
          loading={loading}
          loadingLabel="Gönderiliyor..."
          label="Bağlantı Gönder"
        />
      </form>

      <div className="mt-8 text-center">
        <Link
          href="/giris"
          className="inline-flex items-center gap-1.5 rounded-sm text-sm font-medium text-stone-600 transition-colors hover:text-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Giriş sayfasına dön
        </Link>
      </div>
    </AuthPageShell>
  );
}
