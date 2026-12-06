export const dynamic = "force-dynamic";

import type { MetadataRoute } from "next";
import { storeApi } from "@/lib/api";
import { getSitemapInfoRoutes, SITE_URL } from "@/lib/site/siteConfig";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const sitemapItems: MetadataRoute.Sitemap = [];
  const now = new Date();

  // 1. Core Storefront Static Pages
  const coreRoutes = [
    "",
    "/giyim",
    "/aksesuar",
    "/indirim",
    "/koleksiyonlar/cok-satanlar",
    "/koleksiyonlar/yeni-gelenler",
  ];

  coreRoutes.forEach((route) => {
    sitemapItems.push({
      url: `${SITE_URL}${route}`,
      lastModified: now,
      changeFrequency: route === "" ? "daily" : "weekly",
      priority: route === "" ? 1.0 : 0.8,
    });
  });

  // 2. Legal, Corporate & Help Pages (single source of truth from siteConfig)
  getSitemapInfoRoutes().forEach((route) => {
    sitemapItems.push({
      url: `${SITE_URL}${route}`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.6,
    });
  });

  // 3. Categories
  try {
    const categories = await storeApi.getCategories();
    categories.forEach((category) => {
      if (category.slug) {
        sitemapItems.push({
          url: `${SITE_URL}/koleksiyonlar/${category.slug}`,
          lastModified: now,
          changeFrequency: "weekly",
          priority: 0.7,
        });
      }
    });
  } catch (error) {
    console.error("Sitemap: Kategori çekilirken hata:", error);
  }

  // 4. Products
  try {
    const productData = await storeApi.getProducts({ limit: 1000 });
    productData.products.forEach((product) => {
      if (product.slug) {
        sitemapItems.push({
          url: `${SITE_URL}/urun/${product.slug}`,
          lastModified: new Date(product.createdAt || now),
          changeFrequency: "daily",
          priority: 0.9,
        });
      }
    });
  } catch (error) {
    console.error("Sitemap: Ürünler çekilirken hata:", error);
  }

  return sitemapItems;
}
