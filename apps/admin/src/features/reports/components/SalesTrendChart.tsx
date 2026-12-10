import { TrendingUp, Loader2, BarChart3 } from 'lucide-react';
import {
    AreaChart,
    Area,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
} from 'recharts';
import { formatCurrency } from '@/utils/formatters';
import { formatDate } from '@/utils/date';
import { useMediaQuery } from '@/hooks/useMediaQuery';

export interface SalesChartPoint {
    date: string;
    revenue: number;
    profit: number;
}

interface SalesTrendChartProps {
    data?: SalesChartPoint[];
    loading: boolean;
}

interface TooltipPayloadItem {
    dataKey?: string | number;
    value?: number;
}

interface CustomTooltipProps {
    active?: boolean;
    label?: string;
    payload?: TooltipPayloadItem[];
}

const SalesReportTooltip = ({ active, label, payload }: CustomTooltipProps) => {
    if (!active || !payload || payload.length === 0) return null;

    const formattedLabel = label
        ? formatDate(label, {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
          })
        : '';

    return (
        <div className="rounded-xl border border-zinc-200 bg-surface px-3.5 py-2.5 shadow-lg text-xs">
            {formattedLabel && <p className="font-semibold text-zinc-700 mb-1.5">{formattedLabel}</p>}
            <div className="space-y-1">
                {payload.map((entry) => {
                    const isRevenue = entry.dataKey === 'revenue';
                    return (
                        <div key={String(entry.dataKey)} className="flex items-center justify-between gap-4">
                            <span className="inline-flex items-center gap-1.5 text-zinc-600">
                                <span
                                    className={`h-2 w-2 rounded-full shrink-0 ${
                                        isRevenue ? 'bg-indigo-600' : 'bg-emerald-500'
                                    }`}
                                />
                                {isRevenue ? 'Ciro' : 'Net Kâr'}
                            </span>
                            <span className="font-bold text-zinc-900 tabular-nums">
                                {formatCurrency(Number(entry.value ?? 0) || 0)}
                            </span>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

export const SalesTrendChart = ({ data, loading }: SalesTrendChartProps) => {
    const isMobile = useMediaQuery('(max-width: 639px)');
    const chartHeight = isMobile ? 236 : 292;
    const hasData = Boolean(data && data.length > 0);

    return (
        <div className="bg-white border border-zinc-200/80 rounded-2xl p-4 sm:p-5 shadow-xs min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                <h3 className="text-sm sm:text-[15px] font-bold text-zinc-900 flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-indigo-600 shrink-0" />
                    Ciro & Net Kâr Grafiği
                </h3>
                <div className="flex items-center gap-4 text-xs font-semibold text-zinc-600">
                    <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-indigo-600" />
                        Ciro
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                        Net Kâr
                    </span>
                </div>
            </div>

            <div className="h-64 sm:h-80 min-h-[256px] w-full min-w-0 relative">
                {loading && (
                    <div className="absolute inset-0 flex items-center justify-center bg-white/70 z-10 rounded-xl">
                        <Loader2 className="w-7 h-7 animate-spin text-indigo-600" />
                    </div>
                )}

                {hasData ? (
                    <ResponsiveContainer width="100%" height={chartHeight} minWidth={0}>
                        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                            <defs>
                                <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="var(--color-indigo-600)" stopOpacity={0.25} />
                                    <stop offset="95%" stopColor="var(--color-indigo-600)" stopOpacity={0} />
                                </linearGradient>
                                <linearGradient id="colorProfit" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="var(--color-emerald-500)" stopOpacity={0.25} />
                                    <stop offset="95%" stopColor="var(--color-emerald-500)" stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-zinc-200)" />
                            <XAxis
                                dataKey="date"
                                axisLine={false}
                                tickLine={false}
                                interval="preserveStartEnd"
                                minTickGap={isMobile ? 28 : 16}
                                tick={{ fill: 'var(--color-zinc-500)', fontSize: isMobile ? 10 : 12 }}
                                dy={8}
                                tickFormatter={(val: string) => {
                                    const d = new Date(val);
                                    return formatDate(d, { day: 'numeric', month: 'short' });
                                }}
                            />
                            <YAxis
                                axisLine={false}
                                tickLine={false}
                                width={isMobile ? 46 : 56}
                                tickCount={5}
                                tick={{ fill: 'var(--color-zinc-500)', fontSize: isMobile ? 10 : 12 }}
                                tickFormatter={(val: number) =>
                                    `₺${val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val}`
                                }
                            />
                            <Tooltip content={<SalesReportTooltip />} />
                            <Area
                                type="monotone"
                                dataKey="revenue"
                                name="revenue"
                                stroke="var(--color-indigo-600)"
                                strokeWidth={2.5}
                                fillOpacity={1}
                                fill="url(#colorRevenue)"
                                dot={false}
                                activeDot={{
                                    r: 5,
                                    fill: 'var(--color-indigo-600)',
                                    stroke: 'var(--color-surface)',
                                    strokeWidth: 2,
                                }}
                            />
                            <Area
                                type="monotone"
                                dataKey="profit"
                                name="profit"
                                stroke="var(--color-emerald-500)"
                                strokeWidth={2.5}
                                fillOpacity={1}
                                fill="url(#colorProfit)"
                                dot={false}
                                activeDot={{
                                    r: 5,
                                    fill: 'var(--color-emerald-500)',
                                    stroke: 'var(--color-surface)',
                                    strokeWidth: 2,
                                }}
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                ) : (
                    <div className="h-full flex flex-col items-center justify-center gap-2 text-center px-4 text-zinc-500">
                        <BarChart3 className="w-8 h-8 text-zinc-300" />
                        <p className="text-sm font-medium">Bu dönem için gösterilecek grafik verisi bulunamadı.</p>
                    </div>
                )}
            </div>
        </div>
    );
};
