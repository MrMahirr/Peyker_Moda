import { buildPageMetadata } from "@/lib/seo/pageMetadata";
import { BestSellersPageContent } from "./BestSellersPageContent";

export const metadata = buildPageMetadata({
  title: "Çok Satanlar",
  description:
    "Müşterilerimizin en çok tercih ettiği ikonik kadın giyim ve aksesuar parçalarını keşfedin.",
  path: "/koleksiyonlar/cok-satanlar",
});

export default function BestSellersPage() {
  return <BestSellersPageContent />;
}
