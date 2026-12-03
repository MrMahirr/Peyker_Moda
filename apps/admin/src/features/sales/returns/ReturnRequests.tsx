import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowUpRight, Loader2, RefreshCcw } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/context/AuthContext';
import { toast } from 'sonner';
import {
    type ReturnRequest,
    type ReturnSource,
    type ReturnStatus,
    returnsService,
} from '../services/returns.service';
import { ReturnFilters } from './ReturnFilters';
import { ReturnTable } from './ReturnTable';

export const ReturnRequests = () => {
    const navigate = useNavigate();
    const { user } = useAuth();
    const userRole = user?.role?.toLowerCase() || '';
    const canViewApprovals = userRole === 'admin' || userRole === 'manager';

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

    const handleGoToApprovals = useCallback(() => {
        navigate('/sales/returns/approvals');
    }, [navigate]);

    const handleShowDetail = useCallback(() => {
        toast.info('Detay ekranı sonraki fazda bağlanacak.');
    }, []);

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-64 gap-3">
                <Loader2 className="w-8 h-8 animate-spin text-zinc-900" />
                <p className="text-sm font-medium text-zinc-500">
                    İade talepleri yükleniyor...
                </p>
            </div>
        );
    }

    return (
        <div className="space-y-6 min-w-0">
            <PageHeader
                title="İade Talepleri"
                subtitle="POS ve online kanaldan gelen iade taleplerini filtreleyin ve görüntüleyin."
                actions={
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                        <span className="inline-flex items-center justify-center min-h-10 rounded-lg bg-zinc-100 px-3 py-2 text-xs font-bold text-zinc-700 border border-zinc-200/70">
                            Toplam {totalCount}
                        </span>
                        {canViewApprovals && (
                            <Button
                                type="button"
                                variant="primary"
                                onClick={handleGoToApprovals}
                                icon={<ArrowUpRight className="h-4 w-4" />}
                                className="w-full sm:w-auto"
                            >
                                İade Onayları
                            </Button>
                        )}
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
                    canViewApprovals={canViewApprovals}
                    onGoToApprovals={handleGoToApprovals}
                    onDetail={handleShowDetail}
                />
            )}
        </div>
    );
};
