"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Loader2, MailCheck } from "lucide-react";
import {
  AuthAlert,
  AuthPageShell,
  useResendVerificationEmail,
  useSanitizedUrlToken,
} from "@/components/auth";
import { Button } from "@/components/ui/button";
import { storeApi } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";

type VerifyOutcome = { ok: true } | { ok: false; message: string };

// StrictMode-safe single-flight cache keyed by verification token so single-use
// tokens are never submitted twice during mount/unmount/remount.
const verifyRequestsByToken = new Map<string, Promise<VerifyOutcome>>();

function verifyEmailTokenOnce(token: string): Promise<VerifyOutcome> {
  const existing = verifyRequestsByToken.get(token);
  if (existing) {
    return existing;
  }

  const request = storeApi
    .verifyEmail(token)
    .then((): VerifyOutcome => ({ ok: true }))
    .catch((caught: unknown): VerifyOutcome => ({
      ok: false,
      message:
        caught instanceof Error && caught.message
          ? caught.message
          : "Doğrulama bağlantısı geçersiz veya süresi dolmuş.",
    }));

  verifyRequestsByToken.set(token, request);
  return request;
}

export function VerifyEmailContent() {
  const token = useSanitizedUrlToken("token");
  const { status: authStatus, refreshCustomer } = useAuth();
  const { sending, cooldownSeconds, canResend, resend } =
    useResendVerificationEmail();

  const [resolved, setResolved] = useState<{
    token: string;
    outcome: VerifyOutcome;
  } | null>(null);

  useEffect(() => {
    if (!token) {
      return;
    }

    let active = true;

    void verifyEmailTokenOnce(token).then((result) => {
      if (!active) return;
      setResolved({ token, outcome: result });
    });

    return () => {
      active = false;
    };
  }, [token]);

  const outcome = resolved && resolved.token === token ? resolved.outcome : null;

  useEffect(() => {
    if (outcome?.ok && authStatus === "authenticated") {
      void refreshCustomer();
    }
  }, [authStatus, outcome, refreshCustomer]);

  if (!token) {
    return (
      <AuthPageShell
        title="Geçersiz Doğrulama Bağlantısı"
        subtitle="Doğrulama bağlantısı eksik veya hatalı."
        icon={
          <AlertCircle className="h-6 w-6 text-rose-600" aria-hidden="true" />
        }
      >
        <AuthAlert variant="error">
          Doğrulama bağlantısı geçersiz veya süresi dolmuş.
        </AuthAlert>

        <div className="space-y-3">
          {authStatus === "authenticated" ? (
            <Button
              type="button"
              onClick={() => void resend()}
              disabled={!canResend}
              className="h-12 w-full bg-stone-900 text-base font-medium text-white hover:bg-amber-600"
            >
              {sending
                ? "Gönderiliyor..."
                : cooldownSeconds > 0
                  ? `Yeniden Gönder (${cooldownSeconds} sn)`
                  : "Yeni Doğrulama E-postası Gönder"}
            </Button>
          ) : (
            <Button
              asChild
              className="h-12 w-full bg-stone-900 text-base font-medium text-white hover:bg-amber-600"
            >
              <Link href="/giris">Giriş Yap</Link>
            </Button>
          )}

          <Button
            asChild
            variant="outline"
            className="h-12 w-full border-stone-300 bg-white text-base font-medium text-stone-800 hover:bg-stone-100"
          >
            <Link href="/">Ana Sayfaya Dön</Link>
          </Button>
        </div>
      </AuthPageShell>
    );
  }

  if (!outcome) {
    return (
      <AuthPageShell
        title="E-posta Doğrulanıyor"
        subtitle="Lütfen bekleyin, doğrulama işleminiz yapılıyor."
        icon={<MailCheck className="h-6 w-6" aria-hidden="true" />}
      >
        <div
          role="status"
          aria-live="polite"
          className="flex flex-col items-center justify-center gap-3 py-8 text-center"
        >
          <Loader2
            className="h-8 w-8 animate-spin text-amber-600"
            aria-hidden="true"
          />
          <p className="text-sm text-stone-600">
            Doğrulama bağlantısı kontrol ediliyor...
          </p>
        </div>
      </AuthPageShell>
    );
  }

  if (outcome.ok) {
    return (
      <AuthPageShell
        title="E-posta Adresiniz Doğrulandı"
        subtitle="Hesabınız başarıyla onaylandı."
        icon={
          <CheckCircle2
            className="h-6 w-6 text-emerald-600"
            aria-hidden="true"
          />
        }
      >
        <AuthAlert variant="success">
          E-posta adresiniz başarıyla doğrulandı. Peyker Moda ayrıcalıklarından
          kesintisiz yararlanabilirsiniz.
        </AuthAlert>

        <div className="space-y-3">
          {authStatus === "authenticated" ? (
            <Button
              asChild
              className="h-12 w-full bg-stone-900 text-base font-medium text-white hover:bg-amber-600"
            >
              <Link href="/profil">Profilime Git</Link>
            </Button>
          ) : (
            <Button
              asChild
              className="h-12 w-full bg-stone-900 text-base font-medium text-white hover:bg-amber-600"
            >
              <Link href="/giris">Giriş Yap</Link>
            </Button>
          )}
          <Button
            asChild
            variant="outline"
            className="h-12 w-full border-stone-300 bg-white text-base font-medium text-stone-800 hover:bg-stone-100"
          >
            <Link href="/">Alışverişe Başla</Link>
          </Button>
        </div>
      </AuthPageShell>
    );
  }

  return (
    <AuthPageShell
      title="Doğrulama Başarısız"
      subtitle="E-posta adresiniz doğrulanamadı."
      icon={<AlertCircle className="h-6 w-6 text-rose-600" aria-hidden="true" />}
    >
      <AuthAlert variant="error">{outcome.message}</AuthAlert>

      <div className="space-y-3">
        {authStatus === "authenticated" ? (
          <Button
            type="button"
            onClick={() => void resend()}
            disabled={!canResend}
            className="h-12 w-full bg-stone-900 text-base font-medium text-white hover:bg-amber-600"
          >
            {sending
              ? "Gönderiliyor..."
              : cooldownSeconds > 0
                ? `Yeniden Gönder (${cooldownSeconds} sn)`
                : "Yeni Doğrulama E-postası Gönder"}
          </Button>
        ) : (
          <Button
            asChild
            className="h-12 w-full bg-stone-900 text-base font-medium text-white hover:bg-amber-600"
          >
            <Link href="/giris">Giriş Yap</Link>
          </Button>
        )}

        <Button
          asChild
          variant="outline"
          className="h-12 w-full border-stone-300 bg-white text-base font-medium text-stone-800 hover:bg-stone-100"
        >
          <Link href="/">Ana Sayfaya Dön</Link>
        </Button>
      </div>
    </AuthPageShell>
  );
}
