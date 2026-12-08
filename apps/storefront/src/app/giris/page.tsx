"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  AuthAlert,
  AuthPageShell,
  AuthSubmitButton,
  EmailInputField,
  GoogleSignInSection,
  PasswordInputField,
} from "@/components/auth";
import { isApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { getSafeRedirectPath } from "@/lib/utils/safeRedirect";

const getErrorMessage = (error: unknown, fallback: string) => {
  return error instanceof Error && error.message ? error.message : fallback;
};

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login, loginWithGoogle } = useAuth();
  const returnUrl = searchParams.get("returnUrl");
  const resetSuccess = searchParams.get("reset") === "success";
  const registeredSuccess = searchParams.get("registered") === "true";

  const resolvePostLoginPath = () => {
    const storedRedirect =
      typeof window !== "undefined"
        ? sessionStorage.getItem("redirectAfterLogin")
        : null;
    if (storedRedirect && typeof window !== "undefined") {
      sessionStorage.removeItem("redirectAfterLogin");
    }
    return getSafeRedirectPath(returnUrl || storedRedirect, "/profil");
  };

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [isCredentialError, setIsCredentialError] = useState(false);

  const handleGoogleCredential = async (credential: string) => {
    setError("");
    setIsCredentialError(false);
    setLoading(true);
    try {
      await loginWithGoogle(credential);
      toast.success("Başarıyla giriş yapıldı!");
      router.replace(resolvePostLoginPath());
    } catch (err: unknown) {
      setError(
        getErrorMessage(
          err,
          "Google ile giriş başarısız. Lütfen tekrar deneyin.",
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsCredentialError(false);
    setLoading(true);

    try {
      await login(email.trim(), password);
      toast.success("Başarıyla giriş yapıldı!");
      router.replace(resolvePostLoginPath());
    } catch (err: unknown) {
      const credentialError =
        isApiError(err) &&
        (err.status === 400 || err.status === 401 || err.status === 422);
      setIsCredentialError(credentialError);
      setError(getErrorMessage(err, "E-posta veya şifre hatalı."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthPageShell title="Hoş Geldiniz" subtitle="Hesabınıza giriş yapın">
      {resetSuccess && !error && (
        <AuthAlert variant="success">
          Şifreniz başarıyla güncellendi. Yeni şifrenizle giriş yapabilirsiniz.
        </AuthAlert>
      )}

      {registeredSuccess && !resetSuccess && !error && (
        <AuthAlert variant="success">
          Hesabınız oluşturuldu. Doğrulama e-postası gönderdik, giriş
          yapabilirsiniz.
        </AuthAlert>
      )}

      {error && (
        <AuthAlert id="login-error" variant="error">
          {error}
        </AuthAlert>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        <EmailInputField
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (isCredentialError) setIsCredentialError(false);
          }}
          disabled={loading}
          ariaInvalid={isCredentialError}
          ariaDescribedBy={isCredentialError && error ? "login-error" : undefined}
        />

        <PasswordInputField
          id="password"
          label="Şifre"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (isCredentialError) setIsCredentialError(false);
          }}
          autoComplete="current-password"
          disabled={loading}
          ariaInvalid={isCredentialError}
          ariaDescribedBy={isCredentialError && error ? "login-error" : undefined}
          rightHeaderSlot={
            <Link
              href="/sifremi-unuttum"
              className="rounded-sm text-sm font-medium text-amber-700 transition-colors hover:text-amber-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              Şifremi unuttum
            </Link>
          }
        />

        <AuthSubmitButton
          loading={loading}
          loadingLabel="Giriş yapılıyor..."
          label="Giriş Yap"
        />
      </form>

      <GoogleSignInSection
        buttonText="signin_with"
        onCredential={handleGoogleCredential}
      />

      <div className="mt-8 text-center">
        <p className="text-stone-500">
          Hesabınız yok mu?{" "}
          <Link
            href="/kayit"
            className="font-medium text-amber-600 hover:text-amber-700"
          >
            Kayıt Ol
          </Link>
        </p>
      </div>
    </AuthPageShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-stone-50">
          <Loader2 className="h-8 w-8 animate-spin text-amber-600" />
        </div>
      }
    >
      <LoginPageContent />
    </Suspense>
  );
}
