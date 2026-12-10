import { formatDateTime } from '@/utils/date';
import { useEffect, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { useNavigate } from 'react-router-dom';
import { DataGrid } from '@/components/shared/DataGrid';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/utils/formatters';
import { AlertCircle, Eye, FileText, Loader2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import api from '../../../lib/axios';
import { SaleHistoryMobileCard, type SaleRecord } from './SaleHistoryMobileCard';

interface RawCustomerOrder {
    id: string;
    orderNumber?: string;
    createdAt: string;
    totalAmount?: number;
    total?: number;
    _count?: { items?: number };
    items?: unknown[];
    status?: string;
}

const STATUS_MAP: Record<string, { label: string; variant: 'success' | 'error' | 'neutral' }> = {
    DELIVERED: { label: 'Tamamlandı', variant: 'success' },
    CANCELLED: { label: 'İptal', variant: 'error' },
    RETURNED: { label: 'İade Edildi', variant: 'error' },
    PENDING: { label: 'Bekliyor', variant: 'neutral' },
    PROCESSING: { label: 'İşleniyor', variant: 'neutral' },
    SHIPPED: { label: 'Kargoda', variant: 'neutral' },
};

const getStatusInfo = (status: string) =>
    STATUS_MAP[status] || { label: status, variant: 'neutral' as const };

const mapOrders = (orders: RawCustomerOrder[]): SaleRecord[] =>
    orders.map((order) => ({
        id: order.orderNumber || order.id,
        orderId: order.id,
        date: formatDateTime(order.createdAt),
        total: order.totalAmount || order.total || 0,
        items: order._count?.items || order.items?.length || 0,
        status: order.status || 'PENDING',
    }));

interface SalesHistoryProps {
    customerId: string;
}

export const SalesHistory = ({ customerId }: SalesHistoryProps) => {
    const [sales, setSales] = useState<SaleRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const navigate = useNavigate();

    useEffect(() => {
        if (!customerId) return;
        let cancelled = false;

        const fetchSales = async () => {
            try {
                const response = await api.get(`/customers/${customerId}/orders?limit=20`);
                const result = response.data?.data || response.data;
                const orders: RawCustomerOrder[] = result.data || result || [];
                if (!cancelled) {
                    setSales(mapOrders(orders));
                    setError(null);
                }
            } catch (err) {
                console.error('Sales history fetch error:', err);
                if (!cancelled) {
                    setError('Satış geçmişi yüklenemedi.');
                    toast.error('Satış geçmişi yüklenemedi');
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        void fetchSales();
        return () => {
            cancelled = true;
        };
    }, [customerId]);

    const handleRetry = async () => {
        if (!customerId) return;
        setLoading(true);
        setError(null);
        try {
            const response = await api.get(`/customers/${customerId}/orders?limit=20`);
            const result = response.data?.data || response.data;
            const orders: RawCustomerOrder[] = result.data || result || [];
            setSales(mapOrders(orders));
        } catch (err) {
            console.error('Sales history fetch error:', err);
            setError('Satış geçmişi yüklenemedi.');
            toast.error('Satış geçmişi yüklenemedi');
        } finally {
            setLoading(false);
        }
    };

    const handlePrintReceipt = async (orderId: string) => {
        try {
            const response = await api.get(`/customers/${customerId}/orders/${orderId}/receipt`, {
                responseType: 'blob',
            });
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `receipt-${orderId}.pdf`);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            window.URL.revokeObjectURL(url);
        } catch (err) {
            console.error('Receipt download error:', err);
            toast.error('Fiş indirilemedi');
        }
    };

    const columns: ColumnDef<SaleRecord>[] = [
        {
            header: 'Sipariş No',
            accessorKey: 'id',
            cell: ({ row }) => (
                <span className="font-mono font-semibold text-zinc-900">#{row.original.id}</span>
            ),
        },
        {
            header: 'Tarih',
            accessorKey: 'date',
            meta: { hideBelow: 'md' },
        },
        {
            header: 'Adet',
            accessorKey: 'items',
            meta: { hideBelow: 'lg' },
            cell: ({ row }) => <span>{row.original.items} ürün</span>,
        },
        {
            header: 'Durum',
            accessorKey: 'status',
            cell: ({ row }) => {
                const info = getStatusInfo(row.original.status);
                return (
                    <Badge variant={info.variant} dot>
                        {info.label}
                    </Badge>
                );
            },
        },
        {
            header: 'Toplam',
            accessorKey: 'total',
            cell: ({ row }) => (
                <span className="font-bold font-mono text-zinc-900">
                    {formatCurrency(row.original.total)}
                </span>
            ),
        },
        {
            header: 'İşlemler',
            id: 'actions',
            cell: ({ row }) => (
                <div
                    className="flex items-center justify-end gap-1"
                    onClick={(e) => e.stopPropagation()}
                >
                    <Button
                        variant="ghost"
                        size="icon"
                        className="h-11 w-11 text-zinc-500 hover:text-indigo-600 hover:bg-indigo-50"
                        onClick={() => navigate(`/sales/orders/${row.original.orderId}`)}
                        aria-label={`#${row.original.id} siparişini görüntüle`}
                        title="Siparişi Görüntüle"
                    >
                        <Eye className="h-4 w-4" />
                    </Button>
                    <Button
                        variant="ghost"
                        size="icon"
                        className="h-11 w-11 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100"
                        onClick={() => void handlePrintReceipt(row.original.orderId)}
                        aria-label={`#${row.original.id} fişini indir`}
                        title="Fiş İndir"
                    >
                        <FileText className="h-4 w-4" />
                    </Button>
                </div>
            ),
        },
    ];

    if (loading) {
        return (
            <div className="flex items-center justify-center h-32 gap-3">
                <Loader2 className="w-5 h-5 animate-spin text-zinc-500" />
                <span className="text-sm text-zinc-500">Satış geçmişi yükleniyor...</span>
            </div>
        );
    }

    if (error) {
        return (
            <div className="rounded-xl border border-red-200 bg-red-50/60 p-6 text-center">
                <AlertCircle className="mx-auto h-6 w-6 text-red-500 mb-2" />
                <p className="text-sm font-semibold text-red-700">{error}</p>
                <Button
                    variant="secondary"
                    size="sm"
                    className="mt-3"
                    icon={<RefreshCw className="h-4 w-4" />}
                    onClick={() => void handleRetry()}
                >
                    Tekrar Dene
                </Button>
            </div>
        );
    }

    return (
        <div className="space-y-4">
            <h3 className="text-base sm:text-lg font-semibold text-zinc-900">Satış Geçmişi</h3>
            {sales.length === 0 ? (
                <div className="rounded-xl border border-zinc-200/80 bg-zinc-50 py-10 px-4 text-center text-sm text-zinc-500">
                    Bu müşteriye ait sipariş bulunamadı.
                </div>
            ) : (
                <DataGrid
                    data={sales}
                    columns={columns}
                    onRowClick={(sale) => navigate(`/sales/orders/${sale.orderId}`)}
                    renderMobileCard={(sale) => (
                        <SaleHistoryMobileCard
                            sale={sale}
                            statusInfo={getStatusInfo(sale.status)}
                            onViewOrder={(orderId) => navigate(`/sales/orders/${orderId}`)}
                            onPrintReceipt={(orderId) => void handlePrintReceipt(orderId)}
                        />
                    )}
                />
            )}
        </div>
    );
};
