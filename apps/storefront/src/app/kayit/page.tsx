"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, MailCheck, Phone, User } from "lucide-react";
import { toast } from "sonner";
import {
  AuthAlert,
  AuthPageShell,
  AuthSubmitButton,
  EmailInputField,
  GoogleSignInSection,
  PasswordInputField,
  PasswordStrengthIndicator,
} from "@/components/auth";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth/AuthProvider";
import { LEGAL_LINKS } from "@/lib/site/siteConfig";

const getErrorMessage = (error: unknown, fallback: string) => {
  return error instanceof Error && error.message ? error.message : fallback;
};

function RegisterPageContent() {
  const router = useRouter();
  const { register, loginWithGoogle } = useAuth();
  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    password?: string;
    confirmPassword?: string;
    kvkk?: string;
  }>({});
  const [kvkkAcknowledged, setKvkkAcknowledged] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
    if (name === "password" || name === "confirmPassword") {
      setFieldErrors((prev) => ({
        ...prev,
        [name]: undefined,
      }));
    }
  };

  const handleGoogleCredential = async (credential: string) => {
    setError("");
    setLoading(true);
    try {
      await loginWithGoogle(credential);
      toast.success("Google hesabınızla giriş yapıldı!");
      router.replace("/profil");
    } catch (err: unknown) {
      setError(
        getErrorMessage(
          err,
          "Google ile devam edilemedi. Lütfen tekrar deneyin.",
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setFieldErrors({});

    if (formData.password.length < 8) {
      const msg = "Şifreniz en az 8 karakter olmalıdır.";
      setFieldErrors({ password: msg });
      document.getElementById("password")?.focus();
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      const msg = "Şifreler eşleşmiyor.";
      setFieldErrors({ confirmPassword: msg });
      document.getElementById("confirmPassword")?.focus();
      return;
    }

    if (!kvkkAcknowledged) {
      const msg =
        "Kişisel verilerin işlenmesine ilişkin KVKK Aydınlatma Metni'ni okuduğunuzu onaylamalısınız.";
      setFieldErrors({ kvkk: msg });
      document.getElementById("register-kvkk")?.focus();
      return;
    }

    setLoading(true);

    try {
      const customer = await register({
        firstName: formData.firstName,
        lastName: formData.lastName,
        email: formData.email,
        phone: formData.phone.trim() || undefined,
        password: formData.password,
        kvkkAcknowledged: true,
        marketingConsent,
      });

      toast.success("Hesabınız oluşturuldu. Doğrulama e-postası gönderdik.");
      setRegisteredEmail(customer.email || formData.email.trim());
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Kayıt başarısız. Lütfen tekrar deneyin."));
    } finally {
      setLoading(false);
    }
  };

  if (registeredEmail) {
    return (
      <AuthPageShell
        title="Hesabınız Oluşturuldu"
        subtitle="Peyker Moda ailesine hoş geldiniz"
        icon={<MailCheck className="h-6 w-6" aria-hidden="true" />}
        maxWidth="md"
      >
        <AuthAlert variant="success">
          Doğrulama e-postası gönderdik.{" "}
          <span className="font-semibold">{registeredEmail}</span> adresindeki
          gelen kutunuzu (ve gerekirse spam klasörünü) kontrol ederek e-posta
          adresinizi doğrulayabilirsiniz.
        </AuthAlert>

        <div className="flex flex-col gap-3">
          <Button
            asChild
            className="h-12 w-full bg-stone-900 text-base font-medium text-white hover:bg-amber-600"
          >
            <Link href="/profil">Hesabıma Git</Link>
          </Button>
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
      title="Hesap Oluştur"
      subtitle="Peyker Moda ailesine katılın"
      maxWidth="lg"
    >
      {error && (
        <AuthAlert id="register-error" variant="error">
          {error}
        </AuthAlert>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="firstName">
              Ad{" "}
              <span className="text-rose-600" aria-hidden="true">
                *
              </span>
            </Label>
            <div className="relative">
              <User
                className="pointer-events-none absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-stone-400"
                aria-hidden="true"
              />
              <Input
                id="firstName"
                name="firstName"
                placeholder="Adınız"
                value={formData.firstName}
                onChange={handleChange}
                autoComplete="given-name"
                disabled={loading}
                aria-required="true"
                className="h-12 border-stone-200 bg-stone-50 pl-10"
                required
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="lastName">
              Soyad{" "}
              <span className="text-rose-600" aria-hidden="true">
                *
              </span>
            </Label>
            <Input
              id="lastName"
              name="lastName"
              placeholder="Soyadınız"
              value={formData.lastName}
              onChange={handleChange}
              autoComplete="family-name"
              disabled={loading}
              aria-required="true"
              className="h-12 border-stone-200 bg-stone-50"
              required
            />
          </div>
        </div>

        <EmailInputField
          value={formData.email}
          onChange={handleChange}
          disabled={loading}
        />

        <div className="space-y-2">
          <Label htmlFor="phone">
            Telefon Numarası{" "}
            <span className="text-xs font-normal text-stone-500">
              (İsteğe bağlı)
            </span>
          </Label>
          <div className="relative">
            <Phone
              className="pointer-events-none absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-stone-400"
              aria-hidden="true"
            />
            <Input
              id="phone"
              name="phone"
              type="tel"
              placeholder="+90 555 123 4567"
              value={formData.phone}
              onChange={handleChange}
              autoComplete="tel"
              disabled={loading}
              className="h-12 border-stone-200 bg-stone-50 pl-10"
            />
          </div>
        </div>

        <div>
          <PasswordInputField
            id="password"
            name="password"
            label="Şifre"
            placeholder="En az 8 karakter"
            value={formData.password}
            onChange={handleChange}
            minLength={8}
            autoComplete="new-password"
            disabled={loading}
            error={fieldErrors.password}
          />
          <PasswordStrengthIndicator password={formData.password} />
        </div>

        <PasswordInputField
          id="confirmPassword"
          name="confirmPassword"
          label="Şifre Tekrar"
          placeholder="Şifrenizi tekrar girin"
          value={formData.confirmPassword}
          onChange={handleChange}
          minLength={8}
          autoComplete="new-password"
          disabled={loading}
          error={fieldErrors.confirmPassword}
        />

        {/* Separate Legal & Marketing Consents (Neither pre-checked) */}
        <div className="space-y-3 rounded-xl border border-stone-200/80 bg-stone-50/70 p-4">
          <div className="flex items-start gap-3">
            <div className="-m-2.5 flex min-h-[44px] min-w-[44px] items-center justify-center">
              <Checkbox
                id="register-kvkk"
                checked={kvkkAcknowledged}
                aria-required="true"
                aria-invalid={Boolean(fieldErrors.kvkk) || undefined}
                aria-describedby={
                  fieldErrors.kvkk ? "register-kvkk-error" : undefined
                }
                onCheckedChange={(checked) => {
                  setKvkkAcknowledged(checked === true);
                  if (checked === true && fieldErrors.kvkk) {
                    setFieldErrors((prev) => ({ ...prev, kvkk: undefined }));
                  }
                }}
                className="h-5 w-5 border-stone-400 data-[state=checked]:border-stone-900 data-[state=checked]:bg-stone-900 focus-visible:ring-amber-500"
              />
            </div>
            <label
              htmlFor="register-kvkk"
              className="cursor-pointer text-sm leading-relaxed text-stone-700"
            >
              <Link
                href={LEGAL_LINKS.KVKK}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-sm font-semibold text-amber-800 underline decoration-amber-500/70 underline-offset-4 hover:text-amber-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                KVKK Aydınlatma Metni&apos;ni
              </Link>{" "}
              okudum.{" "}
              <span className="text-xs font-medium text-stone-500">
                (Zorunlu)
              </span>
            </label>
          </div>
          {fieldErrors.kvkk && (
            <p
              id="register-kvkk-error"
              className="text-xs text-rose-600"
            >
              {fieldErrors.kvkk}
            </p>
          )}

          <div className="border-t border-stone-200/80 pt-3">
            <div className="flex items-start gap-3">
              <div className="-m-2.5 flex min-h-[44px] min-w-[44px] items-center justify-center">
                <Checkbox
                  id="register-marketing"
                  checked={marketingConsent}
                  onCheckedChange={(checked) =>
                    setMarketingConsent(checked === true)
                  }
                  className="h-5 w-5 border-stone-400 data-[state=checked]:border-stone-900 data-[state=checked]:bg-stone-900 focus-visible:ring-amber-500"
                />
              </div>
              <label
                htmlFor="register-marketing"
                className="cursor-pointer text-sm leading-relaxed text-stone-600"
              >
                Kampanya ve yeniliklerden e-posta/SMS ile haberdar olmak için
                ticari elektronik ileti almayı kabul ediyorum.{" "}
                <span className="text-xs text-stone-500">(İsteğe bağlı)</span>
              </label>
            </div>
          </div>
        </div>

        <AuthSubmitButton
          loading={loading}
          loadingLabel="Kayıt yapılıyor..."
          label="Kayıt Ol"
        />
      </form>

      <GoogleSignInSection
        buttonText="signup_with"
        onCredential={handleGoogleCredential}
      />

      <div className="mt-8 text-center">
        <p className="text-stone-500">
          Zaten hesabınız var mı?{" "}
          <Link
            href="/giris"
            className="font-medium text-amber-600 hover:text-amber-700"
          >
            Giriş Yap
          </Link>
        </p>
      </div>
    </AuthPageShell>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-stone-50">
          <Loader2 className="h-8 w-8 animate-spin text-amber-600" />
        </div>
      }
    >
      <RegisterPageContent />
    </Suspense>
  );
}
