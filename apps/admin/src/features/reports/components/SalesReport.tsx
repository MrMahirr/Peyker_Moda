import { useEffect, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { AlertCircle, RefreshCw, Calendar } from 'lucide-react';
import { reportsService, type ReportPeriod, type SalesStats } from '../reports.service';
import { toast } from 'sonner';
import { Select } from '@/components/ui/Select';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { DataGrid } from '@/components/shared/DataGrid';
import { formatCurrency } from '@/utils/formatters';
import { SalesTrendChart, type SalesChartPoint } from './SalesTrendChart';

type KpiTone = 'blue' | 'emerald' | 'amber' | 'red';

const KPI_TONE_CLASSES: Record<KpiTone, { card: string; label: string; value: string }> = {
    blue: {
        card: 'bg-blue-50 border-blue-200/70',
        label: 'text-blue-700',
        value: 'text-blue-600',
    },
    emerald: {
        card: 'bg-emerald-50 border-emerald-200/70',
        label: 'text-emerald-700',
        value: 'text-emerald-600',
    },
    amber: {
        card: 'bg-amber-50 border-amber-200/70',
        label: 'text-amber-700',
        value: 'text-amber-600',
    },
    red: {
        card: 'bg-red-50 border-red-200/70',
        label: 'text-red-700',
        value: 'text-red-600',
    },
};

const PERIOD_OPTIONS: { value: ReportPeriod; label: string }[] = [
    { value: 'this_month', label: 'Bu Ay' },
    { value: 'last_month', label: 'Geçen Ay' },
    { value: 'last_3_months', label: 'Son 3 Ay' },
    { value: 'this_year', label: 'Bu Yıl' },
];

export const SalesReport = () => {
    const [period, setPeriod] = useState<ReportPeriod>('this_month');
    const [retryTick, setRetryTick] = useState(0);
    const [stats, setStats] = useState<SalesStats | null>(null);
    const [loadedKey, setLoadedKey] = useState<string | null>(null);
    const [error, setError] = useState(false);

    const requestKey = `${period}|${retryTick}`;
    const loading = loadedKey !== requestKey;

    useEffect(() => {
        let isMounted = true;

        const fetchData = async () => {
            try {
                const data = await reportsService.getSalesStats(period);
                if (isMounted) {
                    setStats(data);
                    setError(false);
                }
            } catch (err) {
                console.error('Failed to fetch sales stats', err);
                if (isMounted) {
                    setError(true);
                    toast.error('Satış istatistikleri yüklenemedi');
                }
            } finally {
                if (isMounted) {
                    setLoadedKey(requestKey);
                }
            }
        };

        fetchData();
        return () => {
            isMounted = false;
        };
    }, [period, requestKey]);

    const kpiCards: { label: string; value: string; tone: KpiTone }[] = [
        { label: 'Toplam Ciro', value: stats ? formatCurrency(stats.totalRevenue) : '—', tone: 'blue' },
        { label: 'Net Kâr', value: stats ? formatCurrency(stats.netProfit) : '—', tone: 'emerald' },
        { label: 'Satış Adedi', value: stats ? stats.salesCount.toString() : '—', tone: 'amber' },
        { label: 'İade Oranı', value: stats ? `%${stats.returnRate.toFixed(1)}` : '—', tone: 'red' },
    ];

    const tableColumns: ColumnDef<SalesChartPoint>[] = [
        {
            accessorKey: 'date',
            header: 'Tarih',
            cell: ({ row }) => (
                <span className="font-medium text-zinc-800 whitespace-nowrap">
                    {new Date(row.original.date).toLocaleDateString('tr-TR', {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                    })}
                </span>
            ),
        },
        {
            accessorKey: 'revenue',
            header: 'Ciro',
            cell: ({ row }) => (
                <span className="font-semibold text-zinc-900 tabular-nums whitespace-nowrap">
                    {formatCurrency(row.original.revenue)}
                </span>
            ),
        },
        {
            accessorKey: 'profit',
            header: 'Net Kâr',
            meta: { hideBelow: 'sm' },
            cell: ({ row }) => (
                <span className="font-semibold text-emerald-600 tabular-nums whitespace-nowrap">
                    {formatCurrency(row.original.profit)}
                </span>
            ),
        },
        {
            id: 'margin',
            header: 'Kâr Marjı',
            meta: { hideBelow: 'md' },
            cell: ({ row }) => {
                const margin =
                    row.original.revenue > 0
                        ? (row.original.profit / row.original.revenue) * 100
                        : 0;
                return (
                    <Badge variant={margin >= 20 ? 'success' : margin > 0 ? 'info' : 'neutral'}>
                        %{margin.toFixed(1)}
                    </Badge>
                );
            },
        },
    ];

    const periodText =
        stats?.period?.startDate && stats?.period?.endDate
            ? `${new Date(stats.period.startDate).toLocaleDateString('tr-TR')} – ${new Date(
                  stats.period.endDate,
              ).toLocaleDateString('tr-TR')}`
            : null;

    return (
        <div className="p-4 sm:p-6 space-y-6 min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                    <h2 className="text-base sm:text-lg font-bold text-zinc-900">Satış & Ciro Grafikleri</h2>
                    {periodText && (
                        <p className="text-xs text-zinc-500 mt-0.5 inline-flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                            <span>{periodText}</span>
                        </p>
                    )}
                </div>
                <div className="w-full sm:w-48">
                    <Select
                        aria-label="Rapor dönemi seçin"
                        value={period}
                        onChange={(e) => setPeriod(e.target.value as ReportPeriod)}
                        options={PERIOD_OPTIONS}
                    />
                </div>
            </div>

            {error && !stats && (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                        <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                        <div>
                            <p className="text-sm font-semibold text-red-800">Satış raporu yüklenemedi</p>
                            <p className="text-xs text-red-700 mt-0.5">Bağlantınızı kontrol edip tekrar deneyin.</p>
                        </div>
                    </div>
                    <Button
                        variant="secondary"
                        size="sm"
                        icon={<RefreshCw className="w-4 h-4" />}
                        onClick={() => setRetryTick((t) => t + 1)}
                        className="w-full sm:w-auto"
                    >
                        Tekrar Dene
                    </Button>
                </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {kpiCards.map((s) => {
                    const styles = KPI_TONE_CLASSES[s.tone];
                    return (
                        <div key={s.label} className={`rounded-xl p-4 sm:p-5 border min-w-0 ${styles.card}`}>
                            <p className={`text-xs font-semibold ${styles.label}`}>{s.label}</p>
                            <p
                                className={`text-xl sm:text-2xl font-black mt-1.5 tabular-nums truncate ${styles.value}`}
                                title={loading ? 'Yükleniyor...' : s.value}
                            >
                                {loading ? '...' : s.value}
                            </p>
                        </div>
                    );
                })}
            </div>

            <SalesTrendChart data={stats?.chartData} loading={loading} />

            {stats?.chartData && stats.chartData.length > 0 && (
                <div className="space-y-3 min-w-0">
                    <div>
                        <h3 className="text-sm sm:text-[15px] font-bold text-zinc-900">Dönem Günlük Özeti</h3>
                        <p className="text-xs text-zinc-500 mt-0.5">Seçili dönemdeki ciro ve net kâr dökümü</p>
                    </div>
                    <DataGrid
                        columns={tableColumns}
                        data={stats.chartData}
                        renderMobileCard={(item) => {
                            const margin = item.revenue > 0 ? (item.profit / item.revenue) * 100 : 0;
                            return (
                                <div className="space-y-2.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-semibold text-zinc-700">
                                            {new Date(item.date).toLocaleDateString('tr-TR', {
                                                day: 'numeric',
                                                month: 'long',
                                                year: 'numeric',
                                            })}
                                        </span>
                                        <Badge variant={margin >= 20 ? 'success' : margin > 0 ? 'info' : 'neutral'}>
                                            Marj %{margin.toFixed(1)}
                                        </Badge>
                                    </div>
                                    <div className="grid grid-cols-2 gap-3 pt-2 border-t border-zinc-100">
                                        <div className="min-w-0">
                                            <p className="text-[11px] font-medium text-zinc-500">Ciro</p>
                                            <p className="text-sm font-bold text-zinc-900 tabular-nums truncate">
                                                {formatCurrency(item.revenue)}
                                            </p>
                                        </div>
                                        <div className="min-w-0 text-right">
                                            <p className="text-[11px] font-medium text-zinc-500">Net Kâr</p>
                                            <p className="text-sm font-bold text-emerald-600 tabular-nums truncate">
                                                {formatCurrency(item.profit)}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            );
                        }}
                    />
                </div>
            )}
        </div>
    );
};
