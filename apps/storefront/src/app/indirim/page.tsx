import { buildPageMetadata } from "@/lib/seo/pageMetadata";
import { SalePageContent } from "./SalePageContent";

export const metadata = buildPageMetadata({
  title: "İndirimli Ürünler",
  description:
    "Sezon indirimleri ve özel fiyatlı kadın giyim ile aksesuar fırsatlarını keşfedin.",
  path: "/indirim",
});

export default function SalePage() {
  return <SalePageContent />;
}
