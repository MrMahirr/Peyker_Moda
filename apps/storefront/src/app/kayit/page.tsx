import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { buildPageMetadata } from "@/lib/seo/pageMetadata";
import { RegisterPageContent } from "./RegisterPageContent";

export const metadata = buildPageMetadata({
  title: "Üye Ol",
  path: "/kayit",
  noindex: true,
});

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
