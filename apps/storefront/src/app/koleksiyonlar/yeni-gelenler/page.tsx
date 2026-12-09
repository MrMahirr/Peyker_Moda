import { buildPageMetadata } from "@/lib/seo/pageMetadata";
import { NewArrivalsPageContent } from "./NewArrivalsPageContent";

export const metadata = buildPageMetadata({
  title: "Yeni Gelenler",
  description:
    "Peyker Moda'nın yeni sezon kadın giyim ve aksesuar koleksiyonuna eklenen en yeni parçaları keşfedin.",
  path: "/koleksiyonlar/yeni-gelenler",
});

export default function NewArrivalsPage() {
  return <NewArrivalsPageContent />;
}
