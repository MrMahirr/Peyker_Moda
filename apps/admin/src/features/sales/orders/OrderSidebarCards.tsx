import { CreditCard, Truck, User } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import type { Order, OrderShippingAddress } from '../services/orders.service';
import { getPaymentMethodLabel } from './orderConstants';
import { PaymentStatusBadge } from './OrderStatusBadge';
import { getPaymentProviderLabel } from '../payments/paymentProviders';

const formatShippingAddress = (shippingAddress: Order['shippingAddress']): string => {
    if (!shippingAddress) return 'Adres bilgisi yok';
    if (typeof shippingAddress === 'string') return shippingAddress;

    const addr: OrderShippingAddress = shippingAddress;
    const locality = [addr.district, addr.city].filter(Boolean).join('/');
    return [addr.address, locality].filter(Boolean).join(' ').trim() || 'Adres bilgisi yok';
};

interface OrderSidebarCardsProps {
    order: Order;
}

export const OrderSidebarCards = ({ order }: OrderSidebarCardsProps) => {
    const paymentAttempts = order.paymentAttempts ?? [];
    const hasRefundRequired = paymentAttempts.some(
        (attempt) => attempt.status === 'REFUND_REQUIRED',
    );
    const successfulAttempt = paymentAttempts.find((attempt) => attempt.status === 'SUCCEEDED');

    return (
        <div className="space-y-5 min-w-0">
            <Card padding={false} className="p-4 sm:p-6">
                <div className="flex items-center gap-2 mb-3.5">
                    <User className="w-5 h-5 text-zinc-600 shrink-0" />
                    <h3 className="font-semibold text-zinc-900">Müşteri</h3>
                </div>
                {order.customer ? (
                    <div className="space-y-1.5 text-sm">
                        <p className="font-semibold text-zinc-900 break-words">
                            {order.customer.firstName} {order.customer.lastName}
                        </p>
                        <p className="text-zinc-600">{order.customer.phone}</p>
                        {order.customer.email && (
                            <p className="text-zinc-600 break-all">{order.customer.email}</p>
                        )}
                    </div>
                ) : (
                    <p className="text-zinc-500 text-sm">Müşteri bilgisi yok</p>
                )}
            </Card>

            {order.source !== 'POS' && (
                <Card padding={false} className="p-4 sm:p-6">
                    <div className="flex items-center gap-2 mb-3.5">
                        <Truck className="w-5 h-5 text-zinc-600 shrink-0" />
                        <h3 className="font-semibold text-zinc-900">Teslimat Adresi</h3>
                    </div>
                    <p className="text-sm text-zinc-600 leading-relaxed break-words">
                        {formatShippingAddress(order.shippingAddress)}
                    </p>
                </Card>
            )}

            <Card padding={false} className="p-4 sm:p-6">
                <div className="flex items-center gap-2 mb-3.5">
                    <CreditCard className="w-5 h-5 text-zinc-600 shrink-0" />
                    <h3 className="font-semibold text-zinc-900">Ödeme</h3>
                </div>
                <div className="space-y-2.5 text-sm">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-zinc-500">Durum</span>
                        <PaymentStatusBadge
                            paymentStatus={order.paymentStatus}
                            source={order.source}
                        />
                    </div>
                    {order.payments && order.payments.length > 0 && (
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-zinc-500">Yöntem</span>
                            <span className="font-medium text-zinc-800">
                                {getPaymentMethodLabel(order.payments[0].method)}
                            </span>
                        </div>
                    )}
                    {successfulAttempt && (
                        <div className="space-y-2 border-t border-zinc-100 pt-2">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-zinc-500">Sağlayıcı</span>
                                <span className="font-medium text-zinc-800">
                                    {getPaymentProviderLabel(successfulAttempt.provider)}
                                </span>
                            </div>
                            {successfulAttempt.providerPaymentId && (
                                <div className="flex items-start justify-between gap-2">
                                    <span className="text-zinc-500 shrink-0">İşlem no</span>
                                    <span className="font-mono text-xs text-zinc-700 text-right break-all">
                                        {successfulAttempt.providerPaymentId}
                                    </span>
                                </div>
                            )}
                            {successfulAttempt.installment && successfulAttempt.installment > 1 && (
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-zinc-500">Taksit</span>
                                    <span className="font-medium text-zinc-800">
                                        {successfulAttempt.installment} taksit
                                    </span>
                                </div>
                            )}
                        </div>
                    )}
                    {paymentAttempts.length > 0 && (
                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-zinc-100">
                            <span className="text-zinc-500">Ödeme Denemesi</span>
                            <div className="flex items-center gap-1.5">
                                {hasRefundRequired && (
                                    <Badge variant="error" dot>
                                        İade gerekli
                                    </Badge>
                                )}
                                <span className="font-medium text-zinc-800 tabular-nums">
                                    {paymentAttempts.length}
                                </span>
                            </div>
                        </div>
                    )}
                </div>
            </Card>
        </div>
    );
};
