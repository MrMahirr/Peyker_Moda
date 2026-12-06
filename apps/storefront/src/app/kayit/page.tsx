"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Mail, Lock, Eye, EyeOff, User, Phone, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { GoogleSignInSection } from "@/components/auth/GoogleSignInSection";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { storeApi } from "@/lib/api";
import { LEGAL_LINKS } from "@/lib/site/siteConfig";

const getErrorMessage = (error: unknown, fallback: string) => {
  return error instanceof Error ? error.message : fallback;
};

function RegisterPageContent() {
  const router = useRouter();
  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [kvkkAcknowledged, setKvkkAcknowledged] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleGoogleCredential = async (credential: string) => {
    setError("");
    setLoading(true);
    try {
      const result = await storeApi.loginGoogle(credential);
      if (result.accessToken) {
        localStorage.setItem("accessToken", result.accessToken);
        localStorage.setItem("user", JSON.stringify(result.user));
        toast.success("Google hesabınızla giriş yapıldı!");
        router.replace("/profil");
      }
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

    if (formData.password !== formData.confirmPassword) {
      setError("Şifreler eşleşmiyor.");
      return;
    }

    if (!kvkkAcknowledged) {
      setError(
        "Kişisel verilerin işlenmesine ilişkin KVKK Aydınlatma Metni'ni okuduğunuzu onaylamalısınız.",
      );
      return;
    }

    setLoading(true);

    try {
      const result = await storeApi.register({
        firstName: formData.firstName,
        lastName: formData.lastName,
        email: formData.email,
        phone: formData.phone,
        password: formData.password,
        kvkkAcknowledged: true,
        marketingConsent,
      });

      if (result.success) {
        toast.success("Kayıt başarılı! Giriş yapabilirsiniz.");
        router.push("/giris?registered=true");
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Kayıt başarısız. Lütfen tekrar deneyin."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 font-sans text-stone-900">
      <Header />

      <main className="container mx-auto px-4 py-24 md:py-32">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mx-auto max-w-lg"
        >
          <div className="rounded-2xl border border-stone-100 bg-white p-8 shadow-lg">
            <div className="mb-8 text-center">
              <h1 className="mb-2 font-serif text-3xl font-bold text-stone-900">
                Hesap Oluştur
              </h1>
              <p className="text-stone-500">Peyker Moda ailesine katılın</p>
            </div>

            {error && (
              <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="firstName">Ad</Label>
                  <div className="relative">
                    <User className="absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-stone-400" />
                    <Input
                      id="firstName"
                      name="firstName"
                      placeholder="Adınız"
                      value={formData.firstName}
                      onChange={handleChange}
                      className="h-12 border-stone-200 bg-stone-50 pl-10"
                      required
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="lastName">Soyad</Label>
                  <Input
                    id="lastName"
                    name="lastName"
                    placeholder="Soyadınız"
                    value={formData.lastName}
                    onChange={handleChange}
                    className="h-12 border-stone-200 bg-stone-50"
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">E-posta Adresi</Label>
                <div className="relative">
                  <Mail className="absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-stone-400" />
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    placeholder="ornek@email.com"
                    value={formData.email}
                    onChange={handleChange}
                    className="h-12 border-stone-200 bg-stone-50 pl-10"
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="phone">Telefon Numarası</Label>
                <div className="relative">
                  <Phone className="absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-stone-400" />
                  <Input
                    id="phone"
                    name="phone"
                    type="tel"
                    placeholder="+90 555 123 4567"
                    value={formData.phone}
                    onChange={handleChange}
                    className="h-12 border-stone-200 bg-stone-50 pl-10"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Şifre</Label>
                <div className="relative">
                  <Lock className="absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-stone-400" />
                  <Input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="En az 8 karakter"
                    value={formData.password}
                    onChange={handleChange}
                    className="h-12 border-stone-200 bg-stone-50 pr-10 pl-10"
                    minLength={8}
                    required
                  />
                  <button
                    type="button"
                    aria-label={
                      showPassword ? "Şifreyi gizle" : "Şifreyi göster"
                    }
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute top-1/2 right-3 -translate-y-1/2 text-stone-400 hover:text-stone-600"
                  >
                    {showPassword ? (
                      <EyeOff className="h-5 w-5" />
                    ) : (
                      <Eye className="h-5 w-5" />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirmPassword">Şifre Tekrar</Label>
                <div className="relative">
                  <Lock className="absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-stone-400" />
                  <Input
                    id="confirmPassword"
                    name="confirmPassword"
                    type="password"
                    placeholder="Şifrenizi tekrar girin"
                    value={formData.confirmPassword}
                    onChange={handleChange}
                    className="h-12 border-stone-200 bg-stone-50 pl-10"
                    required
                  />
                </div>
              </div>

              {/* Separate Legal & Marketing Consents (Neither pre-checked) */}
              <div className="space-y-3 rounded-xl border border-stone-200/80 bg-stone-50/70 p-4">
                <div className="flex items-start gap-3">
                  <div className="-m-2.5 flex min-h-[44px] min-w-[44px] items-center justify-center">
                    <Checkbox
                      id="register-kvkk"
                      checked={kvkkAcknowledged}
                      onCheckedChange={(checked) =>
                        setKvkkAcknowledged(checked === true)
                      }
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
                      className="font-semibold text-amber-800 underline decoration-amber-500/70 underline-offset-4 hover:text-amber-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-sm"
                    >
                      KVKK Aydınlatma Metni&apos;ni
                    </Link>{" "}
                    okudum.{" "}
                    <span className="text-xs font-medium text-stone-500">
                      (Zorunlu)
                    </span>
                  </label>
                </div>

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
                      Kampanya ve yeniliklerden e-posta/SMS ile haberdar olmak
                      için ticari elektronik ileti almayı kabul ediyorum.{" "}
                      <span className="text-xs text-stone-400">(İsteğe bağlı)</span>
                    </label>
                  </div>
                </div>
              </div>

              <Button
                type="submit"
                className="h-12 w-full bg-stone-900 text-lg font-medium text-white hover:bg-amber-600"
                disabled={loading}
              >
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                    Kayıt yapılıyor...
                  </>
                ) : (
                  "Kayıt Ol"
                )}
              </Button>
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
          </div>
        </motion.div>
      </main>

      <Footer />
    </div>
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
