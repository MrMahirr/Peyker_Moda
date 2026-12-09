import { LegalDocumentPageView } from "@/components/legal";
import { buildPageMetadata } from "@/lib/seo/pageMetadata";
import { LEGAL_LINKS } from "@/lib/site/siteConfig";

export const revalidate = 60;

export const metadata = buildPageMetadata({
  title: "Ön Bilgilendirme Formu",
  description:
    "Mesafeli Sözleşmeler Yönetmeliği madde 5 uyarınca Peyker Moda sipariş öncesi ön bilgilendirme formu.",
  path: LEGAL_LINKS.ON_BILGILENDIRME,
});

export default function OnBilgilendirmeFormuPage() {
  return (
    <LegalDocumentPageView
      slug="on-bilgilendirme-formu"
      fallbackTitle="Ön Bilgilendirme Formu"
      fallbackDescription="Mesafeli Sözleşmeler Yönetmeliği madde 5 uyarınca sipariş öncesi ön bilgilendirme formu."
      currentPath={LEGAL_LINKS.ON_BILGILENDIRME}
    />
  );
}
