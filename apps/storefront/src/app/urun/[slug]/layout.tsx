import { notFound } from "next/navigation";
import { getProductForPage } from "@/lib/api/server/catalogData";

interface ProductLayoutProps {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}

/**
 * Ürün yoksa 404'ü yükleme sınırının (loading.tsx) DIŞINDA veriyoruz: sınırın
 * içinde çağrılan notFound() akış başladıktan sonra çalıştığı için yanıt 200 döner.
 * getProductForPage React.cache ile sarılı; sayfa aynı isteği tekrar atmaz.
 */
export default async function ProductLayout({
  children,
  params,
}: ProductLayoutProps) {
  const { slug } = await params;
  const product = await getProductForPage(slug);

  if (!product) {
    notFound();
  }

  return children;
}
