import type { ReactNode } from "react";
import type { CompanyInfo } from "@/lib/api/types";
import { LegalPlaceholderBadge } from "./RichLegalText";

interface CompanyInfoBlockProps {
  company: CompanyInfo;
  title?: string;
  compact?: boolean;
}

interface CompanyRow {
  label: string;
  content: ReactNode;
}

function renderFieldOrPlaceholder(
  value: string | undefined | null,
  placeholderLabel: string,
): ReactNode {
  const cleaned = value?.trim();
  return cleaned ? cleaned : <LegalPlaceholderBadge label={placeholderLabel} />;
}

function buildCompanyRows(company: CompanyInfo): CompanyRow[] {
  const addressParts = [
    company.address?.trim(),
    company.district?.trim(),
    company.city?.trim(),
    company.postalCode?.trim(),
  ].filter((part): part is string => Boolean(part));

  const cleanPhone = company.phone?.trim() || "";
  const cleanEmail = company.email?.trim() || "";
  const phoneHref = cleanPhone
    ? `tel:${cleanPhone.replace(/[^\d+]/g, "")}`
    : undefined;
  const emailHref = cleanEmail ? `mailto:${cleanEmail}` : undefined;

  const rows: CompanyRow[] = [
    {
      label: "Ticari Unvan",
      content: renderFieldOrPlaceholder(company.legalName, "Unvan"),
    },
    {
      label: "Marka / İşletme Adı",
      content: renderFieldOrPlaceholder(company.tradeName, "Marka Adı"),
    },
    {
      label: "MERSİS Numarası",
      content: renderFieldOrPlaceholder(company.mersisNo, "MERSİS No"),
    },
    {
      label: "Vergi Dairesi / Vergi No",
      content: (
        <>
          {renderFieldOrPlaceholder(company.taxOffice, "Vergi Dairesi")}
          {" / "}
          {renderFieldOrPlaceholder(company.taxNumber, "Vergi No")}
        </>
      ),
    },
    {
      label: "Ticaret Sicil No",
      content: renderFieldOrPlaceholder(
        company.tradeRegistryNo,
        "Ticaret Sicil No",
      ),
    },
    {
      label: "Merkez Adresi",
      content:
        addressParts.length > 0 ? (
          addressParts.join(", ")
        ) : (
          <LegalPlaceholderBadge label="Açık Adres" />
        ),
    },
    {
      label: "Telefon",
      content:
        cleanPhone && phoneHref ? (
          <a
            href={phoneHref}
            className="rounded-sm text-stone-900 underline decoration-amber-500/70 underline-offset-4 transition-colors hover:text-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            {cleanPhone}
          </a>
        ) : (
          <LegalPlaceholderBadge label="Telefon" />
        ),
    },
    {
      label: "E-posta",
      content:
        cleanEmail && emailHref ? (
          <a
            href={emailHref}
            className="rounded-sm text-stone-900 underline decoration-amber-500/70 underline-offset-4 transition-colors hover:text-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            {cleanEmail}
          </a>
        ) : (
          <LegalPlaceholderBadge label="E-posta" />
        ),
    },
  ];

  if (company.kepAddress?.trim()) {
    rows.push({
      label: "KEP Adresi",
      content: company.kepAddress.trim(),
    });
  }

  rows.push({
    label: "İnternet Sitesi",
    content: renderFieldOrPlaceholder(company.websiteUrl, "İnternet Sitesi"),
  });

  if (company.cargoCompany?.trim()) {
    rows.push({
      label: "Anlaşmalı Kargo Firması",
      content: company.cargoCompany.trim(),
    });
  }

  if (company.returnAddress?.trim()) {
    rows.push({
      label: "İade Adresi",
      content: company.returnAddress.trim(),
    });
  }

  return rows;
}

export function CompanyInfoBlock({
  company,
  title = "Satıcı / İşletme Künyesi",
  compact = false,
}: CompanyInfoBlockProps) {
  const rows = buildCompanyRows(company);

  return (
    <div
      className={`overflow-hidden rounded-xl border border-stone-200/90 bg-stone-50/70 ${
        compact ? "text-xs" : "text-sm"
      }`}
    >
      {title && (
        <div className="border-b border-stone-200/80 bg-stone-100/70 px-4 py-3 sm:px-5">
          <h3 className="font-serif text-sm font-semibold tracking-wide text-stone-900">
            {title}
          </h3>
        </div>
      )}
      <dl className="divide-y divide-stone-200/70">
        {rows.map((row) => (
          <div
            key={row.label}
            className="grid grid-cols-1 gap-1 px-4 py-2.5 sm:grid-cols-3 sm:gap-4 sm:px-5"
          >
            <dt className="font-medium text-stone-600">{row.label}</dt>
            <dd className="break-words text-stone-900 sm:col-span-2">
              {row.content}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
