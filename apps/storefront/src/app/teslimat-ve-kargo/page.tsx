import { LegalDocumentPageView } from "@/components/legal";
import { buildPageMetadata } from "@/lib/seo/pageMetadata";
import { LEGAL_LINKS } from "@/lib/site/siteConfig";

export const revalidate = 60;

export const metadata = buildPageMetadata({
  title: "Teslimat ve Kargo",
  description:
    "Peyker Moda kargo ücretleri, ücretsiz kargo eşiği, sipariş hazırlık ve teslimat süreleri hakkında güncel bilgiler.",
  path: LEGAL_LINKS.TESLIMAT_VE_KARGO,
});

export default function TeslimatVeKargoPage() {
  return (
    <LegalDocumentPageView
      slug="teslimat-ve-kargo"
      fallbackTitle="Teslimat ve Kargo"
      fallbackDescription="Kargo ücretleri, ücretsiz kargo eşiği, sipariş hazırlık ve teslimat süreleri hakkında güncel bilgiler."
      currentPath={LEGAL_LINKS.TESLIMAT_VE_KARGO}
    />
  );
}
