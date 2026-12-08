import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "sonner";
import { CookieConsentBanner, ConsentProvider } from "@/components/consent";
import { CompanyInfoProvider } from "@/components/providers/CompanyInfoProvider";
import { MotionProvider } from "@/components/providers/MotionProvider";
import { getCompanyInfo } from "@/lib/api/companyService";
import type { CompanyInfoResponse } from "@/lib/api/types";
import { AuthProvider } from "@/lib/auth/AuthProvider";
import { CartProvider } from "@/lib/CartContext";
import { FavoritesProvider } from "@/lib/FavoritesContext";
import { serializeJsonLd } from "@/lib/seo/serializeJsonLd";
import {
  BRAND_CONFIG,
  SITE_URL,
  SOCIAL_LINKS,
} from "@/lib/site/siteConfig";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin", "latin-ext"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin", "latin-ext"],
});

export const metadata: Metadata = {
  title: `${BRAND_CONFIG.name} | Kadın Giyim & Aksesuar`,
  description: BRAND_CONFIG.description,
  keywords: "kadın giyim, elbise, aksesuar, moda, online alışveriş, peyker moda",
  icons: {
    icon: BRAND_CONFIG.logoPath,
    apple: BRAND_CONFIG.logoPath,
  },
  metadataBase: new URL(SITE_URL),
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    title: `${BRAND_CONFIG.name} | Kadın Giyim & Aksesuar`,
    description: BRAND_CONFIG.description,
    url: SITE_URL,
    siteName: BRAND_CONFIG.name,
    images: [
      {
        url: BRAND_CONFIG.ogImagePath,
        width: 1200,
        height: 630,
        alt: `${BRAND_CONFIG.name} - Kadın Giyim ve Aksesuar`,
      },
    ],
    locale: BRAND_CONFIG.locale,
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: `${BRAND_CONFIG.name} | Kadın Giyim & Aksesuar`,
    description: BRAND_CONFIG.description,
    images: [BRAND_CONFIG.ogImagePath],
    creator: BRAND_CONFIG.twitterHandle,
  },
};

function buildOrganizationJsonLd(company: CompanyInfoResponse) {
  const siteUrl = company.websiteUrl?.trim() || SITE_URL;
  const sameAs = SOCIAL_LINKS.filter(
    (link) => link.external && link.url.startsWith("http"),
  ).map((link) => link.url);

  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": ["Organization", "OnlineStore"],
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

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const companyInfo = await getCompanyInfo();
  const jsonLd = buildOrganizationJsonLd(companyInfo);

  return (
    <html lang="tr">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[200] focus:rounded-lg focus:bg-stone-900 focus:px-4 focus:py-3 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2"
        >
          Ana içeriğe geç
        </a>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
        />
        <MotionProvider>
          <CompanyInfoProvider initialCompany={companyInfo}>
            <ConsentProvider legalVersion={companyInfo.legalVersion}>
              <AuthProvider>
                <CartProvider>
                  <FavoritesProvider>
                    {children}
                    <CookieConsentBanner />
                    <Toaster position="top-right" richColors />
                  </FavoritesProvider>
                </CartProvider>
              </AuthProvider>
            </ConsentProvider>
          </CompanyInfoProvider>
        </MotionProvider>
      </body>
    </html>
  );
}
