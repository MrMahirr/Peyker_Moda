import { useState, useEffect, useRef } from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { dashboardService } from '../services/dashboard.service';
import { toast } from 'sonner';
import { AlertCircle, BarChart3, Loader2 } from 'lucide-react';
import { formatCurrency } from '@/utils/formatters';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { cn } from '@/lib/utils';

interface ChartPoint {
    name: string;
    gelir: number;
    gider: number;
}

interface CustomTooltipPayloadItem {
    dataKey?: string | number;
    value?: number;
}

interface CustomTooltipProps {
    active?: boolean;
    label?: string;
    payload?: CustomTooltipPayloadItem[];
}

const SalesChartTooltip = ({ active, label, payload }: CustomTooltipProps) => {
    if (!active || !payload || payload.length === 0) return null;

    return (
        <div className="rounded-xl border border-zinc-200 bg-surface px-3.5 py-2.5 shadow-lg text-xs">
            {label && <p className="font-semibold text-zinc-500 mb-1.5">{label}</p>}
            <div className="space-y-1">
                {payload.map((entry) => {
                    const isGelir = entry.dataKey === 'gelir';
                    return (
                        <div key={String(entry.dataKey)} className="flex items-center justify-between gap-4">
                            <span className="inline-flex items-center gap-1.5 text-zinc-600">
                                <span
                                    className={cn(
                                        'h-2 w-2 rounded-full shrink-0',
                                        isGelir ? 'bg-violet-600' : 'bg-amber-500',
                                    )}
                                />
                                {isGelir ? 'Gelir' : 'Gider'}
                            </span>
                            <span className="font-bold text-zinc-900 tabular-nums">
                                {formatCurrency(Number(entry.value ?? 0))}
                            </span>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

export const SalesChart = ({ dateRange }: { dateRange?: { startDate: string; endDate: string } }) => {
    const [data, setData] = useState<ChartPoint[]>([]);
    const [loadedKey, setLoadedKey] = useState<string | null>(null);
    const [error, setError] = useState(false);
    const [showGelir, setShowGelir] = useState(true);
    const [showGider, setShowGider] = useState(true);
    const chartContainerRef = useRef<HTMLDivElement>(null);
    const [chartSize, setChartSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
    const isMobile = useMediaQuery('(max-width: 639px)');

    const rangeKey = `${dateRange?.startDate ?? ''}|${dateRange?.endDate ?? ''}`;
    const loading = loadedKey !== rangeKey;

    useEffect(() => {
        const element = chartContainerRef.current;
        if (!element) return;

        const measure = () => {
            const rect = element.getBoundingClientRect();
            const width = Math.floor(rect.width);
            const height = Math.floor(rect.height);
            setChartSize((prev) =>
                prev.width === width && prev.height === height ? prev : { width, height },
            );
        };

        measure();

        if (typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        let isMounted = true;

        const fetchChart = async () => {
            try {
                const res = await dashboardService.getSalesChart('day', dateRange?.startDate, dateRange?.endDate);
                if (!isMounted) return;
                const chartData = res.map((item) => {
                    const [, month, day] = item.date.split('-');
                    return {
                        name: day ? `${day}/${month}` : item.date,
                        gelir: item.amount,
                        gider: item.expense || 0,
                    };
                });
                setData(chartData);
                setError(false);
            } catch (err) {
                console.error('Failed to fetch sales chart', err);
                if (isMounted) {
                    setError(true);
                    toast.error('Satış grafiği verileri yüklenemedi');
                }
            } finally {
                if (isMounted) {
                    setLoadedKey(rangeKey);
                }
            }
        };

        fetchChart();
        return () => {
            isMounted = false;
        };
    }, [dateRange?.startDate, dateRange?.endDate, rangeKey]);

    const chartHeight = isMobile ? 236 : 276;

    return (
        <div className="lg:col-span-2 min-w-0 bg-surface rounded-2xl border border-zinc-200/80 shadow-sm flex flex-col">
            <div className="p-4 sm:p-5 pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-zinc-900">Satış Analizi</h3>
                    <p className="text-xs text-zinc-500 mt-0.5">Seçili dönem gelir ve gider</p>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        aria-pressed={showGelir}
                        onClick={() => setShowGelir(!showGelir)}
                        className={cn(
                            'min-h-11 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-2 motion-safe:transition-all motion-safe:duration-150 focus-visible:outline-2 focus-visible:outline-zinc-900/40',
                            showGelir
                                ? 'bg-zinc-50 border-zinc-200 text-zinc-800 hover:bg-zinc-100'
                                : 'bg-transparent border-zinc-200/60 text-zinc-400 opacity-60',
                        )}
                    >
                        <span className="w-2.5 h-2.5 rounded-full bg-violet-600 shrink-0" />
                        Gelir
                    </button>
                    <button
                        type="button"
                        aria-pressed={showGider}
                        onClick={() => setShowGider(!showGider)}
                        className={cn(
                            'min-h-11 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-2 motion-safe:transition-all motion-safe:duration-150 focus-visible:outline-2 focus-visible:outline-zinc-900/40',
                            showGider
                                ? 'bg-zinc-50 border-zinc-200 text-zinc-800 hover:bg-zinc-100'
                                : 'bg-transparent border-zinc-200/60 text-zinc-400 opacity-60',
                        )}
                    >
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" />
                        Gider
                    </button>
                </div>
            </div>

            <div className="p-4 sm:p-5 pt-3 w-full min-w-0">
                <div
                    ref={chartContainerRef}
                    style={{ height: chartHeight }}
                    className="w-full min-w-0 relative"
                >
                    {loading ? (
                        <div className="h-full flex flex-col items-center justify-center gap-2 text-zinc-500">
                            <Loader2 className="w-6 h-6 animate-spin text-zinc-400" />
                            <span className="text-xs font-medium">Grafik yükleniyor...</span>
                        </div>
                    ) : error ? (
                        <div className="h-full flex flex-col items-center justify-center gap-2 text-center px-4">
                            <AlertCircle className="w-7 h-7 text-red-500" />
                            <p className="text-sm font-medium text-zinc-700">Grafik verileri alınamadı</p>
                            <p className="text-xs text-zinc-500">Lütfen tarih aralığını kontrol edip tekrar deneyin.</p>
                        </div>
                    ) : data.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center gap-2 text-center px-4">
                            <BarChart3 className="w-8 h-8 text-zinc-300" />
                            <p className="text-sm font-medium text-zinc-600">Seçili dönem için satış verisi yok</p>
                        </div>
                    ) : chartSize.width > 0 && chartSize.height > 0 ? (
                        <ResponsiveContainer
                            width="100%"
                            height="100%"
                            minWidth={0}
                            minHeight={0}
                            initialDimension={chartSize}
                        >
                            <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                            <defs>
                                <linearGradient id="colorGelir" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="var(--color-violet-600)" stopOpacity={0.2} />
                                    <stop offset="95%" stopColor="var(--color-violet-600)" stopOpacity={0} />
                                </linearGradient>
                                <linearGradient id="colorGider" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="var(--color-amber-500)" stopOpacity={0.18} />
                                    <stop offset="95%" stopColor="var(--color-amber-500)" stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-zinc-200)" vertical={false} />
                            <XAxis
                                dataKey="name"
                                stroke="var(--color-zinc-400)"
                                tick={{ fill: 'var(--color-zinc-500)', fontSize: isMobile ? 10 : 11 }}
                                tickLine={false}
                                axisLine={false}
                                interval="preserveStartEnd"
                                minTickGap={isMobile ? 28 : 16}
                            />
                            <YAxis
                                stroke="var(--color-zinc-400)"
                                tick={{ fill: 'var(--color-zinc-500)', fontSize: isMobile ? 10 : 11 }}
                                tickLine={false}
                                axisLine={false}
                                width={isMobile ? 46 : 56}
                                tickCount={5}
                                tickFormatter={(v: number) =>
                                    v >= 1000 ? `₺${(v / 1000).toFixed(0)}k` : `₺${v}`
                                }
                            />
                            <Tooltip content={<SalesChartTooltip />} />
                            {showGelir && (
                                <Area
                                    type="monotone"
                                    dataKey="gelir"
                                    stroke="var(--color-violet-600)"
                                    fillOpacity={1}
                                    fill="url(#colorGelir)"
                                    strokeWidth={2}
                                    dot={false}
                                    activeDot={{
                                        r: 5,
                                        fill: 'var(--color-violet-600)',
                                        stroke: 'var(--color-surface)',
                                        strokeWidth: 2,
                                    }}
                                />
                            )}
                            {showGider && (
                                <Area
                                    type="monotone"
                                    dataKey="gider"
                                    stroke="var(--color-amber-500)"
                                    fillOpacity={1}
                                    fill="url(#colorGider)"
                                    strokeWidth={2}
                                    dot={false}
                                    activeDot={{
                                        r: 5,
                                        fill: 'var(--color-amber-500)',
                                        stroke: 'var(--color-surface)',
                                        strokeWidth: 2,
                                    }}
                                />
                            )}
                            </AreaChart>
                        </ResponsiveContainer>
                    ) : null}
                </div>
            </div>
        </div>
    );
};
