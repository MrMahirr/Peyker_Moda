import { LegalDocumentPageView } from "@/components/legal";
import { buildPageMetadata } from "@/lib/seo/pageMetadata";
import { LEGAL_LINKS } from "@/lib/site/siteConfig";

export const revalidate = 60;

export const metadata = buildPageMetadata({
  title: "Mesafeli Satış Sözleşmesi",
  description:
    "6502 sayılı Tüketicinin Korunması Hakkında Kanun ve Mesafeli Sözleşmeler Yönetmeliği uyarınca Peyker Moda mesafeli satış sözleşmesi.",
  path: LEGAL_LINKS.MESAFELI_SATIS,
});

export default function MesafeliSatisSozlesmesiPage() {
  return (
    <LegalDocumentPageView
      slug="mesafeli-satis-sozlesmesi"
      fallbackTitle="Mesafeli Satış Sözleşmesi"
      fallbackDescription="6502 sayılı Tüketicinin Korunması Hakkında Kanun ve Mesafeli Sözleşmeler Yönetmeliği uyarınca mesafeli satış sözleşmesi."
      currentPath={LEGAL_LINKS.MESAFELI_SATIS}
    />
  );
}
