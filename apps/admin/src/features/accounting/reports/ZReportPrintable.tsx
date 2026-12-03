import { formatCurrency } from '@/utils/formatters';
import type { ZReportData } from '../services/zreport.service';

interface ZReportPrintableProps {
    title: string;
    reportData: ZReportData;
}

export const ZReportPrintable = ({ title, reportData }: ZReportPrintableProps) => {
    const printedAt = new Date().toLocaleString('tr-TR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });

    return (
        <div className="bg-white text-black font-mono text-[11px] leading-snug p-2 w-full">
            <div className="text-center border-b border-dashed border-black pb-2 mb-2">
                <h1 className="text-sm font-bold uppercase tracking-wide">{title}</h1>
                <p className="mt-0.5">{reportData.date}</p>
                <p className="font-semibold">Rapor No: {reportData.reportNo}</p>
            </div>

            <div className="border-b border-dashed border-black pb-2 mb-2 space-y-1">
                <p className="font-bold uppercase text-[10px] tracking-wider">Satış Özeti</p>
                <div className="flex justify-between gap-2">
                    <span>Brüt Satış</span>
                    <span className="tabular-nums font-semibold">
                        {formatCurrency(reportData.summary.totalSales)}
                    </span>
                </div>
                <div className="flex justify-between gap-2">
                    <span>İadeler (-)</span>
                    <span className="tabular-nums font-semibold">
                        -{formatCurrency(reportData.summary.totalReturns)}
                    </span>
                </div>
                <div className="flex justify-between gap-2 font-bold">
                    <span>Net Satış</span>
                    <span className="tabular-nums">
                        {formatCurrency(reportData.summary.netSales)}
                    </span>
                </div>
                <div className="flex justify-between gap-2">
                    <span>KDV Toplamı</span>
                    <span className="tabular-nums">
                        {formatCurrency(reportData.summary.totalTax)}
                    </span>
                </div>
                <div className="flex justify-between gap-2">
                    <span>İşlem Sayısı</span>
                    <span className="tabular-nums">{reportData.summary.transactionCount} Adet</span>
                </div>
            </div>

            <div className="border-b border-dashed border-black pb-2 mb-2 space-y-1">
                <p className="font-bold uppercase text-[10px] tracking-wider">Tahsilat Dağılımı</p>
                <div className="flex justify-between gap-2">
                    <span>Kredi Kartı</span>
                    <span className="tabular-nums font-semibold">
                        {formatCurrency(reportData.payments.creditCard)}
                    </span>
                </div>
                <div className="flex justify-between gap-2">
                    <span>Nakit Tahsilat</span>
                    <span className="tabular-nums font-semibold">
                        {formatCurrency(reportData.payments.cash)}
                    </span>
                </div>
                {reportData.payments.other > 0 && (
                    <div className="flex justify-between gap-2">
                        <span>Diğer</span>
                        <span className="tabular-nums font-semibold">
                            {formatCurrency(reportData.payments.other)}
                        </span>
                    </div>
                )}
            </div>

            <div className="border-b border-dashed border-black pb-2 mb-2 space-y-1">
                <p className="font-bold uppercase text-[10px] tracking-wider">Z-Kasa Nakit Akışı</p>
                <div className="flex justify-between gap-2">
                    <span>Devreden Kasa</span>
                    <span className="tabular-nums">
                        {formatCurrency(reportData.cashFlow.startBalance)}
                    </span>
                </div>
                <div className="flex justify-between gap-2">
                    <span>Nakit Giriş</span>
                    <span className="tabular-nums">
                        +{formatCurrency(reportData.cashFlow.cashIn)}
                    </span>
                </div>
                <div className="flex justify-between gap-2">
                    <span>Nakit Çıkış</span>
                    <span className="tabular-nums">
                        -{formatCurrency(reportData.cashFlow.cashOut)}
                    </span>
                </div>
                <div className="flex justify-between gap-2 font-bold pt-1 border-t border-dotted border-black">
                    <span>Aktarılacak Kasa</span>
                    <span className="tabular-nums">
                        {formatCurrency(reportData.cashFlow.safeBalance)}
                    </span>
                </div>
            </div>

            <div className="text-center text-[10px] pt-1">
                <p>Yazdırma: {printedAt}</p>
            </div>
        </div>
    );
};
