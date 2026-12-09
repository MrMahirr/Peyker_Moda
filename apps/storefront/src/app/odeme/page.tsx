import { buildPageMetadata } from "@/lib/seo/pageMetadata";
import { CheckoutPageContent } from "./CheckoutPageContent";

export const metadata = buildPageMetadata({
  title: "Ödeme",
  path: "/odeme",
  noindex: true,
});

export default function CheckoutPage() {
  return <CheckoutPageContent />;
}
