import type { LucideIcon } from 'lucide-react';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';

interface StatCardProps {
    title: string;
    value: string;
    change?: string;
    icon: LucideIcon;
    trend: 'up' | 'down' | 'neutral';
    color: 'green' | 'blue' | 'orange' | 'pink' | 'indigo' | 'emerald';
    description?: string;
}

const colorMap: Record<
    StatCardProps['color'],
    { text: string; trend: string; iconBg: string }
> = {
    green: { text: 'text-emerald-600', trend: 'text-emerald-600', iconBg: 'bg-emerald-50' },
    emerald: { text: 'text-emerald-600', trend: 'text-emerald-600', iconBg: 'bg-emerald-50' },
    blue: { text: 'text-blue-600', trend: 'text-blue-600', iconBg: 'bg-blue-50' },
    indigo: { text: 'text-indigo-600', trend: 'text-indigo-600', iconBg: 'bg-indigo-50' },
    orange: { text: 'text-amber-600', trend: 'text-amber-600', iconBg: 'bg-amber-50' },
    pink: { text: 'text-rose-600', trend: 'text-rose-600', iconBg: 'bg-rose-50' },
};

export const StatCard = ({ title, value, change, icon: Icon, trend, color, description }: StatCardProps) => {
    const styles = colorMap[color] || colorMap.blue;

    return (
        <div className="min-w-0 bg-white rounded-2xl border border-zinc-200/80 p-4 sm:p-5 shadow-sm hover:shadow-md motion-safe:transition-all motion-safe:duration-200 group">
            <div className="flex flex-wrap items-start justify-between gap-2 mb-3.5">
                <div className={cn('p-2.5 rounded-xl shrink-0 motion-safe:transition-colors', styles.iconBg, styles.text)}>
                    <Icon className="w-5 h-5" strokeWidth={2.25} />
                </div>
                {change && (
                    <span
                        className={cn(
                            'inline-flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-md bg-zinc-50 border border-zinc-100 max-w-full truncate',
                            styles.trend,
                        )}
                        title={change}
                    >
                        {trend === 'up' && <TrendingUp className="w-3.5 h-3.5 shrink-0" />}
                        {trend === 'down' && <TrendingDown className="w-3.5 h-3.5 shrink-0" />}
                        {trend === 'neutral' && <Minus className="w-3.5 h-3.5 shrink-0" />}
                        <span className="truncate">{change}</span>
                    </span>
                )}
            </div>
            <div className="min-w-0">
                <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-1 truncate">
                    {title}
                </h3>
                <p className="text-2xl sm:text-3xl font-black text-zinc-900 tracking-tight tabular-nums truncate" title={value}>
                    {value}
                </p>
                {description && (
                    <p className="text-xs text-zinc-500 mt-1 truncate">{description}</p>
                )}
            </div>
        </div>
    );
};
