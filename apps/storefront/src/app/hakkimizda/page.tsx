import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { LegalDocumentPageView } from "@/components/legal";
import { buildPageMetadata } from "@/lib/seo/pageMetadata";
import { LEGAL_LINKS } from "@/lib/site/siteConfig";

export const revalidate = 60;

export const metadata = buildPageMetadata({
  title: "Hakkımızda",
  description:
    "Peyker Moda'nın zamansız kadın giyim ve aksesuar yaklaşımı, kalite anlayışı ve müşteri deneyimi ilkeleri.",
  path: LEGAL_LINKS.HAKKIMIZDA,
});

export default function HakkimizdaPage() {
  return (
    <LegalDocumentPageView
      slug="hakkimizda"
      fallbackTitle="Hakkımızda"
      fallbackEyebrow="Marka Hikayemiz"
      fallbackDescription="Sade çizgiler, özenli dikişler ve günlük hayata zahmetsizce eşlik eden zamansız kadın giyim koleksiyonları."
      currentPath={LEGAL_LINKS.HAKKIMIZDA}
      showEffectiveDate={false}
      showPrintButton={false}
      showToc={false}
      afterContent={
        <div className="no-print mt-10 flex flex-wrap items-center gap-3 border-t border-stone-200/80 pt-6">
          <Link
            href="/giyim"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-stone-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <span>Koleksiyonu Keşfet</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            href={LEGAL_LINKS.ILETISIM}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-stone-300 bg-white px-5 py-2.5 text-sm font-medium text-stone-800 transition-colors hover:border-amber-500 hover:text-stone-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <span>İletişime Geç</span>
          </Link>
        </div>
      }
    />
  );
}
