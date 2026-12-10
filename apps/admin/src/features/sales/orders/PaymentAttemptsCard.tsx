import { AlertTriangle, CreditCard, ShieldAlert } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/utils/formatters';
import type { Order } from '../services/orders.service';
import { formatOrderDate } from './orderConstants';
import { PaymentAttemptStatusBadge } from './OrderStatusBadge';
import { getPaymentProviderLabel, getPaymentProviderPanelName } from '../payments/paymentProviders';
import { PaymentProviderBadge } from '../payments/PaymentProviderBadge';

interface PaymentAttemptsCardProps {
    order: Order;
    isAdmin: boolean;
    disabled?: boolean;
    onConfirmProviderRefund: () => void;
}

export const PaymentAttemptsCard = ({
    order,
    isAdmin,
    disabled = false,
    onConfirmProviderRefund,
}: PaymentAttemptsCardProps) => {
    const attempts = order.paymentAttempts;
    if (!attempts || attempts.length === 0) {
        return null;
    }

    const refundAttempt = attempts.find((attempt) => attempt.status === 'REFUND_REQUIRED');
    const hasRefundRequired = refundAttempt?.status === 'REFUND_REQUIRED';
    const canConfirmProviderRefund =
        hasRefundRequired && isAdmin && order.status !== 'CANCELLED';

    return (
        <Card padding={false} className="overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-zinc-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                    <CreditCard className="w-5 h-5 text-zinc-600 shrink-0" />
                    <h3 className="font-semibold text-zinc-900">Ödeme Denemeleri</h3>
                </div>
                <Badge variant="neutral">{attempts.length} kayıt</Badge>
            </div>

            {refundAttempt?.status === 'REFUND_REQUIRED' && (
                <div
                    role="alert"
                    className="mx-4 sm:mx-6 mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3"
                >
                    <div className="flex items-start gap-2.5 text-amber-900">
                        <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                        <p className="text-sm font-semibold leading-relaxed">
                            Bu siparişte {getPaymentProviderLabel(refundAttempt.provider)} iadesi doğrulanamadı. {getPaymentProviderPanelName(refundAttempt.provider)} iadeyi kontrol edin.
                        </p>
                    </div>

                    {canConfirmProviderRefund && (
                        <div className="flex flex-col sm:flex-row sm:justify-end">
                            <Button
                                type="button"
                                variant="destructive"
                                className="w-full sm:w-auto"
                                disabled={disabled}
                                icon={<ShieldAlert className="w-4 h-4" />}
                                onClick={onConfirmProviderRefund}
                            >
                                İade doğrulandı, siparişi iptal et
                            </Button>
                        </div>
                    )}
                </div>
            )}

            <div className="p-4 sm:p-6 divide-y divide-zinc-100">
                {attempts.map((attempt) => {
                    const hasPaidPrice =
                        attempt.paidPrice !== null && attempt.paidPrice !== undefined;
                    const hasInstallment =
                        attempt.installment !== null &&
                        attempt.installment !== undefined &&
                        attempt.installment > 1;

                    return (
                        <div
                            key={attempt.id}
                            className="py-4 first:pt-0 last:pb-0 space-y-2.5"
                        >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                    <PaymentAttemptStatusBadge status={attempt.status} />
                                    <PaymentProviderBadge provider={attempt.provider} />
                                </div>
                                <span className="text-xs font-medium text-zinc-500 whitespace-nowrap">
                                    {formatOrderDate(attempt.createdAt)}
                                </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-sm">
                                <div className="rounded-lg bg-zinc-50/80 border border-zinc-200/60 px-3 py-2">
                                    <span className="block text-[11px] font-medium text-zinc-500">
                                        Tutar
                                    </span>
                                    <span className="font-mono font-semibold text-zinc-900 tabular-nums">
                                        {formatCurrency(Number(attempt.price))}
                                    </span>
                                </div>

                                <div className="rounded-lg bg-zinc-50/80 border border-zinc-200/60 px-3 py-2">
                                    <span className="block text-[11px] font-medium text-zinc-500">
                                        Ödenen Tutar
                                    </span>
                                    {hasPaidPrice ? (
                                        <div className="flex flex-wrap items-baseline gap-1.5">
                                            <span className="font-mono font-semibold text-zinc-900 tabular-nums">
                                                {formatCurrency(Number(attempt.paidPrice))}
                                            </span>
                                            {hasInstallment && (
                                                <span className="text-xs font-medium text-zinc-500">
                                                    ({attempt.installment} taksit)
                                                </span>
                                            )}
                                        </div>
                                    ) : (
                                        <span className="text-xs text-zinc-400">—</span>
                                    )}
                                </div>

                                <div className="rounded-lg bg-zinc-50/80 border border-zinc-200/60 px-3 py-2 sm:col-span-2 lg:col-span-1">
                                    <span className="block text-[11px] font-medium text-zinc-500">
                                        İşlem no
                                    </span>
                                    {attempt.providerPaymentId ? (
                                        <span className="font-mono text-xs font-semibold text-zinc-800 break-all">
                                            {attempt.providerPaymentId}
                                        </span>
                                    ) : (
                                        <span className="text-xs text-zinc-400">—</span>
                                    )}
                                </div>
                            </div>

                            {attempt.errorMessage && (
                                <div className="rounded-lg border border-red-200/80 bg-red-50 px-3 py-2 text-xs text-red-700 leading-relaxed break-words">
                                    <span className="font-semibold">Hata: </span>
                                    {attempt.errorMessage}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </Card>
    );
};
