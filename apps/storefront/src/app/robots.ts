import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site/siteConfig";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/profil",
        "/sepet",
        "/odeme",
        "/siparis-takip",
        "/api/",
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
