import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductDetailView } from "@/components/product/ProductDetailView";
import {
  getProductForPage,
  getShippingInfoForPage,
} from "@/lib/api/server/catalogData";
import {
  buildBreadcrumbJsonLd,
  buildJsonLdGraph,
  type BreadcrumbItem,
} from "@/lib/seo/jsonLd";
import {
  buildProductFallbackDescription,
  buildProductJsonLd,
} from "@/lib/seo/productJsonLd";
import { serializeJsonLd } from "@/lib/seo/serializeJsonLd";
import { buildMetaDescription, toAbsoluteUrl } from "@/lib/seo/url";
import { getCategoryHref } from "@/lib/site/categoryRoutes";
import { BRAND_CONFIG } from "@/lib/site/siteConfig";
import { resolveProductImages } from "@/lib/utils";

export const revalidate = 300;

// Build aşamasında API yok; sayfalar ilk istekte üretilip `revalidate` süresince önbellekte tutulur.
export async function generateStaticParams() {
  return [];
}

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductForPage(slug);

  if (!product) {
    return {
      title: "Ürün bulunamadı",
      robots: { index: false },
    };
  }

  const fullTitle = `${product.name} | ${BRAND_CONFIG.name}`;
  const description = buildMetaDescription(
    product.description,
    buildProductFallbackDescription(product.name),
    155,
  );
  const canonicalPath = `/urun/${encodeURIComponent(product.slug)}`;
  const resolvedImages = resolveProductImages(product.images);
  const primaryImage = resolvedImages[0];
  const ogImageUrl = primaryImage
    ? toAbsoluteUrl(primaryImage)
    : toAbsoluteUrl(BRAND_CONFIG.ogImagePath);
  const ogImage = primaryImage
    ? {
        url: ogImageUrl,
        alt: product.name,
      }
    : {
        url: ogImageUrl,
        width: 1200,
        height: 630,
        alt: product.name,
      };

  return {
    title: product.name,
    description,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      title: fullTitle,
      description,
      url: toAbsoluteUrl(canonicalPath),
      siteName: BRAND_CONFIG.name,
      images: [ogImage],
      locale: BRAND_CONFIG.locale,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [ogImageUrl],
    },
  };
}

export default async function ProductDetailPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const [product, shippingInfo] = await Promise.all([
    getProductForPage(slug),
    getShippingInfoForPage(),
  ]);

  if (!product) {
    notFound();
  }

  const breadcrumbItems: BreadcrumbItem[] = [
    { name: "Ana Sayfa", path: "/" },
    ...(product.category?.slug && product.category?.name
      ? [
          {
            name: product.category.name,
            path: getCategoryHref(product.category.slug),
          },
        ]
      : []),
    {
      name: product.name,
      path: `/urun/${encodeURIComponent(product.slug)}`,
    },
  ];

  const jsonLd = buildJsonLdGraph([
    buildProductJsonLd(product),
    buildBreadcrumbJsonLd(breadcrumbItems),
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <ProductDetailView
        key={product.id}
        product={product}
        shippingInfo={shippingInfo}
      />
    </>
  );
}
