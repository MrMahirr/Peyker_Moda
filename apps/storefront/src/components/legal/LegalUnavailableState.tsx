import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { LEGAL_LINKS } from "@/lib/site/siteConfig";

interface LegalUnavailableStateProps {
  title?: string;
}

export function LegalUnavailableState({
  title = "Belge Şu Anda Yüklenemiyor",
}: LegalUnavailableStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center py-8 text-center sm:py-12"
    >
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-700 ring-1 ring-amber-200/80">
        <AlertCircle className="h-6 w-6" aria-hidden="true" />
      </div>
      <h2 className="font-serif text-xl font-bold text-stone-900">{title}</h2>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-stone-600">
        Belge şu anda yüklenemiyor, lütfen birkaç dakika sonra tekrar deneyin.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-stone-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        >
          Ana Sayfaya Dön
        </Link>
        <Link
          href={LEGAL_LINKS.ILETISIM}
          className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-stone-300 bg-white px-5 py-2.5 text-sm font-medium text-stone-800 transition-colors hover:border-amber-500 hover:text-stone-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        >
          İletişim
        </Link>
      </div>
    </div>
  );
}
