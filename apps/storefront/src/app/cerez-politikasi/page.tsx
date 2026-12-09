import { CookiePreferencesTrigger } from "@/components/consent";
import { LegalDocumentPageView } from "@/components/legal";
import { buildPageMetadata } from "@/lib/seo/pageMetadata";
import { LEGAL_LINKS } from "@/lib/site/siteConfig";

export const revalidate = 60;

export const metadata = buildPageMetadata({
  title: "Çerez Politikası",
  description:
    "Peyker Moda internet sitesinde kullanılan zorunlu çerezler, yerel depolama teknolojileri ve çerez tercih yönetimi.",
  path: LEGAL_LINKS.CEREZ_POLITIKASI,
});

export default function CerezPolitikasiPage() {
  return (
    <LegalDocumentPageView
      slug="cerez-politikasi"
      fallbackTitle="Çerez Politikası"
      fallbackEyebrow="KVKK Çerez Uygulamaları Rehberi"
      fallbackDescription="İnternet sitemizde kullanılan çerezler, tarayıcı depolama teknolojileri ve çerez tercih yönetimi."
      currentPath={LEGAL_LINKS.CEREZ_POLITIKASI}
      headerActions={<CookiePreferencesTrigger />}
      afterContent={
        <div className="no-print mt-10 flex flex-col items-start justify-between gap-4 rounded-xl border border-stone-200 bg-stone-50 p-5 sm:flex-row sm:items-center">
          <div>
            <p className="font-serif text-sm font-semibold text-stone-900">
              Çerez tercihlerinizi dilediğiniz zaman değiştirebilirsiniz
            </p>
            <p className="mt-1 text-xs text-stone-600">
              Tercih panelini açarak isteğe bağlı kategorileri gözden geçirin.
            </p>
          </div>
          <CookiePreferencesTrigger />
        </div>
      }
    />
  );
}
