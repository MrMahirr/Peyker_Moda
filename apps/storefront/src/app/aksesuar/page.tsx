import { buildPageMetadata } from "@/lib/seo/pageMetadata";
import { AccessoriesPageContent } from "./AccessoriesPageContent";

export const metadata = buildPageMetadata({
  title: "Aksesuar",
  description:
    "Stilinizi zarafetle tamamlayan modern kadın aksesuar koleksiyonumuzu keşfedin.",
  path: "/aksesuar",
});

export default function AccessoriesPage() {
  return <AccessoriesPageContent />;
}
