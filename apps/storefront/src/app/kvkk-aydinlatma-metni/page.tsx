import { LegalDocumentPageView } from "@/components/legal";
import { buildPageMetadata } from "@/lib/seo/pageMetadata";
import { LEGAL_LINKS } from "@/lib/site/siteConfig";

export const revalidate = 60;

export const metadata = buildPageMetadata({
  title: "KVKK Aydınlatma Metni",
  description:
    "6698 sayılı Kişisel Verilerin Korunması Kanunu kapsamında Peyker Moda kişisel veri işleme ve başvuru esasları.",
  path: LEGAL_LINKS.KVKK,
});

export default function KvkkAydinlatmaMetniPage() {
  return (
    <LegalDocumentPageView
      slug="kvkk-aydinlatma-metni"
      fallbackTitle="KVKK Aydınlatma Metni"
      fallbackDescription="6698 sayılı Kişisel Verilerin Korunması Kanunu kapsamında kişisel veri işleme ve başvuru esasları."
      currentPath={LEGAL_LINKS.KVKK}
    />
  );
}
