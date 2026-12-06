import { Package } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { formatCurrency } from '@/utils/formatters';
import type { Order } from '../services/orders.service';

interface OrderItemsCardProps {
    order: Order;
}

export const OrderItemsCard = ({ order }: OrderItemsCardProps) => {
    return (
        <Card padding={false} className="p-4 sm:p-6">
            <div className="flex items-center gap-2 mb-4">
                <Package className="w-5 h-5 text-zinc-600 shrink-0" />
                <h3 className="font-semibold text-zinc-900">Ürünler</h3>
            </div>

            <div className="divide-y divide-zinc-100">
                {order.items && order.items.length > 0 ? (
                    order.items.map((item, idx) => {
                        const productName = item.variant?.product?.name || 'Ürün';
                        const variantInfo =
                            [item.variant?.color, item.variant?.size]
                                .filter(Boolean)
                                .join(' - ') || 'Varyant belirtilmemiş';
                        return (
                            <div
                                key={item.id || idx}
                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3.5 first:pt-0 last:pb-0"
                            >
                                <div className="min-w-0">
                                    <div className="font-medium text-zinc-900 break-words">
                                        {productName}
                                    </div>
                                    <div className="text-xs sm:text-sm text-zinc-500">
                                        {variantInfo}
                                    </div>
                                </div>
                                <div className="flex sm:flex-col items-baseline sm:items-end justify-between gap-2 shrink-0">
                                    <div className="font-semibold font-mono text-zinc-900 tabular-nums">
                                        {formatCurrency(Number(item.total))}
                                    </div>
                                    <div className="text-xs sm:text-sm text-zinc-500 font-mono tabular-nums">
                                        {item.quantity} × {formatCurrency(Number(item.unitPrice))}
                                    </div>
                                </div>
                            </div>
                        );
                    })
                ) : (
                    <p className="text-sm text-zinc-500 py-4">Ürün bilgisi yok</p>
                )}
            </div>

            <div className="mt-5 pt-4 border-t border-zinc-100 space-y-2 text-sm">
                <div className="flex justify-between gap-3 text-zinc-600">
                    <span>Ara Toplam</span>
                    <span className="font-mono tabular-nums">
                        {formatCurrency(Number(order.subtotal))}
                    </span>
                </div>
                {Number(order.discountAmount) > 0 && (
                    <div className="flex justify-between gap-3 text-emerald-600 font-medium">
                        <span>İndirim</span>
                        <span className="font-mono tabular-nums">
                            -{formatCurrency(Number(order.discountAmount))}
                        </span>
                    </div>
                )}
                {Number(order.shippingCost) > 0 && (
                    <div className="space-y-1">
                        <div className="flex justify-between gap-3 text-zinc-600">
                            <span>Kargo</span>
                            <span className="font-mono tabular-nums">
                                {formatCurrency(Number(order.shippingCost))}
                            </span>
                        </div>
                        {Number(order.shippingTaxAmount) > 0 && (
                            <div className="flex justify-between gap-3 pl-4 text-xs text-zinc-500">
                                <span>Kargo KDV (dahil)</span>
                                <span className="font-mono tabular-nums">
                                    {formatCurrency(Number(order.shippingTaxAmount))}
                                </span>
                            </div>
                        )}
                    </div>
                )}
                <div className="flex justify-between gap-3 font-bold text-base sm:text-lg text-zinc-900 pt-1">
                    <span>Toplam</span>
                    <span className="font-mono tabular-nums">
                        {formatCurrency(Number(order.totalAmount))}
                    </span>
                </div>
            </div>
        </Card>
    );
};
