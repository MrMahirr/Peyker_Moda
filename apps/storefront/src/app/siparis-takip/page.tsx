import { buildPageMetadata } from "@/lib/seo/pageMetadata";
import { OrderTrackingPageContent } from "./OrderTrackingPageContent";

export const metadata = buildPageMetadata({
  title: "Sipariş Takibi",
  path: "/siparis-takip",
  noindex: true,
});

export default function OrderTrackingPage() {
  return <OrderTrackingPageContent />;
}
