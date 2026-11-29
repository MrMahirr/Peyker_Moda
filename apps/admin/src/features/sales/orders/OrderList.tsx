import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ColumnDef } from '@tanstack/react-table';
import {
    AlertCircle,
    Eye,
    Loader2,
    MonitorSmartphone,
    RefreshCcw,
    Store,
} from 'lucide-react';
import { toast } from 'sonner';
import { DataGrid } from '@/components/shared/DataGrid';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/utils/formatters';
import { type Order, ordersService } from '../services/orders.service';
import {
    ORDER_SOURCE_META,
    type OrderSourceStat,
    type OrderSourceView,
    formatOrderDate,
    getOrderTotal,
    getPaidTotal,
} from './orderConstants';
import { OrderStatusBadge, PaymentStatusBadge } from './OrderStatusBadge';
import { OrderSourceCards } from './OrderSourceCards';
import { OrderMobileCard } from './OrderMobileCard';

export const OrderList = () => {
    const navigate = useNavigate();
    const [activeSource, setActiveSource] = useState<OrderSourceView>('ONLINE');
    const [webOrders, setWebOrders] = useState<Order[]>([]);
    const [posOrders, setPosOrders] = useState<Order[]>([]);
    const [totalCounts, setTotalCounts] = useState<Record<OrderSourceView, number>>({
        ONLINE: 0,
        POS: 0,
    });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const loadOrders = useCallback(async () => {
        try {
            const [onlineResponse, posResponse] = await Promise.all([
                ordersService.getAll({ limit: 50, source: 'ONLINE' }),
                ordersService.getAll({ limit: 50, source: 'POS' }),
            ]);

            setWebOrders(onlineResponse.data || []);
            setPosOrders(posResponse.data || []);
            setTotalCounts({
                ONLINE: onlineResponse.meta?.total ?? onlineResponse.data?.length ?? 0,
                POS: posResponse.meta?.total ?? posResponse.data?.length ?? 0,
            });
            setError(null);
        } catch (err) {
            setError('Siparişler yüklenemedi');
            console.error('Orders fetch error:', err);
            toast.error('Siparişler yüklenirken bir hata oluştu');
        } finally {
            setLoading(false);
        }
    }, []);

    const handleRetry = () => {
        setLoading(true);
        setError(null);
        void loadOrders();
    };

    useEffect(() => {
        void loadOrders();
    }, [loadOrders]);

    const columns = useMemo<ColumnDef<Order>[]>(
        () => [
            {
                accessorKey: 'orderNumber',
                header: 'Sipariş No',
                cell: ({ row }) => (
                    <span className="font-mono text-xs font-bold text-zinc-900 bg-zinc-100 px-2 py-1 rounded-md border border-zinc-200/70 whitespace-nowrap">
                        {row.original.orderNumber}
                    </span>
                ),
            },
            {
                accessorKey: 'customer',
                header: 'Müşteri',
                cell: ({ row }) => {
                    const customer = row.original.customer;
                    return customer ? (
                        <div className="flex flex-col py-0.5">
                            <div className="font-semibold text-sm text-zinc-900">
                                {customer.firstName} {customer.lastName}
                            </div>
                            <div className="text-xs font-medium text-zinc-500">
                                {customer.phone}
                            </div>
                        </div>
                    ) : (
                        <span className="text-zinc-400 font-medium">
                            {row.original.source === 'POS' ? 'Mağaza müşterisi' : '-'}
                        </span>
                    );
                },
            },
            {
                accessorKey: 'totalAmount',
                header: 'Tutar',
                cell: ({ row }) => (
                    <span className="font-bold text-sm font-mono text-zinc-900 tabular-nums whitespace-nowrap">
                        {formatCurrency(getOrderTotal(row.original))}
                    </span>
                ),
            },
            {
                accessorKey: 'status',
                header: 'Sipariş Durumu',
                cell: ({ row }) => <OrderStatusBadge status={row.original.status} />,
            },
            {
                accessorKey: 'paymentStatus',
                header: 'Ödeme',
                meta: { hideBelow: 'md' },
                cell: ({ row }) => (
                    <PaymentStatusBadge
                        paymentStatus={row.original.paymentStatus}
                        source={row.original.source}
                    />
                ),
            },
            {
                accessorKey: 'createdAt',
                header: 'Tarih',
                meta: { hideBelow: 'lg' },
                cell: ({ row }) => (
                    <span className="text-xs font-medium text-zinc-500 whitespace-nowrap">
                        {formatOrderDate(row.original.createdAt)}
                    </span>
                ),
            },
            {
                id: 'actions',
                enableSorting: false,
                cell: ({ row }) => (
                    <div className="flex justify-end">
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="text-zinc-500 hover:text-orange-600 hover:bg-orange-50"
                            onClick={(e) => {
                                e.stopPropagation();
                                navigate(`/sales/orders/${row.original.id}`);
                            }}
                            aria-label={`Sipariş ${row.original.orderNumber} detayını aç`}
                        >
                            <Eye className="h-4 w-4" />
                        </Button>
                    </div>
                ),
            },
        ],
        [navigate],
    );

    const sourceOrders = useMemo(
        () => ({
            ONLINE: webOrders,
            POS: posOrders,
        }),
        [posOrders, webOrders],
    );

    const activeOrders = sourceOrders[activeSource];
    const activeConfig = ORDER_SOURCE_META[activeSource];
    const ActiveIcon = activeSource === 'ONLINE' ? MonitorSmartphone : Store;

    const sourceStats = useMemo<Record<OrderSourceView, OrderSourceStat>>(() => {
        const compute = (source: OrderSourceView): OrderSourceStat => {
            const orders = sourceOrders[source];
            return {
                count: totalCounts[source],
                listedCount: orders.length,
                total: orders.reduce((sum, order) => sum + getOrderTotal(order), 0),
                paid: orders.reduce((sum, order) => sum + getPaidTotal(order), 0),
            };
        };

        return {
            ONLINE: compute('ONLINE'),
            POS: compute('POS'),
        };
    }, [sourceOrders, totalCounts]);

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-64 gap-3">
                <Loader2 className="w-8 h-8 animate-spin text-zinc-900" />
                <p className="text-sm font-medium text-zinc-500">Siparişler yükleniyor...</p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="flex flex-col items-center justify-center gap-3 py-12 px-4 bg-red-50 text-red-700 rounded-xl border border-red-200 text-center">
                <AlertCircle className="h-6 w-6 text-red-600" />
                <p className="font-semibold text-sm">{error}</p>
                <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleRetry}
                    icon={<RefreshCcw className="h-4 w-4" />}
                >
                    Tekrar Dene
                </Button>
            </div>
        );
    }

    return (
        <div className="space-y-6 min-w-0">
            <PageHeader
                title="Sipariş Yönetimi"
                subtitle="Web satışları ve mağaza POS işlemleri ayrı listelerde takip edilir."
            />

            <OrderSourceCards
                activeSource={activeSource}
                sourceStats={sourceStats}
                onSelectSource={setActiveSource}
            />

            <div className="rounded-xl border border-zinc-200/80 bg-surface p-4 sm:p-5 shadow-sm">
                <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <ActiveIcon className="h-5 w-5 text-zinc-700 shrink-0" />
                            <h3 className="text-base sm:text-lg font-black text-zinc-900 truncate">
                                {activeConfig.title}
                            </h3>
                        </div>
                        <p className="mt-1 text-xs sm:text-sm font-medium text-zinc-500">
                            {activeConfig.description}
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Badge variant="neutral">
                            {sourceStats[activeSource].count} toplam kayıt
                        </Badge>
                        <Badge variant="success">
                            {formatCurrency(sourceStats[activeSource].total)}
                        </Badge>
                    </div>
                </div>

                {activeOrders.length > 0 ? (
                    <DataGrid
                        columns={columns}
                        data={activeOrders}
                        searchKey="orderNumber"
                        onRowClick={(order) => navigate(`/sales/orders/${order.id}`)}
                        renderMobileCard={(order) => (
                            <OrderMobileCard
                                order={order}
                                onView={(orderId) => navigate(`/sales/orders/${orderId}`)}
                            />
                        )}
                    />
                ) : (
                    <div className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50 py-14 px-4 text-center">
                        <p className="text-sm font-semibold text-zinc-700">
                            {activeConfig.emptyMessage}
                        </p>
                    </div>
                )}
            </div>
        </div>
    );
};
