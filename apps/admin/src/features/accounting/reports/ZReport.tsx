import { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { TabStrip, type TabStripItem } from '@/components/ui/TabStrip';
import { usePersistentState } from '@/hooks/usePersistentState';
import {
    Printer,
    Calendar,
    CreditCard,
    Banknote,
    Info,
    Loader2,
    AlertCircle,
    RefreshCcw,
} from 'lucide-react';
import { zReportService, type ZReportData } from '../services/zreport.service';
import { toast } from 'sonner';
import { swal } from '@/utils/swal';
import { formatCurrency } from '@/utils/formatters';
import { ZReportCashFlow } from './ZReportCashFlow';
import { ZReportPrintable, type ZReportPrintFormat } from './ZReportPrintable';

type ReportPeriod = 'daily' | 'weekly' | 'monthly';

const Z_REPORT_PRINT_FORMAT_STORAGE_KEY = 'z-report:print-format';

const isZReportPrintFormat = (value: string): value is ZReportPrintFormat =>
    value === 'receipt' || value === 'a4';

const PRINT_FORMAT_TABS: readonly TabStripItem<ZReportPrintFormat>[] = [
    { id: 'receipt', label: 'Fiş (58 mm)' },
    { id: 'a4', label: 'A4' },
];

const PERIOD_OPTIONS: { value: ReportPeriod; label: string }[] = [
    { value: 'daily', label: 'Günlük (Z-Raporu)' },
    { value: 'weekly', label: 'Haftalık Rapor' },
    { value: 'monthly', label: 'Aylık Rapor' },
];

export const ZReport = () => {
    const [period, setPeriod] = useState<ReportPeriod>('daily');
    const [printFormat, setPrintFormat] = usePersistentState<ZReportPrintFormat>(
        Z_REPORT_PRINT_FORMAT_STORAGE_KEY,
        'receipt',
        { isValid: isZReportPrintFormat },
    );
    const [reportData, setReportData] = useState<ZReportData | null>(null);
    const [loading, setLoading] = useState(true);
    const [hasError, setHasError] = useState(false);

    const fetchReport = useCallback(async (targetPeriod: ReportPeriod) => {
        try {
            const data = await zReportService.getTodayReport(targetPeriod);
            setReportData(data);
            setHasError(false);
        } catch (error) {
            console.error('Failed to fetch Z report:', error);
            setHasError(true);
            toast.error('Z-Raporu yüklenirken bir hata oluştu');
        } finally {
            setLoading(false);
        }
    }, []);

    const handlePeriodChange = (nextPeriod: ReportPeriod) => {
        setLoading(true);
        setHasError(false);
        setPeriod(nextPeriod);
    };

    const handleRetry = () => {
        setLoading(true);
        setHasError(false);
        void fetchReport(period);
    };

    useEffect(() => {
        void fetchReport(period);
    }, [period, fetchReport]);

    if (loading && !reportData) {
        return (
            <div className="flex flex-col items-center justify-center h-64 gap-3 p-6">
                <Loader2 className="w-8 h-8 animate-spin text-zinc-900" />
                <p className="text-sm font-medium text-zinc-500">Rapor hazırlanıyor...</p>
            </div>
        );
    }

    if (hasError && !reportData) {
        return (
            <div className="p-6 flex flex-col items-center justify-center text-center gap-3 min-h-[260px]">
                <div className="p-3 rounded-full bg-red-50 text-red-600">
                    <AlertCircle className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                    <p className="text-sm font-semibold text-zinc-900">Z-Raporu yüklenemedi</p>
                    <p className="text-xs text-zinc-500">
                        Lütfen bağlantınızı kontrol edip tekrar deneyin.
                    </p>
                </div>
                <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleRetry}
                    icon={<RefreshCcw className="w-4 h-4" />}
                >
                    Tekrar Dene
                </Button>
            </div>
        );
    }

    if (!reportData) return null;

    const handleCloseDay = async () => {
        const result = await swal.fire({
            title: 'Emin misiniz?',
            text: 'Z-Raporu kesilecek ve gün kapatılacak. Bu işlem geri alınamaz!',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: 'Evet, Gün Sonunu Kes',
            cancelButtonText: 'İptal',
            customClass: {
                popup: 'rounded-xl shadow-xl border border-zinc-200 bg-white text-zinc-900',
                title: 'text-zinc-900 font-bold',
                htmlContainer: 'text-zinc-500',
                confirmButton:
                    'bg-amber-600 text-white font-medium px-4 py-2 rounded-lg hover:bg-amber-700 focus:ring-4 focus:ring-amber-100 motion-safe:transition-all mx-2',
                cancelButton:
                    'bg-zinc-100 text-zinc-600 font-medium px-4 py-2 rounded-lg hover:bg-zinc-200 focus:ring-4 focus:ring-zinc-100 motion-safe:transition-all mx-2',
            },
        });

        if (result.isConfirmed) {
            try {
                setLoading(true);
                await zReportService.closeDay();
                toast.success('Gün sonu işlemi başarıyla tamamlandı.');
                const data = await zReportService.getTodayReport('daily');
                setReportData(data);
            } catch (error) {
                toast.error('Gün sonu alınırken hata oluştu.');
                console.error(error);
            } finally {
                setLoading(false);
            }
        }
    };

    const handlePrint = () => {
        window.print();
    };

    const reportTitle =
        period === 'daily'
            ? 'Gün Sonu Z-Raporu'
            : period === 'weekly'
              ? 'Haftalık Satış Raporu'
              : 'Aylık Satış Raporu';

    return (
        <>
        <div className="p-4 sm:p-6 space-y-6 pb-8">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-zinc-200/80 pb-5">
                <div className="min-w-0">
                    <h2 className="text-lg sm:text-xl font-black tracking-tight text-zinc-900 flex items-center gap-2.5">
                        <span className="w-8 h-8 bg-zinc-900 rounded-lg inline-flex items-center justify-center text-white shrink-0 shadow-sm">
                            <Calendar className="h-4 w-4" />
                        </span>
                        <span className="truncate">{reportTitle}</span>
                    </h2>
                    <div className="text-zinc-500 font-medium text-xs sm:text-sm mt-2 flex flex-wrap items-center gap-2">
                        <span>{reportData.date}</span>
                        <span className="text-zinc-300" aria-hidden="true">•</span>
                        <span className="bg-zinc-100 text-zinc-700 px-2 py-0.5 rounded-md font-mono text-xs border border-zinc-200/80">
                            Rapor No: {reportData.reportNo}
                        </span>
                    </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
                    <div className="w-full sm:w-48">
                        <Select
                            aria-label="Rapor dönemi"
                            value={period}
                            onChange={(e) => handlePeriodChange(e.target.value as ReportPeriod)}
                            options={PERIOD_OPTIONS}
                        />
                    </div>
                    <TabStrip
                        tabs={PRINT_FORMAT_TABS}
                        value={printFormat}
                        onChange={setPrintFormat}
                        ariaLabel="Yazdırma formatı"
                        className="shrink-0"
                    />
                    <Button
                        type="button"
                        variant="secondary"
                        className="w-full sm:w-auto shrink-0"
                        onClick={handlePrint}
                        icon={<Printer className="w-4 h-4" />}
                    >
                        Yazdır
                    </Button>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
                <div className="lg:col-span-2 bg-surface border border-zinc-200/80 rounded-2xl shadow-sm overflow-hidden">
                    <div className="bg-zinc-50/70 border-b border-zinc-200/70 px-4 sm:px-5 py-3">
                        <h3 className="font-bold text-zinc-900 text-sm">Satış Özeti</h3>
                    </div>
                    <div className="p-4 sm:p-5">
                        <div className="flex justify-between items-center gap-3 py-2.5 border-b border-zinc-100">
                            <span className="text-zinc-500 font-medium text-sm">Brüt Satış</span>
                            <span className="font-bold text-zinc-900 font-mono text-sm sm:text-base tabular-nums shrink-0">
                                {formatCurrency(reportData.summary.totalSales)}
                            </span>
                        </div>
                        <div className="flex justify-between items-center gap-3 py-2.5 border-b border-zinc-100">
                            <span className="text-zinc-500 font-medium text-sm">İadeler (-)</span>
                            <span className="font-bold text-red-600 font-mono text-sm sm:text-base tabular-nums shrink-0">
                                -{formatCurrency(reportData.summary.totalReturns)}
                            </span>
                        </div>
                        <div className="flex justify-between items-center gap-3 py-2.5 border-b border-zinc-100">
                            <span className="text-zinc-500 font-medium text-sm">Net Satış</span>
                            <span className="font-bold text-zinc-900 font-mono text-sm sm:text-base tabular-nums shrink-0">
                                {formatCurrency(reportData.summary.netSales)}
                            </span>
                        </div>
                        <div className="flex justify-between items-center gap-3 py-2.5 border-b border-zinc-100">
                            <span className="text-zinc-500 font-medium text-sm">KDV Toplamı</span>
                            <span className="font-bold text-zinc-600 font-mono text-sm sm:text-base tabular-nums shrink-0">
                                {formatCurrency(reportData.summary.totalTax)}
                            </span>
                        </div>
                        <div className="flex justify-between items-center gap-3 py-3 mt-2 bg-zinc-50 -mx-4 sm:-mx-5 -mb-4 sm:-mb-5 px-4 sm:px-5 border-t border-zinc-100">
                            <span className="text-zinc-800 font-bold text-sm">İşlem Sayısı</span>
                            <span className="font-bold text-zinc-900 bg-white border border-zinc-200/80 px-2.5 py-1 rounded-md text-xs sm:text-sm tabular-nums shadow-sm">
                                {reportData.summary.transactionCount} Adet
                            </span>
                        </div>
                    </div>
                </div>

                <div className="bg-surface border border-zinc-200/80 rounded-2xl shadow-sm overflow-hidden flex flex-col">
                    <div className="bg-zinc-50/70 border-b border-zinc-200/70 px-4 sm:px-5 py-3">
                        <h3 className="font-bold text-zinc-900 text-sm">Tahsilat Dağılımı</h3>
                    </div>
                    <div className="p-4 sm:p-5 flex-1 flex flex-col justify-center">
                        <div className="space-y-3">
                            <div className="flex items-center justify-between gap-3 p-3.5 bg-zinc-50 rounded-xl border border-zinc-200/60 hover:border-zinc-300 motion-safe:transition-colors">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="p-2 bg-white rounded-lg border border-zinc-200/80 shadow-sm shrink-0">
                                        <CreditCard className="h-5 w-5 text-indigo-500" />
                                    </div>
                                    <span className="font-semibold text-sm text-zinc-800 truncate">
                                        Kredi Kartı
                                    </span>
                                </div>
                                <span className="font-black font-mono text-sm sm:text-base text-zinc-900 tabular-nums shrink-0">
                                    {formatCurrency(reportData.payments.creditCard)}
                                </span>
                            </div>

                            <div className="flex items-center justify-between gap-3 p-3.5 bg-zinc-50 rounded-xl border border-zinc-200/60 hover:border-zinc-300 motion-safe:transition-colors">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="p-2 bg-white rounded-lg border border-zinc-200/80 shadow-sm shrink-0">
                                        <Banknote className="h-5 w-5 text-emerald-500" />
                                    </div>
                                    <span className="font-semibold text-sm text-zinc-800 truncate">
                                        Nakit Tahsilat
                                    </span>
                                </div>
                                <span className="font-black font-mono text-sm sm:text-base text-zinc-900 tabular-nums shrink-0">
                                    {formatCurrency(reportData.payments.cash)}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <ZReportCashFlow cashFlow={reportData.cashFlow} />

            <div className="bg-amber-50 border border-amber-200/70 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between shadow-sm">
                <div className="flex gap-3 items-start min-w-0">
                    <div className="text-amber-600 mt-0.5 shrink-0">
                        <Info className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                        <h4 className="font-bold text-sm text-amber-800">Gün Sonu Uyarısı</h4>
                        <p className="text-xs sm:text-sm font-medium text-amber-700 mt-1 leading-relaxed">
                            Z-Raporu alındığında gün sonu işlemi tamamlanmış olur ve kasa bakiyesi
                            bir sonraki güne devreder. Bu işlem geri alınamaz. Lütfen bekleyen satış
                            olmadığından emin olun.
                        </p>
                    </div>
                </div>

                {period === 'daily' && (
                    <Button
                        type="button"
                        onClick={() => void handleCloseDay()}
                        loading={loading}
                        className="w-full sm:w-auto bg-amber-600 hover:bg-amber-700 text-white border-transparent whitespace-nowrap shrink-0 shadow-sm"
                    >
                        Gün Sonunu Kes (Z-Raporu Al)
                    </Button>
                )}
            </div>
        </div>
        {createPortal(
            <ZReportPrintable
                title={reportTitle}
                reportData={reportData}
                format={printFormat}
            />,
            document.getElementById('print-root') ?? document.body,
        )}
        </>
    );
};
