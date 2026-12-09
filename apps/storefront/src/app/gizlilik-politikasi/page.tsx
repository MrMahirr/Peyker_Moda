import { LegalDocumentPageView } from "@/components/legal";
import { buildPageMetadata } from "@/lib/seo/pageMetadata";
import { LEGAL_LINKS } from "@/lib/site/siteConfig";

export const revalidate = 60;

export const metadata = buildPageMetadata({
  title: "Gizlilik Politikası",
  description:
    "Peyker Moda gizlilik ilkeleri, SSL/TLS veri güvenliği ve ödeme güvenliği hakkında bilgilendirme.",
  path: LEGAL_LINKS.GIZLILIK_POLITIKASI,
});

export default function GizlilikPolitikasiPage() {
  return (
    <LegalDocumentPageView
      slug="gizlilik-politikasi"
      fallbackTitle="Gizlilik Politikası"
      fallbackDescription="Gizlilik ilkeleri, SSL/TLS veri güvenliği ve ödeme güvenliği hakkında bilgilendirme."
      currentPath={LEGAL_LINKS.GIZLILIK_POLITIKASI}
    />
  );
}
