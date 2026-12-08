"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, Home, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BRAND_CONFIG, LEGAL_LINKS } from "@/lib/site/siteConfig";

interface ErrorPageProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function StorefrontError({ error, reset }: ErrorPageProps) {
  useEffect(() => {
    console.error("Storefront route error:", error);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col bg-stone-50 font-sans text-stone-900 selection:bg-amber-200">
      <header className="border-b border-stone-200/80 bg-white/90 backdrop-blur-sm">
        <div className="container mx-auto flex h-[76px] items-center justify-center px-4 md:px-8">
          <Link
            href="/"
            className="font-serif text-lg font-bold tracking-[0.22em] text-stone-900 transition-colors hover:text-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            {BRAND_CONFIG.shortName}
          </Link>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="container mx-auto flex flex-1 items-center justify-center px-4 py-16 outline-none md:px-8"
      >
        <div
          role="alert"
          className="w-full max-w-lg rounded-3xl border border-stone-200/80 bg-white px-6 py-12 text-center shadow-sm sm:px-10 sm:py-14"
        >
          <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <AlertTriangle className="h-7 w-7" aria-hidden="true" />
          </div>

          <h1 className="font-serif text-2xl font-bold text-stone-900 sm:text-3xl">
            Bir şeyler ters gitti
          </h1>

          <p className="mt-3 text-sm leading-relaxed text-stone-600 sm:text-base">
            Sayfa yüklenirken beklenmedik bir sorun oluştu. İşlemi yeniden
            deneyebilir veya ana sayfaya dönebilirsiniz.
          </p>

          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Button
              type="button"
              onClick={reset}
              className="min-h-[44px] gap-2 bg-stone-900 px-6 text-white hover:bg-amber-600"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Tekrar dene</span>
            </Button>

            <Button
              asChild
              variant="outline"
              className="min-h-[44px] gap-2 border-stone-300 bg-white px-6 text-stone-800 hover:bg-stone-100"
            >
              <Link href="/">
                <Home className="h-4 w-4" aria-hidden="true" />
                <span>Ana Sayfaya Dön</span>
              </Link>
            </Button>
          </div>

          {error.digest && (
            <p className="mt-8 border-t border-stone-100 pt-5 text-xs text-stone-500">
              Referans kodu:{" "}
              <code className="rounded bg-stone-100 px-2 py-0.5 font-mono text-stone-600">
                {error.digest}
              </code>
            </p>
          )}
        </div>
      </main>

      <footer className="border-t border-stone-200/80 bg-white py-6 text-center text-xs text-stone-500">
        <p>
          Sorun devam ederse{" "}
          <Link
            href={LEGAL_LINKS.ILETISIM}
            className="font-medium text-stone-700 underline underline-offset-4 hover:text-amber-700"
          >
            iletişim sayfamızdan
          </Link>{" "}
          bize ulaşabilirsiniz.
        </p>
      </footer>
    </div>
  );
}
