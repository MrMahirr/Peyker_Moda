import { buildPageMetadata } from "@/lib/seo/pageMetadata";
import { OrderContractPageContent } from "./OrderContractPageContent";

export const metadata = buildPageMetadata({
  title: "Sözleşme",
  noindex: true,
  nofollow: true,
});

export default function OrderContractPage() {
  return <OrderContractPageContent />;
}
