import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { buildPageMetadata } from "@/lib/seo/pageMetadata";
import { ResetPasswordContent } from "./ResetPasswordContent";

export const metadata = buildPageMetadata({
  title: "Şifre Sıfırla",
  description: "Peyker Moda hesabınız için yeni şifre belirleyin.",
  path: "/sifre-sifirla",
  noindex: true,
});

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
