import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { buildPageMetadata } from "@/lib/seo/pageMetadata";
import { VerifyEmailContent } from "./VerifyEmailContent";

export const metadata = buildPageMetadata({
  title: "E-posta Doğrulama",
  description: "Peyker Moda hesabınızın e-posta adresini doğrulayın.",
  path: "/eposta-dogrula",
  noindex: true,
});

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
