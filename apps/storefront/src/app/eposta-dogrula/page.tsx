import { Suspense } from "react";
import type { Metadata } from "next";
import { Loader2 } from "lucide-react";
import { VerifyEmailContent } from "./VerifyEmailContent";

export const metadata: Metadata = {
  title: "E-posta Doğrulama | Peyker Moda",
  description: "Peyker Moda hesabınızın e-posta adresini doğrulayın.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-stone-50">
          <Loader2 className="h-8 w-8 animate-spin text-amber-600" />
        </div>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
