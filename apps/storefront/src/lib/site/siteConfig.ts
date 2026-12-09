import type { Metadata } from "next";

export enum SocialPlatform {
  INSTAGRAM = "Instagram",
  PINTEREST = "Pinterest",
  TWITTER = "Twitter",
  FACEBOOK = "Facebook",
}

export interface SocialLinkItem {
  platform: SocialPlatform | string;
  url: string;
  label: string;
  external?: boolean;
}

export type FooterLinkGroup = "corporate" | "help" | "legal";

export interface SiteRouteItem {
  title: string;
  slug: string;
  footerGroup: FooterLinkGroup;
  description: string;
  showInSitemap?: boolean;
}

const rawSiteUrl =
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://peykermoda.com";

export const SITE_URL = rawSiteUrl.replace(/\/+$/, "");

export const BRAND_CONFIG = {
  name: "Peyker Moda",
  shortName: "PEYKER MODA",
  slogan:
    "Zarafet ve modernliği buluşturan zamansız kadın giyim ve aksesuar koleksiyonları.",
  description:
    "Zarif kadın giyim, aksesuar ve en yeni moda trendleri. Güvenli ödeme ve kolay iade.",
  logoPath: "/peykermoda-logo-512.png",
  ogImagePath: "/og-image.jpg",
  locale: "tr_TR",
  twitterHandle: "@peykermoda",
} as const;

export const SOCIAL_LINKS: SocialLinkItem[] = [
  {
    platform: SocialPlatform.INSTAGRAM,
    url: "https://instagram.com/peykermoda",
    label: "Instagram",
    external: true,
  },
  {
    platform: "Location",
    url: "https://maps.app.goo.gl/T3pX11Tc8hH4Fq3v6",
    label: "Konum",
    external: true,
  },
];

export const SITE_INFO_ROUTES: readonly SiteRouteItem[] = [
  // Kurumsal
  {
    title: "Hakkımızda",
    slug: "/hakkimizda",
    footerGroup: "corporate",
    description:
      "Peyker Moda'nın tasarım anlayışı, kalite yaklaşımı ve marka hikayesi.",
    showInSitemap: true,
  },
  {
    title: "İletişim",
    slug: "/iletisim",
    footerGroup: "corporate",
    description:
      "Peyker Moda kurumsal künye, müşteri hizmetleri çalışma saatleri ve iletişim kanalları.",
    showInSitemap: true,
  },
  {
    title: "Sıkça Sorulan Sorular",
    slug: "/sss",
    footerGroup: "corporate",
    description:
      "Sipariş, kargo, teslimat, iade, değişim ve ödeme süreçleri hakkında sıkça sorulan sorular.",
    showInSitemap: true,
  },

  // Yardım
  {
    title: "Teslimat ve Kargo",
    slug: "/teslimat-ve-kargo",
    footerGroup: "help",
    description:
      "Kargo ücretleri, ücretsiz kargo koşulları, teslimat süreleri ve kargo takip bilgileri.",
    showInSitemap: true,
  },
  {
    title: "İade ve Değişim",
    slug: "/iade-ve-degisim",
    footerGroup: "help",
    description:
      "14 gün cayma hakkı, iade koşulları, bedel iadesi ve değişim süreçleri hakkında detaylı bilgi.",
    showInSitemap: true,
  },
  {
    title: "Sipariş Takibi",
    slug: "/siparis-takip",
    footerGroup: "help",
    description: "Sipariş numaranızla kargo ve sipariş durumunuzu sorgulayın.",
    showInSitemap: false,
  },

  // Yasal
  {
    title: "Mesafeli Satış Sözleşmesi",
    slug: "/mesafeli-satis-sozlesmesi",
    footerGroup: "legal",
    description:
      "6502 sayılı Tüketicinin Korunması Hakkında Kanun ve Mesafeli Sözleşmeler Yönetmeliği uyarınca mesafeli satış sözleşmesi.",
    showInSitemap: true,
  },
  {
    title: "Ön Bilgilendirme Formu",
    slug: "/on-bilgilendirme-formu",
    footerGroup: "legal",
    description:
      "Mesafeli Sözleşmeler Yönetmeliği madde 5 uyarınca sipariş öncesi ön bilgilendirme formu.",
    showInSitemap: true,
  },
  {
    title: "KVKK Aydınlatma Metni",
    slug: "/kvkk-aydinlatma-metni",
    footerGroup: "legal",
    description:
      "6698 sayılı Kişisel Verilerin Korunması Kanunu kapsamında kişisel verilerin işlenmesine ilişkin aydınlatma metni.",
    showInSitemap: true,
  },
  {
    title: "Çerez Politikası",
    slug: "/cerez-politikasi",
    footerGroup: "legal",
    description:
      "Sitemizde kullanılan çerezler, tarayıcı depolama teknolojileri ve çerez tercih yönetimi.",
    showInSitemap: true,
  },
  {
    title: "Gizlilik Politikası",
    slug: "/gizlilik-politikasi",
    footerGroup: "legal",
    description:
      "Peyker Moda web sitesi gizlilik ilkeleri ve veri güvenliği uygulamaları.",
    showInSitemap: true,
  },
  {
    title: "Kullanım Koşulları",
    slug: "/kullanim-kosullari",
    footerGroup: "legal",
    description:
      "Peyker Moda çevrimiçi mağaza kullanım koşulları, üyelik ve fikri mülkiyet kuralları.",
    showInSitemap: true,
  },
] as const;

export const LEGAL_LINKS = {
  MESAFELI_SATIS: "/mesafeli-satis-sozlesmesi",
  ON_BILGILENDIRME: "/on-bilgilendirme-formu",
  IADE_VE_DEGISIM: "/iade-ve-degisim",
  TESLIMAT_VE_KARGO: "/teslimat-ve-kargo",
  KVKK: "/kvkk-aydinlatma-metni",
  CEREZ_POLITIKASI: "/cerez-politikasi",
  GIZLILIK_POLITIKASI: "/gizlilik-politikasi",
  KULLANIM_KOSULLARI: "/kullanim-kosullari",
  HAKKIMIZDA: "/hakkimizda",
  ILETISIM: "/iletisim",
  SSS: "/sss",
  SIPARIS_TAKIP: "/siparis-takip",
} as const;

export function getRoutesByFooterGroup(group: FooterLinkGroup): SiteRouteItem[] {
  return SITE_INFO_ROUTES.filter((route) => route.footerGroup === group);
}

export function getSitemapInfoRoutes(): string[] {
  return SITE_INFO_ROUTES.filter((route) => route.showInSitemap !== false).map(
    (route) => route.slug,
  );
}

export function buildCanonicalUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${SITE_URL}${normalizedPath}`;
}

export function buildPageMetadata(params: {
  title: string;
  description: string;
  path: string;
}): Metadata {
  const fullTitle = `${params.title} | ${BRAND_CONFIG.name}`;
  const canonical = buildCanonicalUrl(params.path);

  return {
    title: fullTitle,
    description: params.description,
    alternates: {
      canonical,
    },
    openGraph: {
      title: fullTitle,
      description: params.description,
      url: canonical,
      siteName: BRAND_CONFIG.name,
      locale: BRAND_CONFIG.locale,
      type: "website",
    },
    twitter: {
      card: "summary",
      title: fullTitle,
      description: params.description,
    },
  };
}
