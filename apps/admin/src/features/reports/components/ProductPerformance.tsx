import { useEffect, useState } from 'react';
import { PackageSearch, TrendingUp, Loader2, AlertCircle, RefreshCw } from 'lucide-react';
import {
    reportsService,
    type ReportPeriod,
    type ProductPerformance as ProductPerformanceData,
} from '../reports.service';
import { toast } from 'sonner';
import { Select } from '@/components/ui/Select';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/utils/formatters';

interface RankedItem {
    id: string;
    name: string;
    quantity: number;
    revenue: number;
}

const PERIOD_OPTIONS: { value: ReportPeriod; label: string }[] = [
    { value: 'this_month', label: 'Bu Ay' },
    { value: 'last_month', label: 'Geçen Ay' },
    { value: 'last_3_months', label: 'Son 3 Ay' },
    { value: 'this_year', label: 'Bu Yıl' },
];

interface RankingSectionProps {
    title: string;
    subtitle: string;
    items: RankedItem[];
    loading: boolean;
    tone: 'blue' | 'emerald';
    emptyIcon: typeof PackageSearch;
}

const RankingSection = ({
    title,
    subtitle,
    items,
    loading,
    tone,
    emptyIcon: EmptyIcon,
}: RankingSectionProps) => {
    const rankBadgeClass =
        tone === 'blue' ? 'bg-blue-50 text-blue-600' : 'bg-emerald-50 text-emerald-600';

    return (
        <div className="border border-zinc-200/80 rounded-2xl overflow-hidden bg-white min-w-0 flex flex-col">
            <div className="bg-zinc-50 px-4 py-3.5 border-b border-zinc-200/80 flex items-center justify-between gap-2">
                <div className="min-w-0">
                    <h3 className="font-bold text-sm text-zinc-900 truncate">{title}</h3>
                    <p className="text-xs text-zinc-500 mt-0.5 truncate">{subtitle}</p>
                </div>
            </div>

            {loading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-zinc-500">
                    <Loader2 className="w-6 h-6 animate-spin text-zinc-400" />
                    <span className="text-xs font-medium">Yükleniyor...</span>
                </div>
            ) : items.length === 0 ? (
                <div className="py-12 px-4 text-center text-zinc-500 flex flex-col items-center gap-2">
                    <EmptyIcon className="w-8 h-8 text-zinc-300" />
                    <p className="text-sm font-medium">Bu dönem için veri bulunamadı</p>
                </div>
            ) : (
                <>
                    {/* Mobile Card List */}
                    <div className="md:hidden divide-y divide-zinc-100">
                        {items.map((item, index) => (
                            <div key={item.id} className="p-3.5 flex items-center justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div
                                        className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${rankBadgeClass}`}
                                    >
                                        {index + 1}
                                    </div>
                                    <span className="text-sm font-medium text-zinc-800 line-clamp-2">
                                        {item.name}
                                    </span>
                                </div>
                                <div className="text-right shrink-0">
                                    <div className="text-sm font-bold text-zinc-900 tabular-nums">
                                        {item.quantity} adet
                                    </div>
                                    <div className="text-xs text-zinc-500 tabular-nums">
                                        {formatCurrency(item.revenue)}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Desktop Table */}
                    <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-left border-collapse text-sm">
                            <thead>
                                <tr className="border-b border-zinc-100 text-xs font-semibold text-zinc-500 uppercase tracking-wider">
                                    <th className="px-4 py-3 w-12">#</th>
                                    <th className="px-4 py-3">Ad</th>
                                    <th className="px-4 py-3 text-right">Satış Adedi</th>
                                    <th className="px-4 py-3 text-right">Ciro</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-100">
                                {items.map((item, index) => (
                                    <tr key={item.id} className="hover:bg-zinc-50/70 motion-safe:transition-colors">
                                        <td className="px-4 py-3">
                                            <span
                                                className={`inline-flex w-6 h-6 rounded-md items-center justify-center text-xs font-bold ${rankBadgeClass}`}
                                            >
                                                {index + 1}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 font-medium text-zinc-800">
                                            <span className="line-clamp-1">{item.name}</span>
                                        </td>
                                        <td className="px-4 py-3 text-right font-bold text-zinc-900 tabular-nums whitespace-nowrap">
                                            {item.quantity} adet
                                        </td>
                                        <td className="px-4 py-3 text-right text-zinc-600 tabular-nums whitespace-nowrap">
                                            {formatCurrency(item.revenue)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </>
            )}
        </div>
    );
};

export const ProductPerformance = () => {
    const [period, setPeriod] = useState<ReportPeriod>('this_month');
    const [retryTick, setRetryTick] = useState(0);
    const [data, setData] = useState<ProductPerformanceData | null>(null);
    const [loadedKey, setLoadedKey] = useState<string | null>(null);
    const [error, setError] = useState(false);

    const requestKey = `${period}|${retryTick}`;
    const loading = loadedKey !== requestKey;

    useEffect(() => {
        let isMounted = true;

        const fetchData = async () => {
            try {
                const result = await reportsService.getProductPerformance(period);
                if (isMounted) {
                    setData(result);
                    setError(false);
                }
            } catch (err) {
                console.error('Failed to fetch product performance', err);
                if (isMounted) {
                    setError(true);
                    toast.error('Ürün performansı yüklenemedi');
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

    return (
        <div className="p-4 sm:p-6 space-y-6 min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 className="text-base sm:text-lg font-bold text-zinc-900">
                        En Çok Satan Ürünler & Kategoriler
                    </h2>
                    <p className="text-xs text-zinc-500 mt-0.5">
                        Seçili dönemdeki satış adedi ve ciro sıralaması
                    </p>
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

            {error && !data && (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                        <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                        <div>
                            <p className="text-sm font-semibold text-red-800">Performans verileri yüklenemedi</p>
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

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <RankingSection
                    title="En Çok Satan Kategoriler"
                    subtitle="İlk 5 kategori performansı"
                    items={data?.topCategories ?? []}
                    loading={loading}
                    tone="blue"
                    emptyIcon={PackageSearch}
                />

                <RankingSection
                    title="En Çok Satan Ürünler"
                    subtitle="Adet ve ciro bazlı öne çıkanlar"
                    items={data?.topProducts ?? []}
                    loading={loading}
                    tone="emerald"
                    emptyIcon={TrendingUp}
                />
            </div>
        </div>
    );
};
