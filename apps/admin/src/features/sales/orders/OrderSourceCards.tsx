import { MonitorSmartphone, Store, Wallet } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/utils';
import { formatCurrency } from '@/utils/formatters';
import { ORDER_SOURCE_META, type OrderSourceStat, type OrderSourceView } from './orderConstants';

interface OrderSourceCardsProps {
    activeSource: OrderSourceView;
    sourceStats: Record<OrderSourceView, OrderSourceStat>;
    onSelectSource: (source: OrderSourceView) => void;
}

const SOURCE_ICONS: Record<OrderSourceView, typeof MonitorSmartphone> = {
    ONLINE: MonitorSmartphone,
    POS: Store,
};

const SOURCE_KEYS: OrderSourceView[] = ['ONLINE', 'POS'];

export const OrderSourceCards = ({
    activeSource,
    sourceStats,
    onSelectSource,
}: OrderSourceCardsProps) => {
    return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {SOURCE_KEYS.map((source) => {
                const config = ORDER_SOURCE_META[source];
                const Icon = SOURCE_ICONS[source];
                const stats = sourceStats[source];
                const isActive = activeSource === source;

                return (
                    <button
                        key={source}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => onSelectSource(source)}
                        className={cn(
                            'rounded-xl border bg-surface p-4 sm:p-5 text-left shadow-sm',
                            'motion-safe:transition-all motion-safe:duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                            isActive
                                ? 'border-zinc-900 ring-2 ring-zinc-900/10'
                                : 'border-zinc-200/80 hover:border-zinc-300 hover:shadow-md',
                        )}
                    >
                        <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                                <div
                                    className={cn(
                                        'flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border motion-safe:transition-colors',
                                        isActive
                                            ? 'border-zinc-900 bg-zinc-900 text-white'
                                            : 'border-zinc-200 bg-zinc-50 text-zinc-600',
                                    )}
                                >
                                    <Icon className="h-5 w-5" />
                                </div>
                                <div className="min-w-0">
                                    <div className="font-bold text-zinc-900 truncate">
                                        {config.title}
                                    </div>
                                    <div className="text-xs font-medium text-zinc-500">
                                        {config.description}
                                    </div>
                                </div>
                            </div>
                            <Badge variant={isActive ? 'neutral' : 'info'} className="shrink-0">
                                {stats.count} kayıt
                            </Badge>
                        </div>

                        <div className="mt-4 sm:mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="rounded-lg border border-zinc-100 bg-zinc-50 p-3">
                                <div className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                                    Satış Tutarı
                                </div>
                                <div className="mt-1 font-mono text-base sm:text-lg font-black text-zinc-900 tabular-nums break-words">
                                    {formatCurrency(stats.total)}
                                </div>
                            </div>
                            <div className="rounded-lg border border-zinc-100 bg-zinc-50 p-3">
                                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                                    <Wallet className="h-3.5 w-3.5 shrink-0" />
                                    Tahsilat
                                </div>
                                <div className="mt-1 font-mono text-base sm:text-lg font-black text-zinc-900 tabular-nums break-words">
                                    {formatCurrency(stats.paid)}
                                </div>
                            </div>
                        </div>
                    </button>
                );
            })}
        </div>
    );
};
