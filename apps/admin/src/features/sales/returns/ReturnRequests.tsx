import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Loader2, RefreshCcw } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { Button } from '@/components/ui/Button';
import { toast } from 'sonner';
import { swal } from '@/utils/swal';
import { formatCurrency } from '@/utils/formatters';
import {
    type ReturnRequest,
    type ReturnSource,
    type ReturnStatus,
    returnsService,
} from '../services/returns.service';
import { ReturnFilters } from './ReturnFilters';
import { ReturnTable } from './ReturnTable';

export const ReturnRequests = () => {
    const [returns, setReturns] = useState<ReturnRequest[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [hasError, setHasError] = useState(false);
    const [searchInput, setSearchInput] = useState('');
    const [appliedSearch, setAppliedSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<ReturnStatus | ''>('');
    const [sourceFilter, setSourceFilter] = useState<ReturnSource | ''>('');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [totalCount, setTotalCount] = useState(0);

    const loadReturns = useCallback(async () => {
        try {
            const response = await returnsService.getAll({
                limit: 100,
                search: appliedSearch || undefined,
                status: statusFilter || undefined,
                source: sourceFilter || undefined,
                dateFrom: dateFrom || undefined,
                dateTo: dateTo || undefined,
            });
            setReturns(response.data);
            setTotalCount(response.meta.total);
            setHasError(false);
        } catch (err) {
            console.error('Returns fetch error:', err);
            setHasError(true);
            toast.error('İade talepleri yüklenemedi.');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [appliedSearch, dateFrom, dateTo, sourceFilter, statusFilter]);

    const handleRefresh = useCallback(() => {
        setRefreshing(true);
        setHasError(false);
        void loadReturns();
    }, [loadReturns]);

    useEffect(() => {
        void loadReturns();
    }, [loadReturns]);

    const handleApplySearch = () => {
        setRefreshing(true);
        setAppliedSearch(searchInput.trim());
    };

    const handleResetFilters = () => {
        setRefreshing(true);
        setSearchInput('');
        setAppliedSearch('');
        setStatusFilter('');
        setSourceFilter('');
        setDateFrom('');
        setDateTo('');
    };

    const handleApprove = useCallback(
        async (ret: ReturnRequest) => {
            const result = await swal.fire({
                title: 'İade onaylansın mı?',
                text: `${ret.orderNumber} siparişi için ${formatCurrency(ret.amount)} iade talebi onaylanacak.`,
                icon: 'question',
                showCancelButton: true,
                confirmButtonText: 'Onayla',
                cancelButtonText: 'Vazgeç',
            });

            if (!result.isConfirmed) return;

            try {
                await returnsService.approve(ret.id);
                toast.success('İade talebi onaylandı.');
                handleRefresh();
            } catch (err) {
                console.error('Return approve error:', err);
                toast.error('İade onaylanamadı.');
            }
        },
        [handleRefresh],
    );

    const handleReject = useCallback(
        async (ret: ReturnRequest) => {
            const result = await swal.fire({
                title: 'İadeyi reddet',
                input: 'textarea',
                inputLabel: 'Red sebebi',
                inputPlaceholder: 'Müşteriye ve ekibe görünecek kısa sebep...',
                inputValidator: (value) => {
                    if (!value?.trim()) return 'Red sebebi zorunludur.';
                    return null;
                },
                icon: 'warning',
                showCancelButton: true,
                confirmButtonText: 'Reddet',
                cancelButtonText: 'Vazgeç',
                customClass: {
                    popup: 'rounded-xl shadow-xl border border-zinc-200 bg-white text-zinc-900',
                    title: 'text-zinc-900 font-bold',
                    htmlContainer: 'text-zinc-500',
                    confirmButton:
                        'bg-red-600 text-white font-medium px-4 py-2 rounded-lg hover:bg-red-700 focus:ring-4 focus:ring-red-100 motion-safe:transition-all mx-2',
                    cancelButton:
                        'bg-zinc-100 text-zinc-600 font-medium px-4 py-2 rounded-lg hover:bg-zinc-200 focus:ring-4 focus:ring-zinc-100 motion-safe:transition-all mx-2',
                },
            });

            if (!result.isConfirmed || typeof result.value !== 'string') return;

            try {
                await returnsService.reject(ret.id, result.value.trim());
                toast.info('İade talebi reddedildi.');
                handleRefresh();
            } catch (err) {
                console.error('Return reject error:', err);
                toast.error('İade reddedilemedi.');
            }
        },
        [handleRefresh],
    );

    const handleShowDetail = useCallback(() => {
        toast.info('Detay ekranı sonraki fazda bağlanacak.');
    }, []);

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-64 gap-3">
                <Loader2 className="w-8 h-8 animate-spin text-zinc-900" />
                <p className="text-sm font-medium text-zinc-500">İade talepleri yükleniyor...</p>
            </div>
        );
    }

    return (
        <div className="space-y-6 min-w-0">
            <PageHeader
                title="İade Talepleri"
                subtitle="POS ve online kanaldan gelen iade taleplerini filtreleyin ve yönetin."
                actions={
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                        <span className="inline-flex items-center justify-center min-h-10 rounded-lg bg-zinc-100 px-3 py-2 text-xs font-bold text-zinc-700 border border-zinc-200/70">
                            Toplam {totalCount}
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

            <ReturnFilters
                searchInput={searchInput}
                statusFilter={statusFilter}
                sourceFilter={sourceFilter}
                dateFrom={dateFrom}
                dateTo={dateTo}
                onSearchInputChange={setSearchInput}
                onApplySearch={handleApplySearch}
                onStatusChange={(val) => {
                    setRefreshing(true);
                    setStatusFilter(val);
                }}
                onSourceChange={(val) => {
                    setRefreshing(true);
                    setSourceFilter(val);
                }}
                onDateFromChange={(val) => {
                    setRefreshing(true);
                    setDateFrom(val);
                }}
                onDateToChange={(val) => {
                    setRefreshing(true);
                    setDateTo(val);
                }}
                onReset={handleResetFilters}
            />

            {hasError && returns.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 py-12 px-4 text-center rounded-xl border border-red-200 bg-red-50/50">
                    <AlertCircle className="h-6 w-6 text-red-600" />
                    <p className="text-sm font-semibold text-red-700">
                        İade talepleri yüklenemedi.
                    </p>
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
            ) : (
                <ReturnTable
                    data={returns}
                    onApprove={(item) => void handleApprove(item)}
                    onReject={(item) => void handleReject(item)}
                    onDetail={handleShowDetail}
                />
            )}
        </div>
    );
};
