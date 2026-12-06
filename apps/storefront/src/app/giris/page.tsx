"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { Mail, Lock, Eye, EyeOff, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { GoogleSignInSection } from "@/components/auth/GoogleSignInSection";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { storeApi } from "@/lib/api";
import { getSafeRedirectPath } from "@/lib/utils/safeRedirect";

const getErrorMessage = (error: unknown, fallback: string) => {
  return error instanceof Error ? error.message : fallback;
};

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnUrl = searchParams.get("returnUrl");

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
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleGoogleCredential = async (credential: string) => {
    setError("");
    setLoading(true);
    try {
      const result = await storeApi.loginGoogle(credential);
      if (result.accessToken) {
        localStorage.setItem("accessToken", result.accessToken);
        localStorage.setItem("user", JSON.stringify(result.user));
        toast.success("Başarıyla giriş yapıldı!");
        const safePath = resolvePostLoginPath();
        setTimeout(() => {
          router.replace(safePath);
        }, 1000);
      }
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
    setLoading(true);

    try {
      const result = await storeApi.login(email, password);
      if (result.accessToken) {
        localStorage.setItem("accessToken", result.accessToken);
        localStorage.setItem("user", JSON.stringify(result.user));
        toast.success("Başarıyla giriş yapıldı!");
        const safePath = resolvePostLoginPath();
        setTimeout(() => {
          router.replace(safePath);
        }, 1000);
      }
    } catch (err: unknown) {
      setError(
        getErrorMessage(
          err,
          "Giriş başarısız. Lütfen bilgilerinizi kontrol edin.",
        ),
      );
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
          className="mx-auto max-w-md"
        >
          <div className="rounded-2xl border border-stone-100 bg-white p-8 shadow-lg">
            <div className="mb-8 text-center">
              <h1 className="mb-2 font-serif text-3xl font-bold text-stone-900">
                Hoş Geldiniz
              </h1>
              <p className="text-stone-500">Hesabınıza giriş yapın</p>
            </div>

            {error && (
              <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="email">E-posta Adresi</Label>
                <div className="relative">
                  <Mail className="absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-stone-400" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="ornek@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-12 border-stone-200 bg-stone-50 pl-10"
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">Şifre</Label>
                </div>
                <div className="relative">
                  <Lock className="absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-stone-400" />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-12 border-stone-200 bg-stone-50 pr-10 pl-10"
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

              <Button
                type="submit"
                className="h-12 w-full bg-stone-900 text-lg font-medium text-white hover:bg-amber-600"
                disabled={loading}
              >
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                    Giriş yapılıyor...
                  </>
                ) : (
                  "Giriş Yap"
                )}
              </Button>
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
          </div>
        </motion.div>
      </main>

      <Footer />
    </div>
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
