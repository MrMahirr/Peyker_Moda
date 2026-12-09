import Link from "next/link";
import {
  LegalDocument,
  LegalPageLayout,
  LegalUnavailableState,
} from "@/components/legal";
import { getLegalDocument } from "@/lib/api/legalService";
import { buildFaqJsonLdFromDocument } from "@/lib/legal";
import { buildPageMetadata } from "@/lib/seo/pageMetadata";
import { serializeJsonLd } from "@/lib/seo/serializeJsonLd";
import { LEGAL_LINKS } from "@/lib/site/siteConfig";

export const revalidate = 60;

export const metadata = buildPageMetadata({
  title: "Sıkça Sorulan Sorular",
  description:
    "Peyker Moda sipariş, kargo, ücretsiz kargo eşiği, teslimat, ödeme güvenliği, iade ve değişim hakkında sıkça sorulan sorular.",
  path: LEGAL_LINKS.SSS,
});

export default async function SssPage() {
  const document = await getLegalDocument("sss");

  if (!document) {
    return (
      <LegalPageLayout
        title="Sıkça Sorulan Sorular"
        subtitle="Sipariş, kargo, ödeme, iade ve üyelik süreçlerine dair en çok merak edilen soruların yanıtları."
        eyebrow="Yardım Merkezi"
        currentPath={LEGAL_LINKS.SSS}
        showEffectiveDate={false}
        showPrintButton={false}
      >
        <LegalUnavailableState />
      </LegalPageLayout>
    );
  }

  const faqJsonLd = buildFaqJsonLdFromDocument(document);

  return (
    <>
      {faqJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqJsonLd) }}
        />
      )}
      <LegalPageLayout
        title={document.title}
        subtitle={document.description}
        eyebrow={document.eyebrow || "Yardım Merkezi"}
        legalVersion={document.version}
        currentPath={LEGAL_LINKS.SSS}
        relatedSlugs={document.related}
        showEffectiveDate={false}
        showPrintButton={false}
      >
        <div className="space-y-8">
          <LegalDocument document={document} />

          <div className="no-print rounded-xl border border-stone-200/90 bg-stone-50 p-5 sm:flex sm:items-center sm:justify-between sm:gap-4">
            <div>
              <p className="font-serif text-base font-semibold text-stone-900">
                Aradığınız yanıtı bulamadınız mı?
              </p>
              <p className="mt-1 text-sm text-stone-600">
                Müşteri hizmetleri ekibimizle doğrudan iletişime geçebilirsiniz.
              </p>
            </div>
            <Link
              href={LEGAL_LINKS.ILETISIM}
              className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-lg bg-stone-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 sm:mt-0"
            >
              İletişim Bilgileri
            </Link>
          </div>
        </div>
      </LegalPageLayout>
    </>
  );
}
