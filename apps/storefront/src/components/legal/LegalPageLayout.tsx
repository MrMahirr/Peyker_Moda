import type { ReactNode } from "react";
import Link from "next/link";
import { Calendar, ChevronRight } from "lucide-react";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import {
  formatLegalVersionDate,
  getLegalRoutePath,
  type LegalSlug,
} from "@/lib/legal";
import {
  getRoutesByFooterGroup,
  SITE_INFO_ROUTES,
  type SiteRouteItem,
} from "@/lib/site/siteConfig";
import { LegalPrintButton } from "./LegalPrintButton";
import { LegalToc, type TocItem } from "./LegalToc";

interface LegalPageLayoutProps {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  legalVersion?: string;
  currentPath: string;
  tocItems?: TocItem[];
  relatedSlugs?: LegalSlug[];
  showEffectiveDate?: boolean;
  showPrintButton?: boolean;
  headerActions?: ReactNode;
  children: ReactNode;
}

function resolveRelatedLinks(
  currentPath: string,
  relatedSlugs?: LegalSlug[],
): SiteRouteItem[] {
  if (relatedSlugs && relatedSlugs.length > 0) {
    const routeBySlug = new Map(
      SITE_INFO_ROUTES.map((route) => [route.slug, route]),
    );
    const mapped = relatedSlugs
      .map((slug) => routeBySlug.get(getLegalRoutePath(slug)))
      .filter(
        (route): route is SiteRouteItem =>
          route !== undefined && route.slug !== currentPath,
      );

    if (mapped.length > 0) {
      return mapped;
    }
  }

  return getRoutesByFooterGroup("legal").filter(
    (item) => item.slug !== currentPath,
  );
}

export function LegalPageLayout({
  title,
  subtitle,
  eyebrow = "Yasal Bilgilendirme",
  legalVersion,
  currentPath,
  tocItems = [],
  relatedSlugs,
  showEffectiveDate = true,
  showPrintButton = true,
  headerActions,
  children,
}: LegalPageLayoutProps) {
  const formattedDate = formatLegalVersionDate(legalVersion);
  const relatedLegalLinks = resolveRelatedLinks(currentPath, relatedSlugs);
  const hasToc = tocItems.length > 0;

  return (
    <div className="min-h-screen bg-stone-50 font-sans text-stone-900 selection:bg-amber-200/70">
      <Header />

      <main id="main-content" tabIndex={-1} className="outline-none">
      {/* Editorial Header Band */}
      <div className="border-b border-stone-200/80 bg-white pt-28 pb-10 md:pt-32 md:pb-12">
        <div className="container mx-auto max-w-6xl px-4 md:px-8">
          <nav
            aria-label="Sayfa konumu"
            className="no-print mb-5 flex flex-wrap items-center gap-1.5 text-xs text-stone-500"
          >
            <Link
              href="/"
              className="rounded-sm transition-colors hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              Ana Sayfa
            </Link>
            <ChevronRight
              className="h-3.5 w-3.5 text-stone-400"
              aria-hidden="true"
            />
            <span className="font-medium text-stone-800">{title}</span>
          </nav>

          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div className="max-w-3xl space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-700">
                {eyebrow}
              </p>
              <h1 className="font-serif text-3xl font-bold tracking-tight text-stone-900 md:text-4xl">
                {title}
              </h1>
              {subtitle && (
                <p className="text-base leading-relaxed text-stone-600">
                  {subtitle}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {showEffectiveDate && formattedDate && (
                <div className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-stone-200 bg-stone-50 px-3.5 py-2 text-xs font-medium text-stone-700">
                  <Calendar
                    className="h-3.5 w-3.5 text-amber-700"
                    aria-hidden="true"
                  />
                  <span>Yürürlük Tarihi: {formattedDate}</span>
                </div>
              )}
              {headerActions}
              {showPrintButton && (
                <LegalPrintButton className={hasToc ? "lg:hidden" : ""} />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="container mx-auto max-w-6xl px-4 py-10 md:px-8 md:py-14 print:max-w-full print:p-0">
        <div
          className={
            hasToc
              ? "grid grid-cols-1 gap-8 lg:grid-cols-[270px_minmax(0,1fr)] lg:gap-12"
              : "mx-auto max-w-4xl"
          }
        >
          {hasToc && <LegalToc items={tocItems} />}

          <div className="min-w-0">
            <div className="rounded-2xl border border-stone-200/80 bg-white p-6 shadow-xs sm:p-8 md:p-11 print:border-none print:p-0 print:shadow-none">
              {children}
            </div>

            {/* Related Legal Links */}
            <section
              aria-label="Diğer yasal metinler"
              className="no-print mt-10 rounded-2xl border border-stone-200/80 bg-white p-6"
            >
              <h2 className="mb-4 font-serif text-sm font-semibold uppercase tracking-[0.14em] text-stone-500">
                İlgili Yasal Metinler
              </h2>
              <div className="flex flex-wrap gap-2.5">
                {relatedLegalLinks.map((route) => (
                  <Link
                    key={route.slug}
                    href={route.slug}
                    className="inline-flex min-h-[44px] items-center rounded-lg border border-stone-200 bg-stone-50 px-3.5 py-2 text-sm text-stone-700 transition-colors hover:border-amber-500/70 hover:bg-amber-50/60 hover:text-stone-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                  >
                    {route.title}
                  </Link>
                ))}
              </div>
            </section>
          </div>
        </div>
      </div>
      </main>

      <Footer />
    </div>
  );
}
