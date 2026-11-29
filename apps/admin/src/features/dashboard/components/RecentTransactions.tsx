import { useState, useEffect } from 'react';
import { AlertCircle, ArrowRight, Loader2, ReceiptText } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { dashboardService } from '../services/dashboard.service';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { tr } from 'date-fns/locale';
import { useNavigate } from 'react-router-dom';
import { formatCurrency } from '@/utils/formatters';

interface OrderData {
    id: string;
    orderNumber: string;
    customer: string;
    createdAt: string;
    totalAmount: number;
    status: string;
}

type StatusVariant = 'success' | 'warning' | 'error' | 'neutral';

const getStatusVariant = (status: string): StatusVariant => {
    switch (status) {
        case 'DELIVERED':
        case 'COMPLETED':
            return 'success';
        case 'PENDING':
        case 'PROCESSING':
            return 'warning';
        case 'CANCELLED':
        case 'RETURNED':
            return 'error';
        default:
            return 'neutral';
    }
};

const getStatusLabel = (status: string) => {
    const labels: Record<string, string> = {
        PENDING: 'Bekliyor',
        CONFIRMED: 'Onaylandı',
        PROCESSING: 'Hazırlanıyor',
        SHIPPED: 'Kargoda',
        DELIVERED: 'Teslim Edildi',
        COMPLETED: 'Tamamlandı',
        CANCELLED: 'İptal',
        RETURNED: 'İade',
    };
    return labels[status] || status;
};

