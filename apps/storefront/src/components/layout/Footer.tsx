"use client";

import { useCompanyInfo } from "@/components/providers/CompanyInfoProvider";
import type { CompanyInfoResponse } from "@/lib/api/types";
import { FooterBrandSection } from "./footer/FooterBrandSection";
import { FooterCompanyBar } from "./footer/FooterCompanyBar";
import { FooterLinkColumns } from "./footer/FooterLinkColumns";
import { PaymentLogosBar } from "./footer/PaymentLogosBar";

interface FooterProps {
  company?: CompanyInfoResponse;
}

export default function Footer({ company: companyProp }: FooterProps = {}) {
  const { company: contextCompany } = useCompanyInfo();
  const company = companyProp ?? contextCompany;
  const currentYear = new Date().getFullYear();

  return (
    <footer className="no-print border-t border-stone-800 bg-stone-900 text-stone-100">
      <div className="container mx-auto max-w-7xl px-4 pt-14 pb-10 md:px-8 md:pt-16">
        <div className="grid grid-cols-1 gap-10 pb-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1.95fr)] lg:gap-12">
          <FooterBrandSection tradeName={company.tradeName} />
          <FooterLinkColumns />
        </div>

        <FooterCompanyBar company={company} />

        <div className="flex flex-col items-start justify-between gap-5 border-t border-stone-800/90 pt-6 md:flex-row md:items-center">
          <p className="text-xs text-stone-400">
            &copy; {currentYear} {company.tradeName || "Peyker Moda"}. Tüm hakları
            saklıdır.
          </p>

          <PaymentLogosBar />
        </div>
      </div>
    </footer>
  );
}
