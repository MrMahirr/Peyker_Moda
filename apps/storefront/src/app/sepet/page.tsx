import { buildPageMetadata } from "@/lib/seo/pageMetadata";
import { CartPageContent } from "./CartPageContent";

export const metadata = buildPageMetadata({
  title: "Sepetim",
  path: "/sepet",
  noindex: true,
});

export default function CartPage() {
  return <CartPageContent />;
}
