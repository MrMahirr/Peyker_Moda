import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CollectionLookbookView } from "@/components/catalog/sections/CollectionLookbookView";
import Footer from "@/components/layout/Footer";
import Header from "@/components/layout/Header";
import { getCollectionForPage } from "@/lib/api/server/catalogData";
import { buildBreadcrumbJsonLd, buildJsonLdGraph } from "@/lib/seo/jsonLd";
import { serializeJsonLd } from "@/lib/seo/serializeJsonLd";
import { buildMetaDescription, toAbsoluteUrl } from "@/lib/seo/url";
import { getCollectionHref } from "@/lib/site/categoryRoutes";
import { BRAND_CONFIG } from "@/lib/site/siteConfig";

export const revalidate = 300;

// Build aşamasında API yok; sayfalar ilk istekte üretilip `revalidate` süresince önbellekte tutulur.
export async function generateStaticParams() {
  return [];
}

interface CollectionPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: CollectionPageProps): Promise<Metadata> {
  const { slug } = await params;
  const collection = await getCollectionForPage(slug);

  if (!collection) {
    return {
      title: "Koleksiyon bulunamadı",
      robots: { index: false },
    };
  }

  const fullTitle = `${collection.title} | ${BRAND_CONFIG.name}`;
  const description = buildMetaDescription(
    collection.description,
    `${BRAND_CONFIG.name} ${collection.title} koleksiyonunu keşfedin.`,
    155,
  );
  const canonicalPath = getCollectionHref(slug);
  const ogImageUrl = collection.coverImage?.trim()
    ? toAbsoluteUrl(collection.coverImage)
    : toAbsoluteUrl(BRAND_CONFIG.ogImagePath);

  return {
    title: collection.title,
    description,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      title: fullTitle,
      description,
      url: toAbsoluteUrl(canonicalPath),
      siteName: BRAND_CONFIG.name,
      images: [
        {
          url: ogImageUrl,
          alt: collection.title,
        },
      ],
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

export default async function DynamicCollectionPage({
  params,
}: CollectionPageProps) {
  const { slug } = await params;
  const collection = await getCollectionForPage(slug);

  if (!collection) {
    notFound();
  }

  const jsonLd = buildJsonLdGraph([
    buildBreadcrumbJsonLd([
      { name: "Ana Sayfa", path: "/" },
      { name: collection.title, path: getCollectionHref(slug) },
    ]),
  ]);

  return (
    <div className="min-h-screen bg-[#F8F5F2] font-sans text-stone-900 selection:bg-stone-300">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <Header />
      <main id="main-content" tabIndex={-1} className="outline-none">
        <CollectionLookbookView slug={slug} collection={collection} />
      </main>
      <Footer />
    </div>
  );
}
