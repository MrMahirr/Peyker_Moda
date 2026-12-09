import { buildPageMetadata } from "@/lib/seo/pageMetadata";
import { ClothingPageContent } from "./ClothingPageContent";

export const metadata = buildPageMetadata({
  title: "Kadın Giyim",
  description:
    "Sezonluk kadın giyim koleksiyonumuzda elbise, üst giyim, dış giyim ve alt giyim tasarımlarını keşfedin.",
  path: "/giyim",
});

export default function ClothingPage() {
  return <ClothingPageContent />;
}
