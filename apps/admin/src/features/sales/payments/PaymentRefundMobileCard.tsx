import { Link } from 'react-router-dom';
import { Eye } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/utils/formatters';
import type { PaymentAttemptListItem } from '../types';
import { formatOrderDate } from '../orders/orderConstants';
import { PaymentAttemptStatusBadge } from '../orders/OrderStatusBadge';
import { PaymentProviderBadge } from './PaymentProviderBadge';

interface PaymentRefundMobileCardProps {
    attempt: PaymentAttemptListItem;
    onOpenOrder: (orderId: string) => void;
}

export const PaymentRefundMobileCard = ({
    attempt,
    onOpenOrder,
}: PaymentRefundMobileCardProps) => {
    const hasInstallment =
        attempt.installment !== null &&
        attempt.installment !== undefined &&
        attempt.installment > 1;

    return (
        <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                        <Link
                            to={`/sales/orders/${attempt.order.id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center font-mono text-xs font-bold text-zinc-900 bg-zinc-100 hover:bg-zinc-200/80 px-2 py-1 rounded-md border border-zinc-200/70 transition-colors"
                        >
                            {attempt.order.orderNumber}
                        </Link>
                        <PaymentAttemptStatusBadge status={attempt.status} />
                        <PaymentProviderBadge provider={attempt.provider} />
                    </div>
                    <p className="text-sm font-semibold text-zinc-900 truncate">
                        {attempt.order.customerName || 'Müşteri belirtilmemiş'}
                    </p>
                    {attempt.providerPaymentId && (
                        <p className="font-mono text-[11px] text-zinc-500 break-all">
                            İşlem no: {attempt.providerPaymentId}
                        </p>
                    )}
                </div>

                <div className="text-right shrink-0">
                    <span className="font-mono text-base font-bold text-zinc-900 tabular-nums">
                        {formatCurrency(Number(attempt.price))}
                    </span>
                    {hasInstallment && (
                        <p className="text-[11px] font-medium text-zinc-500">
                            {attempt.installment} taksit
                        </p>
                    )}
                </div>
            </div>

            {attempt.errorMessage && (
                <div className="rounded-lg border border-red-200/80 bg-red-50 px-3 py-2 text-xs text-red-700 leading-relaxed break-words">
                    {attempt.errorMessage}
                </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-zinc-100">
                <span className="text-xs font-medium text-zinc-500 whitespace-nowrap">
                    {formatOrderDate(attempt.createdAt)}
                </span>

                <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="min-h-11 text-zinc-600 hover:text-zinc-900 shrink-0"
                    onClick={(e) => {
                        e.stopPropagation();
                        onOpenOrder(attempt.order.id);
                    }}
                    icon={<Eye className="h-4 w-4" />}
                >
                    Sipariş Detayı
                </Button>
            </div>
        </div>
    );
};
