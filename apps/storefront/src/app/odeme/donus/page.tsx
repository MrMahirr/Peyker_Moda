import { buildPageMetadata } from "@/lib/seo/pageMetadata";
import PaymentReturnContent from "./PaymentReturnContent";

export const metadata = buildPageMetadata({
  title: "Ödeme Yönlendirmesi",
  path: "/odeme/donus",
  noindex: true,
  nofollow: true,
});

const ORDER_ID_PATTERN = /^[A-Za-z0-9_-]{8,128}$/;

export default async function PaymentReturnPage({
  searchParams,
}: {
  searchParams: Promise<{ orderId?: string | string[] }>;
}) {
  const params = await searchParams;
  const candidate = Array.isArray(params.orderId) ? "" : params.orderId?.trim() ?? "";
  const orderId = ORDER_ID_PATTERN.test(candidate) ? candidate : null;

  return (
    <PaymentReturnContent orderId={orderId} />
  );
}
