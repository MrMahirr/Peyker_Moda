import type { Metadata } from "next";
import { BRAND_CONFIG, buildCanonicalUrl } from "@/lib/site/siteConfig";

export interface PageMetadataParams {
  title: string;
  description?: string;
  path?: string;
  noindex?: boolean;
  nofollow?: boolean;
}

export function buildPageMetadata({
  title,
  description,
  path,
  noindex = false,
  nofollow = false,
}: PageMetadataParams): Metadata {
  const metadata: Metadata = {
    title,
    ...(description ? { description } : {}),
  };

  if (noindex || nofollow) {
    metadata.robots = {
      index: !noindex,
      follow: !nofollow,
    };
    return metadata;
  }

  const fullTitle = `${title} | ${BRAND_CONFIG.name}`;
  const canonicalPath = path
    ? path.startsWith("/")
      ? path
      : `/${path}`
    : undefined;
  const canonicalUrl = canonicalPath
    ? buildCanonicalUrl(canonicalPath)
    : undefined;

  if (canonicalPath) {
    metadata.alternates = {
      canonical: canonicalPath,
    };
  }

  metadata.openGraph = {
    title: fullTitle,
    ...(description ? { description } : {}),
    ...(canonicalUrl ? { url: canonicalUrl } : {}),
    siteName: BRAND_CONFIG.name,
    images: [
      {
        url: BRAND_CONFIG.ogImagePath,
        width: 1200,
        height: 630,
        alt: `${BRAND_CONFIG.name} - ${title}`,
      },
    ],
    locale: BRAND_CONFIG.locale,
    type: "website",
  };

  metadata.twitter = {
    card: "summary_large_image",
    title: fullTitle,
    ...(description ? { description } : {}),
    images: [BRAND_CONFIG.ogImagePath],
    creator: BRAND_CONFIG.twitterHandle,
  };

  return metadata;
}
