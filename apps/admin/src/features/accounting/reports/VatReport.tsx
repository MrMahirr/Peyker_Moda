import { useCallback, useEffect, useState } from 'react';
import { Receipt, Loader2, AlertCircle, RefreshCcw } from 'lucide-react';
import { toast } from 'sonner';
import { cashService } from '../services/cash.service';
import type { VatRateBreakdown, VatReportLine } from '../types';
import { formatCurrency } from '@/utils/formatters';
import { Select } from '@/components/ui/Select';
import { Button } from '@/components/ui/Button';
import { getBusinessDateParts } from '@/utils/date';

const YEAR_OPTIONS = [2024, 2025, 2026].map((y) => ({
    value: String(y),
    label: String(y),
}));

export const VatReport = () => {
    const [year, setYear] = useState(() => getBusinessDateParts().year);
    const [lines, setLines] = useState<VatReportLine[]>([]);
    const [breakdown, setBreakdown] = useState<VatRateBreakdown[]>([]);
    const [loading, setLoading] = useState(true);
    const [hasError, setHasError] = useState(false);

    const fetchVatReport = useCallback(async (targetYear: number) => {
        try {
            const data = await cashService.getVatReport(targetYear);
            setLines(data.lines || []);
            setBreakdown(data.breakdown || []);
            setHasError(false);
        } catch {
            setHasError(true);
            toast.error('KDV raporu yüklenemedi');
        } finally {
            setLoading(false);
        }
    }, []);

    const handleYearChange = (nextYear: number) => {
        setLoading(true);
        setHasError(false);
        setYear(nextYear);
    };

    const handleRetry = () => {
        setLoading(true);
        setHasError(false);
        void fetchVatReport(year);
    };

    useEffect(() => {
        void fetchVatReport(year);
    }, [year, fetchVatReport]);

    const totalSalesVat = lines.reduce((s, l) => s + l.salesVat, 0);
    const totalPurchaseVat = lines.reduce((s, l) => s + l.purchaseVat, 0);
    const totalNetVat = lines.reduce((s, l) => s + l.netVat, 0);

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-64 gap-3 p-6">
                <Loader2 className="w-8 h-8 animate-spin text-zinc-900" />
                <p className="text-sm font-medium text-zinc-500">KDV raporu yükleniyor...</p>
            </div>
        );
    }

    return (
        <div className="space-y-6 p-4 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2.5 sm:p-3 bg-teal-50 rounded-xl border border-teal-200/60 shrink-0">
                        <Receipt className="h-5 w-5 text-teal-600" />
                    </div>
                    <div className="min-w-0">
                        <h2 className="text-lg sm:text-xl font-bold text-zinc-900">KDV Raporu</h2>
                        <p className="text-xs sm:text-sm text-zinc-500">
                            İşlem anındaki KDV oranlarına göre dönemsel KDV hesaplaması.
                        </p>
                    </div>
                </div>
                <div className="w-full sm:w-36">
                    <Select
                        aria-label="Rapor yılı"
                        value={String(year)}
                        onChange={(e) => handleYearChange(Number(e.target.value))}
                        options={YEAR_OPTIONS}
                    />
                </div>
            </div>

            {hasError ? (
                <div className="flex flex-col items-center justify-center gap-3 py-12 text-center rounded-2xl border border-red-200 bg-red-50/50 p-6">
                    <AlertCircle className="h-6 w-6 text-red-600" />
                    <p className="text-sm font-semibold text-red-700">KDV raporu verileri alınamadı.</p>
                    <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={handleRetry}
                        icon={<RefreshCcw className="h-4 w-4" />}
                    >
                        Tekrar Dene
                    </Button>
                </div>
            ) : (
                <>
                    {/* Özet KPI Kartları */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-4">
                            <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
                                Hesaplanan KDV
                            </p>
                            <p className="text-lg sm:text-xl font-black font-mono text-zinc-900 mt-1 tabular-nums">
                                {formatCurrency(totalSalesVat)}
                            </p>
                        </div>
                        <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-4">
                            <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
                                İndirilecek KDV
                            </p>
                            <p className="text-lg sm:text-xl font-black font-mono text-zinc-900 mt-1 tabular-nums">
                                {formatCurrency(totalPurchaseVat)}
                            </p>
                        </div>
                        <div className="rounded-xl border border-teal-200/70 bg-teal-50/60 p-4">
                            <p className="text-xs font-semibold text-teal-700 uppercase tracking-wider">
                                Ödenecek Net KDV
                            </p>
                            <p className="text-lg sm:text-xl font-black font-mono text-teal-700 mt-1 tabular-nums">
                                {formatCurrency(totalNetVat)}
                            </p>
                        </div>
                    </div>

                    {/* Oran Bazlı KDV Kırılımı */}
                    {breakdown.length > 0 && (
                        <div className="bg-surface rounded-2xl border border-zinc-200/80 shadow-sm overflow-hidden">
                            <div className="px-4 sm:px-6 py-3 bg-zinc-50/70 border-b border-zinc-200/80">
                                <h3 className="text-sm font-bold text-zinc-900">
                                    KDV Oranına Göre Dağılım
                                </h3>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[540px] text-sm">
                                    <thead>
                                        <tr className="bg-zinc-50 border-b border-zinc-200/80">
                                            <th className="text-left px-4 sm:px-6 py-3 font-semibold text-zinc-600">
                                                KDV Oranı
                                            </th>
                                            <th className="text-right px-4 sm:px-6 py-3 font-semibold text-zinc-600 whitespace-nowrap">
                                                Satış Matrahı
                                            </th>
                                            <th className="text-right px-4 sm:px-6 py-3 font-semibold text-zinc-600 whitespace-nowrap">
                                                Hesaplanan KDV
                                            </th>
                                            <th className="text-right px-4 sm:px-6 py-3 font-semibold text-zinc-600 whitespace-nowrap">
                                                Alış Matrahı
                                            </th>
                                            <th className="text-right px-4 sm:px-6 py-3 font-semibold text-zinc-600 whitespace-nowrap">
                                                İndirilecek KDV
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {breakdown.map((item) => (
                                            <tr
                                                key={item.taxRate}
                                                className="border-b border-zinc-100 hover:bg-zinc-50/70 motion-safe:transition-colors"
                                            >
                                                <td className="px-4 sm:px-6 py-3 font-semibold text-zinc-800 whitespace-nowrap">
                                                    %{item.taxRate}
                                                </td>
                                                <td className="px-4 sm:px-6 py-3 text-right font-mono tabular-nums whitespace-nowrap text-zinc-700">
                                                    {formatCurrency(item.salesBase ?? item.base)}
                                                </td>
                                                <td className="px-4 sm:px-6 py-3 text-right font-mono tabular-nums whitespace-nowrap font-semibold text-zinc-900">
                                                    {formatCurrency(item.salesVat ?? item.vat)}
                                                </td>
                                                <td className="px-4 sm:px-6 py-3 text-right font-mono tabular-nums whitespace-nowrap text-zinc-700">
                                                    {formatCurrency(item.purchaseBase ?? 0)}
                                                </td>
                                                <td className="px-4 sm:px-6 py-3 text-right font-mono tabular-nums whitespace-nowrap text-zinc-700">
                                                    {formatCurrency(item.purchaseVat ?? 0)}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* Aylık Tablo */}
                    <div className="bg-surface rounded-2xl border border-zinc-200/80 shadow-sm overflow-hidden">
                        {lines.length === 0 ? (
                            <div className="py-12 px-4 text-center text-sm text-zinc-500">
                                {year} yılına ait KDV verisi bulunamadı.
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[540px] text-sm">
                                    <thead>
                                        <tr className="bg-zinc-50 border-b border-zinc-200/80">
                                            <th className="text-left px-4 sm:px-6 py-3 font-semibold text-zinc-600">
                                                Dönem
                                            </th>
                                            <th className="text-right px-4 sm:px-6 py-3 font-semibold text-zinc-600 whitespace-nowrap">
                                                Hesaplanan KDV
                                            </th>
                                            <th className="text-right px-4 sm:px-6 py-3 font-semibold text-zinc-600 whitespace-nowrap">
                                                İndirilecek KDV
                                            </th>
                                            <th className="text-right px-4 sm:px-6 py-3 font-semibold text-zinc-600 whitespace-nowrap">
                                                Ödenecek KDV
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {lines.map((line, i) => (
                                            <tr
                                                key={`${line.period}-${i}`}
                                                className="border-b border-zinc-100 hover:bg-zinc-50/70 motion-safe:transition-colors"
                                            >
                                                <td className="px-4 sm:px-6 py-3 font-semibold text-zinc-800 whitespace-nowrap">
                                                    {line.period}
                                                </td>
                                                <td className="px-4 sm:px-6 py-3 text-right font-mono tabular-nums whitespace-nowrap text-zinc-700">
                                                    {formatCurrency(line.salesVat)}
                                                </td>
                                                <td className="px-4 sm:px-6 py-3 text-right font-mono tabular-nums whitespace-nowrap text-zinc-700">
                                                    {formatCurrency(line.purchaseVat)}
                                                </td>
                                                <td className="px-4 sm:px-6 py-3 text-right font-mono tabular-nums whitespace-nowrap font-bold text-zinc-900">
                                                    {formatCurrency(line.netVat)}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                    <tfoot>
                                        <tr className="bg-zinc-900 text-white">
                                            <td className="px-4 sm:px-6 py-3.5 font-bold whitespace-nowrap">
                                                Toplam
                                            </td>
                                            <td className="px-4 sm:px-6 py-3.5 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                                                {formatCurrency(totalSalesVat)}
                                            </td>
                                            <td className="px-4 sm:px-6 py-3.5 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                                                {formatCurrency(totalPurchaseVat)}
                                            </td>
                                            <td className="px-4 sm:px-6 py-3.5 text-right font-mono font-black tabular-nums whitespace-nowrap">
                                                {formatCurrency(totalNetVat)}
                                            </td>
                                        </tr>
                                    </tfoot>
                                </table>
                            </div>
                        )}
                    </div>
                </>
            )}
        </div>
    );
};
