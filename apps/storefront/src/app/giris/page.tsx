import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { buildPageMetadata } from "@/lib/seo/pageMetadata";
import { LoginPageContent } from "./LoginPageContent";

export const metadata = buildPageMetadata({
  title: "Giriş Yap",
  path: "/giris",
  noindex: true,
});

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
