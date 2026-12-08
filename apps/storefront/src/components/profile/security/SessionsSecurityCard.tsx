"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LogOut, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { isApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";

export function SessionsSecurityCard() {
  const router = useRouter();
  const { logoutAll } = useAuth();
  const [loading, setLoading] = useState(false);

  const handleLogoutAll = async () => {
    if (loading) return;
    setLoading(true);
    try {
      await logoutAll();
      toast.success("Tüm cihazlardaki oturumlarınız kapatıldı.");
      router.replace("/giris");
    } catch (caught: unknown) {
      const message = isApiError(caught)
        ? caught.message
        : caught instanceof Error && caught.message
          ? caught.message
          : "Tüm cihazlardan çıkış yapılırken bir hata oluştu.";
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="rounded-xl border border-stone-200/80 bg-stone-50/60 p-5 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-700">
            <Smartphone className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-serif text-lg font-bold text-stone-900">
              Oturum Yönetimi
            </h3>
            <p className="mt-1 text-sm leading-relaxed text-stone-600">
              Hesabınızın açık olduğu tüm tarayıcı ve cihazlardaki oturumları
              sonlandırabilirsiniz. Bu işlem mevcut cihazınızdan da çıkış yapar.
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          disabled={loading}
          onClick={() => void handleLogoutAll()}
          className="min-h-[44px] shrink-0 gap-2 border-stone-300 bg-white text-stone-800 hover:border-amber-500 hover:bg-amber-50/60"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Çıkış yapılıyor...
            </>
          ) : (
            <>
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Tüm cihazlardan çıkış yap
            </>
          )}
        </Button>
      </div>
    </section>
  );
}
