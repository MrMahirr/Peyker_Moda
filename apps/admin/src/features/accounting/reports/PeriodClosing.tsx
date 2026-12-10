import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { Lock, CheckCircle, Loader2, CalendarRange } from 'lucide-react';
import { toast } from 'sonner';
import { cashService } from '../services/cash.service';
import { formatCurrency } from '@/utils/formatters';
import { getBusinessYearMonth } from '@/utils/date';

interface PeriodSummaryState {
    totalIncome: number;
    totalExpense: number;
    netProfit: number;
    taxPayable: number;
    isClosed?: boolean;
}

const MONTHS = [
    'Ocak',
    'Şubat',
    'Mart',
    'Nisan',
    'Mayıs',
    'Haziran',
    'Temmuz',
    'Ağustos',
    'Eylül',
    'Ekim',
    'Kasım',
    'Aralık',
];

const YEAR_OPTIONS = [2024, 2025, 2026, 2027].map((y) => ({
    value: String(y),
    label: String(y),
}));

const MONTH_OPTIONS = MONTHS.map((label, idx) => ({
    value: String(idx),
    label,
}));

export const PeriodClosing = () => {
    const [year, setYear] = useState(() => getBusinessYearMonth().year);
    const [month, setMonth] = useState(() => getBusinessYearMonth().month);
    const [summary, setSummary] = useState<PeriodSummaryState | null>(null);
    const [loading, setLoading] = useState(false);
    const [closing, setClosing] = useState(false);

    const fetchSummary = async () => {
        try {
            setLoading(true);
            setSummary(await cashService.getPeriodSummary(year, month + 1));
        } catch {
            toast.error('Dönem özeti alınamadı');
        } finally {
            setLoading(false);
        }
    };

    const handleClose = async () => {
        try {
            setClosing(true);
            await cashService.closePeriod(year, month + 1);
            toast.success('Dönem kapanışı tamamlandı');
        } catch {
            toast.error('Dönem kapanışı yapılamadı');
        } finally {
            setClosing(false);
        }
    };

    const { year: currentYear, month: currentMonth } = getBusinessYearMonth();
    const isPastPeriod = year < currentYear || (year === currentYear && month < currentMonth);

    return (
        <div className="space-y-6 p-4 sm:p-6">
            <div className="flex items-center gap-3">
                <div className="p-2.5 sm:p-3 bg-violet-50 rounded-xl border border-violet-200/60 shrink-0">
                    <Lock className="h-5 w-5 text-violet-600" />
                </div>
                <div className="min-w-0">
                    <h2 className="text-lg sm:text-xl font-bold text-zinc-900">Dönem Sonu Kapanış</h2>
                    <p className="text-xs sm:text-sm text-zinc-500">
                        Aylık/yıllık muhasebe kapanışı yapın.
                    </p>
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 lg:flex lg:items-end gap-3 bg-zinc-50/70 p-4 rounded-xl border border-zinc-200/70">
                <div className="w-full lg:w-36">
                    <Select
                        label="Yıl"
                        value={String(year)}
                        onChange={(e) => setYear(Number(e.target.value))}
                        options={YEAR_OPTIONS}
                    />
                </div>
                <div className="w-full lg:w-44">
                    <Select
                        label="Ay"
                        value={String(month)}
                        onChange={(e) => setMonth(Number(e.target.value))}
                        options={MONTH_OPTIONS}
                    />
                </div>
                <Button
                    type="button"
                    onClick={() => void fetchSummary()}
                    disabled={loading}
                    className="w-full lg:w-auto font-semibold"
                >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Özeti Göster'}
                </Button>
            </div>

            {!summary && !loading && (
                <div className="rounded-2xl border border-dashed border-zinc-200 bg-zinc-50/50 py-12 px-4 text-center">
                    <CalendarRange className="w-8 h-8 text-zinc-400 mx-auto mb-3" />
                    <p className="text-sm font-semibold text-zinc-700">
                        Henüz dönem özeti seçilmedi
                    </p>
                    <p className="text-xs text-zinc-500 mt-1">
                        Kapanış detaylarını görüntülemek için yıl ve ay seçip &ldquo;Özeti Göster&rdquo; butonuna tıklayın.
                    </p>
                </div>
            )}

            {summary && (
                <div className="bg-surface rounded-2xl border border-zinc-200/80 shadow-sm p-4 sm:p-6 space-y-6">
                    <h3 className="font-bold text-base sm:text-lg text-zinc-900">
                        {MONTHS[month]} {year} — Dönem Özeti
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="bg-emerald-50 rounded-xl p-4 border border-emerald-200/60">
                            <p className="text-xs font-semibold text-emerald-700">Toplam Gelir</p>
                            <p className="text-lg sm:text-xl font-black text-emerald-600 mt-1 font-mono tabular-nums break-words">
                                {formatCurrency(summary.totalIncome)}
                            </p>
                        </div>
                        <div className="bg-red-50 rounded-xl p-4 border border-red-200/60">
                            <p className="text-xs font-semibold text-red-700">Toplam Gider</p>
                            <p className="text-lg sm:text-xl font-black text-red-600 mt-1 font-mono tabular-nums break-words">
                                {formatCurrency(summary.totalExpense)}
                            </p>
                        </div>
                        <div className="bg-zinc-100 rounded-xl p-4 border border-zinc-200/70">
                            <p className="text-xs font-semibold text-zinc-700">Net Kâr</p>
                            <p
                                className={`text-lg sm:text-xl font-black mt-1 font-mono tabular-nums break-words ${
                                    summary.netProfit >= 0 ? 'text-emerald-600' : 'text-red-600'
                                }`}
                            >
                                {formatCurrency(summary.netProfit)}
                            </p>
                        </div>
                        <div className="bg-amber-50 rounded-xl p-4 border border-amber-200/60">
                            <p className="text-xs font-semibold text-amber-700">Ödenecek Vergi</p>
                            <p className="text-lg sm:text-xl font-black text-amber-600 mt-1 font-mono tabular-nums break-words">
                                {formatCurrency(summary.taxPayable)}
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-end gap-3 pt-4 border-t border-zinc-100">
                        {summary.isClosed ? (
                            <div className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-zinc-100 text-zinc-600 rounded-lg font-semibold text-sm w-full sm:w-auto">
                                <Lock className="w-4 h-4 shrink-0" />
                                Bu Dönem Kapatıldı
                            </div>
                        ) : !isPastPeriod ? (
                            <div className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-amber-50 text-amber-700 border border-amber-200/60 rounded-lg font-semibold text-sm w-full sm:w-auto">
                                <Lock className="w-4 h-4 shrink-0" />
                                Ay Henüz Tamamlanmadı
                            </div>
                        ) : (
                            <Button
                                type="button"
                                className="font-semibold shadow-sm w-full sm:w-auto"
                                icon={
                                    closing ? (
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                        <CheckCircle className="w-4 h-4" />
                                    )
                                }
                                onClick={() => void handleClose()}
                                disabled={closing}
                            >
                                {closing ? 'Kapatılıyor...' : 'Dönemi Kapat'}
                            </Button>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};
