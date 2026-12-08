import { Suspense } from "react";
import type { Metadata } from "next";
import { Loader2 } from "lucide-react";
import { ResetPasswordContent } from "./ResetPasswordContent";

export const metadata: Metadata = {
  title: "Şifre Sıfırla | Peyker Moda",
  description: "Peyker Moda hesabınız için yeni şifre belirleyin.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-stone-50">
          <Loader2 className="h-8 w-8 animate-spin text-amber-600" />
        </div>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
