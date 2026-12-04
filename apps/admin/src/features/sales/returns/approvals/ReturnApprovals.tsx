import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import {
    AlertCircle,
    CheckCircle2,
    Loader2,
    RefreshCcw,
    ShieldAlert,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/PageHeader';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/context/AuthContext';
import { usePaginatedFilters } from '@/hooks/usePaginatedFilters';
import { formatCurrency } from '@/utils/formatters';
import { swal } from '@/utils/swal';
import {
    returnsService,
    type ReturnPaymentMethod,
    type ReturnRequest,
    type ReturnStatus,
} from '../../services/returns.service';
import { ReturnApprovalsFilters } from './ReturnApprovalsFilters';
import { ReturnApprovalsTable } from './ReturnApprovalsTable';
import { ReturnRefundModal } from './ReturnRefundModal';

const PAGE_LIMIT = 20;

const extractErrorMessage = (err: unknown, fallback: string): string => {
    if (axios.isAxiosError(err)) {
        const msg = (err.response?.data as { message?: string | string[] } | undefined)
            ?.message;
        if (Array.isArray(msg) && msg[0]) return msg[0];
        if (typeof msg === 'string' && msg) return msg;
    }
    return fallback;
};

export const ReturnApprovals = () => {
    const { user } = useAuth();
    const isAdmin = user?.role?.toLowerCase() === 'admin';

    const [returns, setReturns] = useState<ReturnRequest[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [hasError, setHasError] = useState(false);
    const [searchInput, setSearchInput] = useState('');
    const [appliedSearch, setAppliedSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<ReturnStatus | ''>('');
    const [paymentMethodFilter, setPaymentMethodFilter] = useState<
        ReturnPaymentMethod | ''
    >('');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [meta, setMeta] = useState({
        total: 0,
        page: 1,
        limit: PAGE_LIMIT,
        totalPages: 1,
    });
    const [refundTarget, setRefundTarget] = useState<ReturnRequest | null>(null);

    const filterKey = useMemo(
        () =>
            JSON.stringify({
                appliedSearch,
                statusFilter,
                paymentMethodFilter,
                dateFrom,
                dateTo,
            }),
        [appliedSearch, dateFrom, dateTo, paymentMethodFilter, statusFilter],
    );

    const { page, setPage } = usePaginatedFilters(filterKey);

    const loadApprovals = useCallback(async () => {
        try {
            const response = await returnsService.getApprovals({
                page,
                limit: PAGE_LIMIT,
                search: appliedSearch || undefined,
                status: statusFilter || undefined,
                paymentMethod: paymentMethodFilter || undefined,
                dateFrom: dateFrom || undefined,
                dateTo: dateTo || undefined,
            });
            setReturns(response.data);
            setMeta(response.meta);
            setHasError(false);
        } catch (err) {
            console.error('Return approvals fetch error:', err);
            setHasError(true);
            toast.error('İade onay listesi yüklenemedi.');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [
        appliedSearch,
        dateFrom,
        dateTo,
        page,
        paymentMethodFilter,
        statusFilter,
    ]);

    const handleRefresh = useCallback(() => {
        setRefreshing(true);
        setHasError(false);
        void loadApprovals();
    }, [loadApprovals]);

    useEffect(() => {
        void loadApprovals();
    }, [loadApprovals]);

    const handleApplySearch = () => {
        setRefreshing(true);
        setAppliedSearch(searchInput.trim());
    };

    const handleResetFilters = () => {
        setRefreshing(true);
        setSearchInput('');
        setAppliedSearch('');
        setStatusFilter('');
        setPaymentMethodFilter('');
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
                toast.error(extractErrorMessage(err, 'İade onaylanamadı.'));
            }
        },
        [handleRefresh],
    );

    const handleApproveCashRefund = useCallback(
        async (ret: ReturnRequest) => {
            const result = await swal.fire({
                title: 'Kart satışına nakit iade onaylansın mı?',
                text: `${ret.orderNumber} (kartla ödenmiş) siparişi için ${formatCurrency(ret.amount)} tutarında nakit iade izni verilecek.`,
                icon: 'warning',
                showCancelButton: true,
                confirmButtonText: 'Nakit İadeyi Onayla',
                cancelButtonText: 'Vazgeç',
            });

            if (!result.isConfirmed) return;

            try {
                await returnsService.approveCashRefund(ret.id);
                toast.success('Admin nakit iade onayı kaydedildi.');
                handleRefresh();
            } catch (err) {
                console.error('Approve cash refund error:', err);
                toast.error(
                    extractErrorMessage(err, 'Nakit iade onayı verilemedi.'),
                );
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
                toast.error(extractErrorMessage(err, 'İade reddedilemedi.'));
            }
        },
        [handleRefresh],
    );

    const pendingCashApprovalsCount = useMemo(
        () => returns.filter((r) => r.needsAdminCashApproval).length,
        [returns],
    );

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-64 gap-3">
                <Loader2 className="w-8 h-8 animate-spin text-zinc-900" />
                <p className="text-sm font-medium text-zinc-500">
                    İade onayları yükleniyor...
                </p>
            </div>
        );
    }

    return (
        <div className="space-y-6 min-w-0">
            <PageHeader
                title="İade Onayları"
                subtitle="Onay ve ödeme bekleyen iade taleplerini inceleyin, onaylayın veya reddedin."
                actions={
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                        <span className="inline-flex items-center justify-center min-h-10 rounded-lg bg-zinc-100 px-3 py-2 text-xs font-bold text-zinc-700 border border-zinc-200/70">
                            Toplam {meta.total}
                        </span>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={handleRefresh}
                            loading={refreshing}
                            icon={
                                !refreshing ? (
                                    <RefreshCcw className="h-4 w-4" />
                                ) : undefined
                            }
                            className="w-full sm:w-auto"
                        >
                            Yenile
                        </Button>
                    </div>
                }
            />

            {pendingCashApprovalsCount > 0 && (
                <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-amber-900">
                    <ShieldAlert className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                        <p className="font-bold">
                            {pendingCashApprovalsCount} kart satışında nakit iade
                            için admin onayı bekleniyor
                        </p>
                        <p className="text-xs text-amber-800 mt-0.5">
                            {isAdmin
                                ? 'Admin yetkinizle "Nakit İadeyi Onayla" butonunu kullanarak izin verebilirsiniz.'
                                : 'Kartla yapılan satışa nakit iade yapılabilmesi için bir adminin onay vermesi gerekir.'}
                        </p>
                    </div>
                </div>
            )}

            <ReturnApprovalsFilters
                searchInput={searchInput}
                statusFilter={statusFilter}
                paymentMethodFilter={paymentMethodFilter}
                dateFrom={dateFrom}
                dateTo={dateTo}
                onSearchInputChange={setSearchInput}
                onApplySearch={handleApplySearch}
                onStatusChange={(val) => {
                    setRefreshing(true);
                    setStatusFilter(val);
                }}
                onPaymentMethodChange={(val) => {
                    setRefreshing(true);
                    setPaymentMethodFilter(val);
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
                        İade onay listesi yüklenemedi.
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
            ) : returns.length === 0 && !refreshing ? (
                <div className="flex flex-col items-center justify-center gap-2.5 py-14 px-4 text-center rounded-xl border border-zinc-200/80 bg-white">
                    <div className="h-12 w-12 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600">
                        <CheckCircle2 className="h-6 w-6" />
                    </div>
                    <h3 className="text-base font-bold text-zinc-900">
                        Onay bekleyen iade yok
                    </h3>
                    <p className="text-sm text-zinc-500 max-w-sm">
                        Seçili filtrelere uygun bekleyen veya iade ödemesi
                        bekleyen talep bulunmuyor.
                    </p>
                </div>
            ) : (
                <ReturnApprovalsTable
                    data={returns}
                    isAdmin={isAdmin}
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
                    onApprove={(item) => void handleApprove(item)}
                    onApproveCashRefund={(item) =>
                        void handleApproveCashRefund(item)
                    }
                    onRefund={(item) => setRefundTarget(item)}
                    onReject={(item) => void handleReject(item)}
                />
            )}

            <ReturnRefundModal
                returnRequest={refundTarget}
                isAdmin={isAdmin}
                onClose={() => setRefundTarget(null)}
                onSuccess={handleRefresh}
            />
        </div>
    );
};
