import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Loader2, AlertCircle, RefreshCw } from 'lucide-react';
import { shippingService } from '../services/shipping.service';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { toast } from 'sonner';

const formatDateInput = (date: Date): string => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

const getDefaultDateRange = () => {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - 30);
    return {
        startDate: formatDateInput(start),
        endDate: formatDateInput(end),
    };
};

type StatTone = 'emerald' | 'red' | 'blue' | 'amber';

const TONE_CLASSES: Record<StatTone, { card: string; label: string; value: string }> = {
    emerald: {
        card: 'bg-emerald-50 border-emerald-200/70',
        label: 'text-emerald-700',
        value: 'text-emerald-600',
    },
    red: {
        card: 'bg-red-50 border-red-200/70',
        label: 'text-red-700',
        value: 'text-red-600',
    },
    blue: {
        card: 'bg-blue-50 border-blue-200/70',
        label: 'text-blue-700',
        value: 'text-blue-600',
    },
    amber: {
        card: 'bg-amber-50 border-amber-200/70',
        label: 'text-amber-700',
        value: 'text-amber-600',
    },
};

export const DeliveryReport = () => {
    const [dateRange, setDateRange] = useState(getDefaultDateRange);
    const [stats, setStats] = useState({ delivered: 0, returned: 0, inTransit: 0, avgDeliveryDays: 0 });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);

    const fetchStats = useCallback(async () => {
        if (!dateRange.startDate || !dateRange.endDate) return;
        setLoading(true);
        try {
            const report = await shippingService.getDeliveryReport(
                dateRange.startDate,
                dateRange.endDate,
            );
            setStats({
                delivered: report?.delivered ?? 0,
                returned: report?.returned ?? 0,
                inTransit: report?.inTransit ?? 0,
                avgDeliveryDays: report?.avgDeliveryDays ?? 0,
            });
            setError(false);
        } catch {
            setError(true);
            toast.error('Rapor yüklenemedi');
        } finally {
            setLoading(false);
        }
    }, [dateRange.startDate, dateRange.endDate]);

    useEffect(() => {
        fetchStats();
    }, [fetchStats]);

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-64 gap-3 text-zinc-500">
                <Loader2 className="w-7 h-7 animate-spin text-zinc-900" />
                <span className="text-sm font-medium">Teslimat raporu hazırlanıyor...</span>
            </div>
        );
    }

    if (error) {
        return (
            <div className="p-6 flex flex-col items-center justify-center py-14 text-center gap-3">
                <AlertCircle className="w-8 h-8 text-red-500" />
                <p className="text-sm font-semibold text-zinc-800">Teslimat raporu yüklenemedi</p>
                <Button variant="secondary" size="sm" icon={<RefreshCw className="w-4 h-4" />} onClick={fetchStats}>
                    Tekrar Dene
                </Button>
            </div>
        );
    }

    const cards: { label: string; value: string | number; tone: StatTone }[] = [
        { label: 'Teslim Edilen', value: stats.delivered, tone: 'emerald' },
        { label: 'İade / İptal', value: stats.returned, tone: 'red' },
        { label: 'Yolda', value: stats.inTransit, tone: 'blue' },
        {
            label: 'Ort. Teslimat',
            value: stats.avgDeliveryDays > 0 ? `${stats.avgDeliveryDays} Gün` : '—',
            tone: 'amber',
        },
    ];

    return (
        <div className="p-4 sm:p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-emerald-50 rounded-xl shrink-0">
                        <BarChart3 className="h-5 w-5 text-emerald-600" />
                    </div>
                    <div className="min-w-0">
                        <h2 className="text-base sm:text-lg font-bold text-zinc-900">Teslimat Raporu</h2>
                        <p className="text-xs sm:text-[13px] text-zinc-500">
                            Teslim edilen ve iade edilen kargo istatistikleri.
                        </p>
                    </div>
                </div>
                <div className="grid grid-cols-2 gap-2 w-full sm:w-auto">
                    <Input
                        type="date"
                        aria-label="Başlangıç tarihi"
                        value={dateRange.startDate}
                        onChange={(e) =>
                            setDateRange((prev) => ({ ...prev, startDate: e.target.value }))
                        }
                    />
                    <Input
                        type="date"
                        aria-label="Bitiş tarihi"
                        value={dateRange.endDate}
                        onChange={(e) =>
                            setDateRange((prev) => ({ ...prev, endDate: e.target.value }))
                        }
                    />
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {cards.map((s) => {
                    const styles = TONE_CLASSES[s.tone];
                    return (
                        <div key={s.label} className={`rounded-xl p-4 sm:p-5 border min-w-0 ${styles.card}`}>
                            <p className={`text-xs font-semibold ${styles.label}`}>{s.label}</p>
                            <p className={`text-2xl font-black mt-1.5 tabular-nums truncate ${styles.value}`}>
                                {s.value}
                            </p>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};