export const RecentTransactions = () => {
    const [transactions, setTransactions] = useState<OrderData[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const navigate = useNavigate();

    useEffect(() => {
        let isMounted = true;

        const fetchOrders = async () => {
            try {
                const data = await dashboardService.getRecentOrders(5, undefined, undefined);
                if (isMounted) {
                    setTransactions(data || []);
                    setError(false);
                }
            } catch (err) {
                console.error('Failed to fetch recent transactions', err);
                if (isMounted) {
                    setError(true);
                    toast.error('Son işlemler yüklenemedi');
                }
            } finally {
                if (isMounted) {
                    setLoading(false);
                }
            }
        };

        fetchOrders();
        return () => {
            isMounted = false;
        };
    }, []);

    return (
        <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-sm overflow-hidden">
            <div className="px-4 py-4 sm:px-6 sm:py-5 flex items-center justify-between gap-3 border-b border-zinc-100 bg-zinc-50/50">
                <div className="min-w-0">
                    <h3 className="text-base font-bold text-zinc-900">Son İşlemler</h3>
                    <p className="text-xs sm:text-[13px] font-medium text-zinc-500 mt-0.5">
                        En son yapılan satışlar ve kargo durumları.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => navigate('/sales/orders')}
                    className="hidden sm:inline-flex min-h-11 shrink-0 items-center gap-1.5 text-[13px] font-semibold text-indigo-600 hover:text-indigo-700 bg-indigo-50 px-3.5 py-2 rounded-lg motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-zinc-900/40"
                >
                    Tümünü Gör
                    <ArrowRight className="w-4 h-4" />
                </button>
            </div>

            {loading ? (
                <div className="flex flex-col items-center justify-center py-14 gap-2 text-zinc-500">
                    <Loader2 className="w-6 h-6 animate-spin text-zinc-400" />
                    <span className="text-xs font-medium">İşlemler yükleniyor...</span>
                </div>
            ) : error ? (
                <div className="flex flex-col items-center justify-center py-12 px-4 text-center gap-2">
                    <AlertCircle className="w-7 h-7 text-red-500" />
                    <p className="text-sm font-medium text-zinc-700">Son işlemler yüklenemedi.</p>
                </div>
            ) : transactions.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 px-4 text-center gap-2">
                    <ReceiptText className="w-8 h-8 text-zinc-300" />
                    <p className="text-sm font-medium text-zinc-500">Henüz sipariş bulunmuyor.</p>
                </div>
            ) : (
                <>
                    {/* Mobile Card View */}
                    <div className="md:hidden divide-y divide-zinc-100">
                        {transactions.map((tx) => {
                            const variant = getStatusVariant(tx.status);
                            return (
                                <button
                                    key={tx.id}
                                    type="button"
                                    onClick={() => navigate(`/sales/orders/${tx.id}`)}
                                    className="w-full text-left p-4 hover:bg-zinc-50 active:bg-zinc-50 motion-safe:transition-colors space-y-2.5 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-zinc-900/40"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="font-mono text-xs font-bold text-zinc-900 bg-zinc-100 px-2 py-1 rounded truncate">
                                            {tx.orderNumber}
                                        </span>
                                        <Badge variant={variant} dot={variant !== 'neutral'}>
                                            {getStatusLabel(tx.status)}
                                        </Badge>
                                    </div>
                                    <div className="flex items-end justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="text-sm font-semibold text-zinc-800 truncate">{tx.customer}</p>
                                            <p className="text-xs text-zinc-500 mt-0.5">
                                                {format(new Date(tx.createdAt), 'dd MMM, HH:mm', { locale: tr })}
                                            </p>
                                        </div>
                                        <p className="text-sm font-black font-mono text-zinc-900 shrink-0 tabular-nums">
                                            {formatCurrency(Number(tx.totalAmount))}
                                        </p>
                                    </div>
                                </button>
                            );
                        })}
                    </div>

                    {/* Desktop Table View */}
                    <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-zinc-200/70 bg-white">
                                    <th className="px-6 py-3.5 text-xs font-bold text-zinc-500 uppercase tracking-wider">Sipariş No</th>
                                    <th className="px-6 py-3.5 text-xs font-bold text-zinc-500 uppercase tracking-wider">Müşteri</th>
                                    <th className="px-6 py-3.5 text-xs font-bold text-zinc-500 uppercase tracking-wider">Tarih</th>
                                    <th className="px-6 py-3.5 text-xs font-bold text-zinc-500 uppercase tracking-wider">Tutar</th>
                                    <th className="px-6 py-3.5 text-xs font-bold text-zinc-500 uppercase tracking-wider">Durum</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-100 bg-white">
                                {transactions.map((tx) => {
                                    const variant = getStatusVariant(tx.status);
                                    return (
                                        <tr
                                            key={tx.id}
                                            onClick={() => navigate(`/sales/orders/${tx.id}`)}
                                            className="hover:bg-zinc-50/80 motion-safe:transition-colors group cursor-pointer"
                                        >
                                            <td className="px-6 py-4">
                                                <span className="font-mono text-[13px] font-bold text-zinc-900 bg-zinc-100 px-2 py-1 rounded">
                                                    {tx.orderNumber}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 text-sm font-semibold text-zinc-700 group-hover:text-zinc-900 motion-safe:transition-colors">
                                                {tx.customer}
                                            </td>
                                            <td className="px-6 py-4 text-[13px] font-medium text-zinc-500 whitespace-nowrap">
                                                {format(new Date(tx.createdAt), 'dd MMM, HH:mm', { locale: tr })}
                                            </td>
                                            <td className="px-6 py-4 text-sm font-black font-mono text-zinc-900 tabular-nums whitespace-nowrap">
                                                {formatCurrency(Number(tx.totalAmount))}
                                            </td>
                                            <td className="px-6 py-4">
                                                <Badge variant={variant} dot={variant !== 'neutral'}>
                                                    {getStatusLabel(tx.status)}
                                                </Badge>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </>
            )}

            <div className="p-4 bg-zinc-50 border-t border-zinc-100 sm:hidden">
                <button
                    type="button"
                    onClick={() => navigate('/sales/orders')}
                    className="w-full min-h-11 inline-flex justify-center items-center gap-1.5 text-[13px] font-semibold text-indigo-600 bg-indigo-50 px-3 py-2.5 rounded-lg motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-zinc-900/40"
                >
                    Tümünü Gör
                    <ArrowRight className="w-4 h-4" />
                </button>
            </div>
        </div>
    );
};
