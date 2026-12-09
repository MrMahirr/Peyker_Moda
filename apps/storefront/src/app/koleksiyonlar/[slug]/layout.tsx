import { notFound } from "next/navigation";
import { getCollectionForPage } from "@/lib/api/server/catalogData";

interface CollectionLayoutProps {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}

/**
 * Koleksiyon yoksa 404'ü yükleme sınırının (loading.tsx) DIŞINDA veriyoruz: sınırın
 * içinde çağrılan notFound() akış başladıktan sonra çalıştığı için yanıt 200 döner.
 * getCollectionForPage React.cache ile sarılı; sayfa aynı isteği tekrar atmaz.
 */
export default async function CollectionLayout({
  children,
  params,
}: CollectionLayoutProps) {
  const { slug } = await params;
  const collection = await getCollectionForPage(slug);

  if (!collection) {
    notFound();
  }

  return children;
}
