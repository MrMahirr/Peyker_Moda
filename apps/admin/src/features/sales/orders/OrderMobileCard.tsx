import { Eye } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/utils/formatters';
import type { Order } from '../services/orders.service';
import { formatOrderDate, getOrderTotal } from './orderConstants';
import { OrderStatusBadge, PaymentStatusBadge } from './OrderStatusBadge';

interface OrderMobileCardProps {
    order: Order;
    onView: (orderId: string) => void;
}

export const OrderMobileCard = ({ order, onView }: OrderMobileCardProps) => {
    const customerName = order.customer
        ? `${order.customer.firstName} ${order.customer.lastName}`
        : order.source === 'POS'
          ? 'Mağaza müşterisi'
          : 'Müşteri belirtilmemiş';

    return (
        <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-zinc-900 bg-zinc-100 px-2 py-0.5 rounded-md border border-zinc-200/70">
                            {order.orderNumber}
                        </span>
                        <OrderStatusBadge status={order.status} />
                    </div>
                    <p className="text-sm font-semibold text-zinc-900 truncate">{customerName}</p>
                    {order.customer?.phone && (
                        <p className="text-xs text-zinc-500">{order.customer.phone}</p>
                    )}
                </div>

                <span className="font-mono text-base font-bold text-zinc-900 tabular-nums shrink-0">
                    {formatCurrency(getOrderTotal(order))}
                </span>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-zinc-100">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <PaymentStatusBadge paymentStatus={order.paymentStatus} source={order.source} />
                    <span className="text-xs font-medium text-zinc-500 whitespace-nowrap">
                        {formatOrderDate(order.createdAt)}
                    </span>
                </div>

                <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="min-h-11 min-w-11 shrink-0 text-zinc-500 hover:text-orange-600 hover:bg-orange-50"
                    onClick={(e) => {
                        e.stopPropagation();
                        onView(order.id);
                    }}
                    aria-label={`Sipariş ${order.orderNumber} detayını aç`}
                >
                    <Eye className="h-4 w-4" />
                </Button>
            </div>
        </div>
    );
};
