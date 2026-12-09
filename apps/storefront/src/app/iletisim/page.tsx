import Link from "next/link";
import { Clock, HelpCircle, Mail, MapPin, Package, Phone } from "lucide-react";
import {
  CompanyInfoBlock,
  LegalPageLayout,
  LegalPlaceholderBadge,
} from "@/components/legal";
import { getCompanyInfo } from "@/lib/api/companyService";
import { buildPageMetadata } from "@/lib/seo/pageMetadata";
import { LEGAL_LINKS } from "@/lib/site/siteConfig";

export const revalidate = 60;

export const metadata = buildPageMetadata({
  title: "İletişim",
  description:
    "Peyker Moda kurumsal künye bilgileri, telefon, e-posta, adres ve müşteri hizmetleri çalışma saatleri.",
  path: LEGAL_LINKS.ILETISIM,
});

export default async function IletisimPage() {
  const company = await getCompanyInfo();

  const cleanPhone = company.phone?.trim() || "";
  const cleanEmail = company.email?.trim() || "";
  const cleanHours = company.customerServiceHours?.trim() || "";
  const addressParts = [
    company.address?.trim(),
    company.district?.trim(),
    company.city?.trim(),
    company.postalCode?.trim(),
  ].filter((part): part is string => Boolean(part));
  const fullAddress = addressParts.join(", ");
  const explicitReturnAddress = company.returnAddress?.trim() || "";

  const phoneHref = cleanPhone
    ? `tel:${cleanPhone.replace(/[^\d+]/g, "")}`
    : undefined;
  const emailHref = cleanEmail ? `mailto:${cleanEmail}` : undefined;

  return (
    <LegalPageLayout
      title="İletişim"
      subtitle="Sipariş, teslimat, iade veya ürünler hakkında her türlü sorunuz için doğrudan iletişim kanallarımızdan bize ulaşabilirsiniz."
      eyebrow="Müşteri Hizmetleri ve Künye"
      legalVersion={company.legalVersion}
      currentPath={LEGAL_LINKS.ILETISIM}
      showEffectiveDate={false}
      showPrintButton={false}
    >
      <div className="space-y-10">
        {/* Direct Contact Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-stone-200/90 bg-stone-50/70 p-5">
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-stone-900 text-amber-400">
              <Phone className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="font-serif text-base font-bold text-stone-900">
              Telefon
            </h2>
            <p className="mt-1 text-xs text-stone-500">
              Müşteri hizmetleri destek hattı
            </p>
            <div className="mt-3 text-sm font-medium text-stone-900">
              {cleanPhone && phoneHref ? (
                <a
                  href={phoneHref}
                  className="inline-flex min-h-[44px] items-center rounded-sm underline decoration-amber-500/70 underline-offset-4 transition-colors hover:text-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  {cleanPhone}
                </a>
              ) : (
                <LegalPlaceholderBadge label="Telefon" />
              )}
            </div>
          </div>

          <div className="rounded-xl border border-stone-200/90 bg-stone-50/70 p-5">
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-stone-900 text-amber-400">
              <Mail className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="font-serif text-base font-bold text-stone-900">
              E-posta
            </h2>
            <p className="mt-1 text-xs text-stone-500">
              Sipariş, iade ve genel sorularınız için
            </p>
            <div className="mt-3 break-all text-sm font-medium text-stone-900">
              {cleanEmail && emailHref ? (
                <a
                  href={emailHref}
                  className="inline-flex min-h-[44px] items-center rounded-sm underline decoration-amber-500/70 underline-offset-4 transition-colors hover:text-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  {cleanEmail}
                </a>
              ) : (
                <LegalPlaceholderBadge label="E-posta" />
              )}
            </div>
          </div>

          <div className="rounded-xl border border-stone-200/90 bg-stone-50/70 p-5">
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-stone-900 text-amber-400">
              <Clock className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="font-serif text-base font-bold text-stone-900">
              Müşteri Hizmetleri Saatleri
            </h2>
            <p className="mt-2 text-sm text-stone-700">
              {cleanHours ? (
                cleanHours
              ) : (
                <LegalPlaceholderBadge label="Çalışma Saatleri" />
              )}
            </p>
            <p className="mt-1 text-xs text-stone-500">
              Resmî tatiller dışındaki çalışma saatlerimizde yanıt verilmektedir.
            </p>
          </div>

          <div className="rounded-xl border border-stone-200/90 bg-stone-50/70 p-5">
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-stone-900 text-amber-400">
              <MapPin className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="font-serif text-base font-bold text-stone-900">
              Adres ve İade Gönderim Adresi
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-stone-700">
              {fullAddress ? (
                fullAddress
              ) : (
                <LegalPlaceholderBadge label="Açık Adres" />
              )}
            </p>
            {explicitReturnAddress && explicitReturnAddress !== fullAddress && (
              <p className="mt-2 border-t border-stone-200 pt-2 text-xs text-stone-600">
                <span className="font-semibold text-stone-800">
                  İade Adresi:{" "}
                </span>
                {explicitReturnAddress}
              </p>
            )}
          </div>
        </div>

        {/* Full Legal Identity */}
        <CompanyInfoBlock company={company} title="Şirket Künyesi" />

        {/* Self-service quick links */}
        <div className="rounded-xl border border-stone-200/90 bg-stone-50/60 p-5">
          <h2 className="font-serif text-base font-bold text-stone-900">
            Hızlı İşlemler
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            Siparişinizin durumunu anında kontrol edebilir veya en sık sorulan
            soruların yanıtlarına göz atabilirsiniz.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              href={LEGAL_LINKS.SIPARIS_TAKIP}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <Package className="h-4 w-4" aria-hidden="true" />
              <span>Sipariş Takibi</span>
            </Link>
            <Link
              href={LEGAL_LINKS.SSS}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-800 transition-colors hover:border-amber-500 hover:text-stone-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <HelpCircle
                className="h-4 w-4 text-amber-700"
                aria-hidden="true"
              />
              <span>Sıkça Sorulan Sorular</span>
            </Link>
          </div>
        </div>
      </div>
    </LegalPageLayout>
  );
}
