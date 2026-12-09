import { LegalDocumentPageView } from "@/components/legal";
import { buildPageMetadata } from "@/lib/seo/pageMetadata";
import { LEGAL_LINKS } from "@/lib/site/siteConfig";

export const revalidate = 60;

export const metadata = buildPageMetadata({
  title: "İade ve Değişim",
  description:
    "14 gün cayma hakkı, iade koşulları, ödeme iadesi süreçleri ve beden değişimi hakkında bilgilendirme.",
  path: LEGAL_LINKS.IADE_VE_DEGISIM,
});

export default function IadeVeDegisimPage() {
  return (
    <LegalDocumentPageView
      slug="iade-ve-degisim"
      fallbackTitle="İade ve Değişim"
      fallbackDescription="14 gün cayma hakkı, iade koşulları, ödeme iadesi süreçleri ve beden değişimi hakkında bilgilendirme."
      currentPath={LEGAL_LINKS.IADE_VE_DEGISIM}
    />
  );
}
