import Link from "next/link";
import { Clock, CreditCard, FileText, Loader2, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { evaluateOrderReturnEligibility } from "@/lib/orders/orderStatus";
import { Order } from "./types";

interface OrderActionsProps {
  order: Order;
  retryingPayment?: boolean;
  onRetryPaymentClick?: () => void;
  onDetailClick: () => void;
  onTrackingClick: () => void;
  onReturnClick: () => void;
  onNotImplementedClick: () => void;
}

export function InvoiceButton({
  loading,
  onClick,
}: {
  loading: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="min-h-11 border-stone-200 text-stone-600"
      onClick={onClick}
      disabled={loading}
    >
      {loading ? (
        <>
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          <span className="sr-only">Fatura indiriliyor</span>
        </>
      ) : (
        "Fatura"
      )}
    </Button>
  );
}

export function OrderActions({
  order,
  retryingPayment = false,
  onRetryPaymentClick,
  onDetailClick,
  onTrackingClick,
  onReturnClick,
  onNotImplementedClick,
}: OrderActionsProps) {
  const returnEligibility = evaluateOrderReturnEligibility({
    status: order.statusCode,
    canReturn: order.canReturn ?? order.returnInfo?.canReturn,
    returnDeadline: order.returnDeadline ?? order.returnInfo?.returnDeadline,
    totalReturnableQuantity: order.returnInfo?.totalReturnableQuantity,
  });

  const { isStatusEligible, canRequestReturn, isReturnWindowExpired } =
    returnEligibility;

  return (
    <div className="flex w-full flex-wrap items-center gap-3 md:w-auto">
      {order.canRetryPayment && onRetryPaymentClick && (
        <Button
          type="button"
          className="min-h-[44px] flex-1 gap-2 bg-amber-600 text-white hover:bg-amber-700 md:flex-none"
          onClick={onRetryPaymentClick}
          disabled={retryingPayment}
        >
          {retryingPayment ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Yönlendiriliyor...
            </>
          ) : (
            <>
              <CreditCard className="h-4 w-4" aria-hidden="true" />
              Ödemeyi Tamamla
            </>
          )}
        </Button>
      )}
      {order.statusCode === "shipped" && (
        <Button
          type="button"
          className="min-h-[44px] flex-1 gap-2 bg-stone-900 text-white hover:bg-amber-600 md:flex-none"
          onClick={onTrackingClick}
        >
          <Truck className="h-4 w-4" aria-hidden="true" /> Kargo Takip
        </Button>
      )}
      {order.hasContract && (
        <Button
          asChild
          variant="outline"
          className="min-h-[44px] flex-1 gap-2 border-stone-200 text-stone-700 hover:border-amber-500/70 hover:text-stone-950 md:flex-none"
        >
          <Link href={`/profil/siparisler/${order.id}/sozlesme`}>
            <FileText className="h-4 w-4 text-amber-700" aria-hidden="true" />
            Sözleşmeyi Görüntüle
          </Link>
        </Button>
      )}
      {isStatusEligible ? (
        <>
          <Button
            type="button"
            variant="outline"
            className="min-h-[44px] flex-1 border-stone-200 md:flex-none"
            onClick={onDetailClick}
          >
            Sipariş Detayı
          </Button>
          {isReturnWindowExpired ? (
            <span
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-stone-200 bg-stone-50 px-3 text-xs font-medium text-stone-500"
              title="Bu sipariş için yasal iade süresi dolmuştur."
            >
              <Clock className="h-3.5 w-3.5 text-stone-400" aria-hidden="true" />
              İade süresi doldu
            </span>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="min-h-[44px] flex-1 border-rose-200 text-rose-600 md:flex-none"
              onClick={onReturnClick}
              disabled={!canRequestReturn}
            >
              {canRequestReturn ? "İade Talebi" : "İade Kapalı"}
            </Button>
          )}
          <Button
            type="button"
            className="min-h-[44px] flex-1 bg-stone-900 text-white hover:bg-amber-600 md:flex-none"
            onClick={onNotImplementedClick}
          >
            Tekrar Satın Al
          </Button>
        </>
      ) : (
        <Button
          type="button"
          variant="outline"
          className="min-h-[44px] flex-1 border-stone-200 md:flex-none"
          onClick={onDetailClick}
        >
          Sipariş Detayı
        </Button>
      )}
    </div>
  );
}
