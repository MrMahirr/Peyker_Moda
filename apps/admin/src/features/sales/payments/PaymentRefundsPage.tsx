import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Loader2, RefreshCcw } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/PageHeader';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { usePaginatedFilters } from '@/hooks/usePaginatedFilters';
import { getApiErrorMessage } from '@/utils/apiError';
import { paymentsService } from '../services/payments.service';
import type { PaymentAttemptListItem, PaymentAttemptStatus } from '../types';
import { PAYMENT_ATTEMPT_STATUS_MAP } from '../orders/orderConstants';
import { PaymentRefundsTable } from './PaymentRefundsTable';

const PAGE_LIMIT = 20;

const FILTERABLE_STATUSES: PaymentAttemptStatus[] = [
    'REFUND_REQUIRED',
    'REFUND_IN_PROGRESS',
    'REFUNDED',
    'FAILED',
    'CANCELLED',
];

const STATUS_FILTER_OPTIONS: Array<{ value: '' | PaymentAttemptStatus; label: string }> = [
    { value: '', label: 'İade Bekleyenler (İade Gerekli ve Sürüyor)' },
    ...FILTERABLE_STATUSES.map((status) => ({
        value: status,
        label: PAYMENT_ATTEMPT_STATUS_MAP[status].label,
    })),
];

export const PaymentRefundsPage = () => {
    const navigate = useNavigate();

    const [attempts, setAttempts] = useState<PaymentAttemptListItem[]>([]);
    const [statusFilter, setStatusFilter] = useState<'' | PaymentAttemptStatus>('');
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [meta, setMeta] = useState({
        total: 0,
        page: 1,
        limit: PAGE_LIMIT,
        totalPages: 1,
    });

    const { page, setPage } = usePaginatedFilters(statusFilter);

    const loadAttempts = useCallback(async () => {
        try {
            const response = await paymentsService.getAttempts({
                page,
                limit: PAGE_LIMIT,
                status: statusFilter || undefined,
            });
            setAttempts(response.data);
            setMeta(response.meta);
            setError(null);
        } catch (err) {
            console.error('Payment attempts fetch error:', err);
            const message = getApiErrorMessage(err, 'Ödeme iadeleri yüklenemedi.');
            setError(message);
            toast.error(message);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [page, statusFilter]);

    useEffect(() => {
        void loadAttempts();
    }, [loadAttempts]);

    const handleRefresh = useCallback(() => {
        setRefreshing(true);
        setError(null);
        void loadAttempts();
    }, [loadAttempts]);

    const handleOpenOrder = useCallback(
        (orderId: string) => {
            navigate(`/sales/orders/${orderId}`);
        },
        [navigate],
    );

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-64 gap-3">
                <Loader2 className="w-8 h-8 animate-spin text-zinc-900" />
                <p className="text-sm font-medium text-zinc-500">
                    Ödeme iadeleri yükleniyor...
                </p>
            </div>
        );
    }

    return (
        <div className="space-y-6 min-w-0">
            <PageHeader
                title="Ödeme İadeleri"
                subtitle="Ödeme sağlayıcısında iade doğrulaması veya takibi bekleyen ödeme denemelerini inceleyin."
                actions={
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                        <span className="inline-flex items-center justify-center min-h-11 sm:min-h-10 rounded-lg bg-zinc-100 px-3 py-2 text-xs font-bold text-zinc-700 border border-zinc-200/70 tabular-nums">
                            Toplam {meta.total}
                        </span>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={handleRefresh}
                            loading={refreshing}
                            icon={!refreshing ? <RefreshCcw className="h-4 w-4" /> : undefined}
                            className="w-full sm:w-auto"
                        >
                            Yenile
                        </Button>
                    </div>
                }
            />

            <div className="rounded-xl border border-zinc-200/80 bg-surface p-4 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div className="w-full sm:max-w-sm">
                        <Select
                            id="payment-refunds-status-filter"
                            label="Durum Filtresi"
                            value={statusFilter}
                            onChange={(e) => {
                                setRefreshing(true);
                                setStatusFilter(e.target.value as '' | PaymentAttemptStatus);
                            }}
                            options={STATUS_FILTER_OPTIONS}
                        />
                    </div>
                    {statusFilter !== '' && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                                setRefreshing(true);
                                setStatusFilter('');
                            }}
                            className="w-full sm:w-auto"
                        >
                            Filtreyi Sıfırla
                        </Button>
                    )}
                </div>
            </div>

            {error && attempts.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 py-12 px-4 text-center rounded-xl border border-red-200 bg-red-50/50">
                    <AlertCircle className="h-6 w-6 text-red-600" />
                    <p className="text-sm font-semibold text-red-700">{error}</p>
                    <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={handleRefresh}
                        icon={<RefreshCcw className="h-4 w-4" />}
                    >
                        Tekrar Dene
                    </Button>
                </div>
            ) : attempts.length === 0 && !refreshing ? (
                <div className="flex flex-col items-center justify-center gap-2.5 py-14 px-4 text-center rounded-xl border border-zinc-200/80 bg-white">
                    <div className="h-12 w-12 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600">
                        <CheckCircle2 className="h-6 w-6" />
                    </div>
                    <h3 className="text-base font-bold text-zinc-900">
                        {statusFilter
                            ? `"${PAYMENT_ATTEMPT_STATUS_MAP[statusFilter]?.label ?? statusFilter}" durumunda ödeme denemesi yok.`
                            : 'İade bekleyen ödeme yok.'}
                    </h3>
                    <p className="text-sm text-zinc-500 max-w-sm">
                        {statusFilter
                            ? 'Seçili durum filtresine uygun ödeme denemesi bulunamadı.'
                            : 'Tüm kart ödeme iadeleri tamamlanmış görünüyor.'}
                    </p>
                </div>
            ) : (
                <PaymentRefundsTable
                    data={attempts}
                    isLoading={refreshing}
                    serverPagination={{
                        page: meta.page,
                        limit: meta.limit,
                        total: meta.total,
                        totalPages: meta.totalPages,
                        onPageChange: (nextPage) => {
                            setRefreshing(true);
                            setPage(nextPage);
                        },
                    }}
                    onOpenOrder={handleOpenOrder}
                />
            )}
        </div>
    );
};
