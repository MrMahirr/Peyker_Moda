export const dynamic = "force-dynamic";

import type { MetadataRoute } from "next";
import { storeApi, type Product } from "@/lib/api";
import {
  getCategoryHref,
  getCollectionHref,
} from "@/lib/site/categoryRoutes";
import { getSitemapInfoRoutes, SITE_URL } from "@/lib/site/siteConfig";

const SITEMAP_PRODUCT_PAGE_SIZE = 100;
const SITEMAP_MAX_PAGES = 500;

async function fetchAllSitemapProducts(): Promise<Product[]> {
  const allProducts: Product[] = [];
  const seenIds = new Set<string>();
  let page = 1;
  let totalPages = 1;

  while (page <= totalPages && page <= SITEMAP_MAX_PAGES) {
    try {
      const result = await storeApi.getProducts({
        page,
        limit: SITEMAP_PRODUCT_PAGE_SIZE,
      });

      for (const product of result.products) {
        if (product.id && !seenIds.has(product.id)) {
          seenIds.add(product.id);
          allProducts.push(product);
        }
      }

      totalPages = Math.max(1, result.totalPages);
      if (result.products.length === 0) {
        break;
      }
      page += 1;
    } catch (error) {
      console.error(
        `Sitemap: Ürünler sayfa ${page} çekilirken hata:`,
        error,
      );
      break;
    }
  }

  return allProducts;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const sitemapItems: MetadataRoute.Sitemap = [];
  const seenUrls = new Set<string>();
  const now = new Date();

  const pushEntry = (entry: MetadataRoute.Sitemap[number]) => {
    if (seenUrls.has(entry.url)) return;
    seenUrls.add(entry.url);
    sitemapItems.push(entry);
  };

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
    pushEntry({
      url: `${SITE_URL}${route}`,
      lastModified: now,
      changeFrequency: route === "" ? "daily" : "weekly",
      priority: route === "" ? 1.0 : 0.8,
    });
  });

  // 2. Legal, Corporate & Help Pages (single source of truth from siteConfig)
  getSitemapInfoRoutes().forEach((route) => {
    pushEntry({
      url: `${SITE_URL}${route}`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.6,
    });
  });

  // 3. Collections
  try {
    const collections = await storeApi.getCollections();
    collections.forEach((collection) => {
      if (collection.slug) {
        pushEntry({
          url: `${SITE_URL}${getCollectionHref(collection.slug)}`,
          lastModified: now,
          changeFrequency: "weekly",
          priority: 0.75,
        });
      }
    });
  } catch (error) {
    console.error("Sitemap: Koleksiyonlar çekilirken hata:", error);
  }

  // 4. Categories (mapped to valid listing routes, not /koleksiyonlar/:slug)
  try {
    const categories = await storeApi.getCategories();
    categories.forEach((category) => {
      if (category.slug) {
        pushEntry({
          url: `${SITE_URL}${getCategoryHref(category.slug)}`,
          lastModified: now,
          changeFrequency: "weekly",
          priority: 0.7,
        });
      }
    });
  } catch (error) {
    console.error("Sitemap: Kategori çekilirken hata:", error);
  }

  // 5. Products (paginated in 100-item batches)
  try {
    const allProducts = await fetchAllSitemapProducts();
    allProducts.forEach((product) => {
      if (product.slug) {
        pushEntry({
          url: `${SITE_URL}/urun/${encodeURIComponent(product.slug)}`,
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
