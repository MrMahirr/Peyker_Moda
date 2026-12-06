import { Mail, MapPin, Phone } from "lucide-react";
import type { CompanyInfoResponse } from "@/lib/api/types";

interface FooterCompanyBarProps {
  company: CompanyInfoResponse;
}

export function FooterCompanyBar({ company }: FooterCompanyBarProps) {
  const fullAddressParts = [
    company.address?.trim(),
    company.district?.trim(),
    company.city?.trim(),
    company.postalCode?.trim(),
  ].filter((part): part is string => Boolean(part && part.length > 0));

  const fullAddress = fullAddressParts.join(", ");
  const cleanPhoneHref = company.phone?.trim()
    ? `tel:${company.phone.replace(/[^\d+]/g, "")}`
    : "";
  const cleanEmailHref = company.email?.trim()
    ? `mailto:${company.email.trim()}`
    : "";

  const legalItems: Array<{ label: string; value: string }> = [];

  if (company.legalName?.trim()) {
    legalItems.push({ label: "Unvan", value: company.legalName.trim() });
  }
  if (company.mersisNo?.trim()) {
    legalItems.push({ label: "MERSİS", value: company.mersisNo.trim() });
  }
  if (company.taxOffice?.trim() || company.taxNumber?.trim()) {
    const taxText = [company.taxOffice?.trim(), company.taxNumber?.trim()]
      .filter(Boolean)
      .join(" / ");
    legalItems.push({ label: "Vergi Dairesi / No", value: taxText });
  }

  const hasContactDetails =
    Boolean(fullAddress) ||
    Boolean(company.phone?.trim()) ||
    Boolean(company.email?.trim());

  if (legalItems.length === 0 && !hasContactDetails) {
    return null;
  }

  return (
    <div className="border-t border-stone-800/90 py-6 text-xs leading-relaxed text-stone-300">
      <div className="space-y-3">
        {legalItems.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
            {legalItems.map((item) => (
              <span key={item.label} className="inline-flex gap-1.5">
                <span className="font-medium text-stone-400">{item.label}:</span>
                <span className="text-stone-200">{item.value}</span>
              </span>
            ))}
          </div>
        )}

        {hasContactDetails && (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-stone-300">
            {fullAddress && (
              <span className="inline-flex items-start gap-1.5">
                <MapPin
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400/90"
                  aria-hidden="true"
                />
                <span>{fullAddress}</span>
              </span>
            )}

            {company.phone?.trim() && (
              <a
                href={cleanPhoneHref}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-sm transition-colors hover:text-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <Phone
                  className="h-3.5 w-3.5 shrink-0 text-amber-400/90"
                  aria-hidden="true"
                />
                <span>{company.phone.trim()}</span>
              </a>
            )}

            {company.email?.trim() && (
              <a
                href={cleanEmailHref}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-sm transition-colors hover:text-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <Mail
                  className="h-3.5 w-3.5 shrink-0 text-amber-400/90"
                  aria-hidden="true"
                />
                <span>{company.email.trim()}</span>
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
