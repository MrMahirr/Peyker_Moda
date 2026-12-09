import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "sonner";
import { CookieConsentBanner, ConsentProvider } from "@/components/consent";
import Footer from "@/components/layout/Footer";
import Header from "@/components/layout/Header";
import { CompanyInfoProvider } from "@/components/providers/CompanyInfoProvider";
import { MotionProvider } from "@/components/providers/MotionProvider";
import { getCompanyInfo } from "@/lib/api/companyService";
import { AuthProvider } from "@/lib/auth/AuthProvider";
import { CartProvider } from "@/lib/CartContext";
import { FavoritesProvider } from "@/lib/FavoritesContext";
import { serializeJsonLd } from "@/lib/seo/serializeJsonLd";
import { buildSiteJsonLd } from "@/lib/seo/siteJsonLd";
import { BRAND_CONFIG, SITE_URL } from "@/lib/site/siteConfig";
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
  title: {
    default: `${BRAND_CONFIG.name} | Kadın Giyim & Aksesuar`,
    template: `%s | ${BRAND_CONFIG.name}`,
  },
  description: BRAND_CONFIG.description,
  keywords: "kadın giyim, elbise, aksesuar, moda, online alışveriş, peyker moda",
  icons: {
    apple: "/apple-touch-icon.png",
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

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const companyInfo = await getCompanyInfo();
  const jsonLd = buildSiteJsonLd(companyInfo);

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
                    <Header />
                    <div className="flex min-h-screen flex-col">
                      {children}
                      <Footer />
                    </div>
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
