import type { CompanyInfoResponse } from "@/lib/api/types";
import { BRAND_CONFIG, SITE_URL, SOCIAL_LINKS } from "@/lib/site/siteConfig";

const ORGANIZATION_ID = `${SITE_URL}/#organization`;
const WEBSITE_ID = `${SITE_URL}/#website`;

export function buildOrganizationJsonLd(
  company: CompanyInfoResponse,
): Record<string, unknown> {
  const siteUrl = company.websiteUrl?.trim() || SITE_URL;
  const sameAs = SOCIAL_LINKS.filter(
    (link) => link.external && link.url.startsWith("http"),
  ).map((link) => link.url);

  const jsonLd: Record<string, unknown> = {
    "@type": ["Organization", "OnlineStore"],
    "@id": ORGANIZATION_ID,
    name: company.tradeName?.trim() || BRAND_CONFIG.name,
    url: siteUrl,
    logo: `${siteUrl.replace(/\/+$/, "")}${BRAND_CONFIG.logoPath}`,
    description: BRAND_CONFIG.description,
  };

  if (company.legalName?.trim()) {
    jsonLd.legalName = company.legalName.trim();
  }

  if (company.email?.trim()) {
    jsonLd.email = company.email.trim();
  }

  if (company.phone?.trim()) {
    jsonLd.telephone = company.phone.trim();
  }

  if (company.phone?.trim() || company.email?.trim()) {
    const contactPoint: Record<string, unknown> = {
      "@type": "ContactPoint",
      contactType: "customer service",
      areaServed: "TR",
      availableLanguage: "Turkish",
    };
    if (company.phone?.trim()) {
      contactPoint.telephone = company.phone.trim();
    }
    if (company.email?.trim()) {
      contactPoint.email = company.email.trim();
    }
    jsonLd.contactPoint = contactPoint;
  }

  if (company.address?.trim() || company.city?.trim()) {
    const postalAddress: Record<string, unknown> = {
      "@type": "PostalAddress",
      addressCountry: "TR",
    };
    if (company.address?.trim()) {
      postalAddress.streetAddress = company.address.trim();
    }
    if (company.district?.trim()) {
      postalAddress.addressRegion = company.district.trim();
    }
    if (company.city?.trim()) {
      postalAddress.addressLocality = company.city.trim();
    }
    if (company.postalCode?.trim()) {
      postalAddress.postalCode = company.postalCode.trim();
    }
    jsonLd.address = postalAddress;
  }

  if (sameAs.length > 0) {
    jsonLd.sameAs = sameAs;
  }

  return jsonLd;
}

export function buildWebSiteJsonLd(): Record<string, unknown> {
  return {
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    url: SITE_URL,
    name: BRAND_CONFIG.name,
    inLanguage: "tr-TR",
    publisher: {
      "@id": ORGANIZATION_ID,
    },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${SITE_URL}/ara?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

export function buildSiteJsonLd(
  company: CompanyInfoResponse,
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@graph": [buildOrganizationJsonLd(company), buildWebSiteJsonLd()],
  };
}
