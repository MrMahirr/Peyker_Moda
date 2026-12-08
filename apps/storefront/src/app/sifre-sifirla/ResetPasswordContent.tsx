"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import {
  AuthAlert,
  AuthPageShell,
  AuthSubmitButton,
  PasswordInputField,
  PasswordStrengthIndicator,
  useSanitizedUrlToken,
} from "@/components/auth";
import { Button } from "@/components/ui/button";
import { isApiError, storeApi } from "@/lib/api";
import { expireAuthSession } from "@/lib/api/http";
import { getAccessToken } from "@/lib/auth/tokenStore";

const INVALID_TOKEN_MESSAGE =
  "Bağlantı geçersiz veya süresi dolmuş. Yeniden şifre sıfırlama isteyin.";

export function ResetPasswordContent() {
  const router = useRouter();
  const token = useSanitizedUrlToken("token");

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [isTokenError, setIsTokenError] = useState(false);

  if (!token) {
    return (
      <AuthPageShell
        title="Geçersiz Bağlantı"
        subtitle="Şifre sıfırlama bağlantısı eksik veya hatalı."
        icon={<AlertCircle className="h-6 w-6 text-rose-600" aria-hidden="true" />}
      >
        <AuthAlert variant="error">{INVALID_TOKEN_MESSAGE}</AuthAlert>

        <div className="space-y-3">
          <Button
            asChild
            className="h-12 w-full bg-stone-900 text-base font-medium text-white hover:bg-amber-600"
          >
            <Link href="/sifremi-unuttum">Yeni Bağlantı İste</Link>
          </Button>
          <div className="text-center">
            <Link
              href="/giris"
              className="inline-flex items-center gap-1.5 rounded-sm text-sm font-medium text-stone-600 transition-colors hover:text-amber-700"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Giriş sayfasına dön
            </Link>
          </div>
        </div>
      </AuthPageShell>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsTokenError(false);

    if (password.length < 8) {
      setError("Şifreniz en az 8 karakter olmalıdır.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Şifreler eşleşmiyor.");
      return;
    }

    setLoading(true);
    try {
      await storeApi.resetPassword(token, password);

      if (getAccessToken()) {
        expireAuthSession();
      }

      toast.success(
        "Şifreniz başarıyla güncellendi. Yeni şifrenizle giriş yapabilirsiniz.",
      );
      router.replace("/giris?reset=success");
    } catch (caught: unknown) {
      if (isApiError(caught) && caught.status === 400) {
        setIsTokenError(true);
        setError(caught.message || INVALID_TOKEN_MESSAGE);
      } else {
        setError(
          caught instanceof Error && caught.message
            ? caught.message
            : INVALID_TOKEN_MESSAGE,
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthPageShell
      title="Yeni Şifre Belirle"
      subtitle="Hesabınız için güçlü ve güvenli bir şifre oluşturun."
      icon={<ShieldCheck className="h-6 w-6" aria-hidden="true" />}
    >
      {error && (
        <AuthAlert variant="error">
          <p>{error}</p>
          {isTokenError && (
            <p className="mt-2">
              <Link
                href="/sifremi-unuttum"
                className="font-semibold text-amber-800 underline underline-offset-4 hover:text-amber-950"
              >
                Yeni şifre sıfırlama bağlantısı iste
              </Link>
            </p>
          )}
        </AuthAlert>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <PasswordInputField
            id="new-password"
            name="password"
            label="Yeni Şifre"
            placeholder="En az 8 karakter"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={8}
            autoComplete="new-password"
            disabled={loading}
          />
          <PasswordStrengthIndicator password={password} />
        </div>

        <PasswordInputField
          id="confirm-new-password"
          name="confirmPassword"
          label="Yeni Şifre Tekrar"
          placeholder="Şifrenizi tekrar girin"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          minLength={8}
          autoComplete="new-password"
          disabled={loading}
        />

        <AuthSubmitButton
          loading={loading}
          loadingLabel="Şifre güncelleniyor..."
          label="Şifremi Güncelle"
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
