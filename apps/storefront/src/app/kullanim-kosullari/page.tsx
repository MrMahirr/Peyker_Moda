import { LegalDocumentPageView } from "@/components/legal";
import { buildPageMetadata } from "@/lib/seo/pageMetadata";
import { LEGAL_LINKS } from "@/lib/site/siteConfig";

export const revalidate = 60;

export const metadata = buildPageMetadata({
  title: "Kullanım Koşulları",
  description:
    "Peyker Moda çevrimiçi mağaza kullanım koşulları, üyelik sorumlulukları, fiyatlandırma ve fikri mülkiyet kuralları.",
  path: LEGAL_LINKS.KULLANIM_KOSULLARI,
});

export default function KullanimKosullariPage() {
  return (
    <LegalDocumentPageView
      slug="kullanim-kosullari"
      fallbackTitle="Kullanım Koşulları"
      fallbackDescription="Çevrimiçi mağaza kullanım koşulları, üyelik sorumlulukları, fiyatlandırma ve fikri mülkiyet kuralları."
      currentPath={LEGAL_LINKS.KULLANIM_KOSULLARI}
    />
  );
}
