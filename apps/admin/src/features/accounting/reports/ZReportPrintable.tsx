import { usePrintPageSize } from '@/hooks/usePrintPageSize';
import { formatCurrency } from '@/utils/formatters';
import { formatDateTime } from '@/utils/date';
import type { ZReportData } from '../services/zreport.service';

export type ZReportPrintFormat = 'receipt' | 'a4';

interface ZReportPrintableProps {
    title: string;
    reportData: ZReportData;
    format: ZReportPrintFormat;
    storeName?: string;
}

interface ReportLineRow {
    id: string;
    label: string;
    value: string;
    emphasized?: boolean;
    tone?: 'default' | 'negative' | 'positive';
    separatorAbove?: boolean;
}

interface PaymentLineRow {
    id: string;
    label: string;
    value: string;
    share: string;
}

interface ZReportPrintModel {
    summaryRows: ReportLineRow[];
    paymentRows: PaymentLineRow[];
    totalPaymentsFormatted: string;
    cashFlowRows: ReportLineRow[];
    printedAt: string;
}

function formatShare(amount: number, total: number): string {
    if (total <= 0) return '%0,0';
    const ratio = (amount / total) * 100;
    return `%${ratio.toLocaleString('tr-TR', {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
    })}`;
}

function buildZReportPrintModel(reportData: ZReportData): ZReportPrintModel {
    const { summary, payments, cashFlow } = reportData;

    const summaryRows: ReportLineRow[] = [
        {
            id: 'total-sales',
            label: 'Brüt Satış',
            value: formatCurrency(summary.totalSales),
        },
        {
            id: 'total-returns',
            label: 'İadeler (-)',
            value: `-${formatCurrency(summary.totalReturns)}`,
            tone: 'negative',
        },
        {
            id: 'net-sales',
            label: 'Net Satış',
            value: formatCurrency(summary.netSales),
            emphasized: true,
        },
        {
            id: 'total-tax',
            label: 'KDV Toplamı',
            value: formatCurrency(summary.totalTax),
        },
        {
            id: 'transaction-count',
            label: 'İşlem Sayısı',
            value: `${summary.transactionCount} Adet`,
        },
    ];

    const totalPayments = payments.creditCard + payments.cash + Math.max(0, payments.other);
    const paymentRows: PaymentLineRow[] = [
        {
            id: 'credit-card',
            label: 'Kredi Kartı',
            value: formatCurrency(payments.creditCard),
            share: formatShare(payments.creditCard, totalPayments),
        },
        {
            id: 'cash',
            label: 'Nakit Tahsilat',
            value: formatCurrency(payments.cash),
            share: formatShare(payments.cash, totalPayments),
        },
    ];

    if (payments.other > 0) {
        paymentRows.push({
            id: 'other',
            label: 'Diğer',
            value: formatCurrency(payments.other),
            share: formatShare(payments.other, totalPayments),
        });
    }

    const cashFlowRows: ReportLineRow[] = [
        {
            id: 'start-balance',
            label: 'Devreden Kasa',
            value: formatCurrency(cashFlow.startBalance),
        },
        {
            id: 'cash-in',
            label: 'Nakit Giriş',
            value: `+${formatCurrency(cashFlow.cashIn)}`,
            tone: 'positive',
        },
        {
            id: 'cash-out',
            label: 'Nakit Çıkış',
            value: `-${formatCurrency(cashFlow.cashOut)}`,
            tone: 'negative',
        },
        {
            id: 'safe-balance',
            label: 'Aktarılacak Kasa',
            value: formatCurrency(cashFlow.safeBalance),
            emphasized: true,
            separatorAbove: true,
        },
    ];

    const printedAt = formatDateTime(new Date(), {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });

    return {
        summaryRows,
        paymentRows,
        totalPaymentsFormatted: formatCurrency(totalPayments),
        cashFlowRows,
        printedAt,
    };
}

interface LayoutProps {
    title: string;
    storeName: string;
    reportData: ZReportData;
    model: ZReportPrintModel;
}

const ZReportReceiptLayout = ({ title, storeName, reportData, model }: LayoutProps) => (
    <div className="w-[58mm] bg-white text-black font-mono text-[11px] leading-snug p-2 mx-auto">
        <div className="text-center border-b border-dashed border-black pb-2 mb-2">
            <p className="text-[10px] font-bold uppercase tracking-widest">{storeName}</p>
            <h1 className="text-sm font-bold uppercase tracking-wide mt-0.5">{title}</h1>
            <p className="mt-0.5">{reportData.date}</p>
            <p className="font-semibold">Rapor No: {reportData.reportNo}</p>
        </div>

        <div className="border-b border-dashed border-black pb-2 mb-2 space-y-1">
            <p className="font-bold uppercase text-[10px] tracking-wider">Satış Özeti</p>
            {model.summaryRows.map((row) => (
                <div
                    key={row.id}
                    className={`flex justify-between gap-2 ${row.emphasized ? 'font-bold' : ''}`}
                >
                    <span>{row.label}</span>
                    <span className="tabular-nums font-semibold">{row.value}</span>
                </div>
            ))}
        </div>

        <div className="border-b border-dashed border-black pb-2 mb-2 space-y-1">
            <p className="font-bold uppercase text-[10px] tracking-wider">Tahsilat Dağılımı</p>
            {model.paymentRows.map((row) => (
                <div key={row.id} className="flex justify-between gap-2">
                    <span>{row.label}</span>
                    <span className="tabular-nums font-semibold">{row.value}</span>
                </div>
            ))}
        </div>

        <div className="border-b border-dashed border-black pb-2 mb-2 space-y-1">
            <p className="font-bold uppercase text-[10px] tracking-wider">Z-Kasa Nakit Akışı</p>
            {model.cashFlowRows.map((row) => (
                <div
                    key={row.id}
                    className={`flex justify-between gap-2 ${
                        row.emphasized ? 'font-bold' : ''
                    } ${row.separatorAbove ? 'pt-1 border-t border-dotted border-black' : ''}`}
                >
                    <span>{row.label}</span>
                    <span className="tabular-nums">{row.value}</span>
                </div>
            ))}
        </div>

        <div className="text-center text-[10px] pt-1">
            <p>Yazdırma: {model.printedAt}</p>
        </div>
    </div>
);

const ZReportA4Layout = ({ title, storeName, reportData, model }: LayoutProps) => {
    const cashFlowBodyRows = model.cashFlowRows.filter((row) => !row.emphasized);
    const cashFlowTotalRow = model.cashFlowRows.find((row) => row.emphasized);

    return (
        <div className="w-full bg-white text-zinc-900 font-sans text-[12px] leading-relaxed">
            {/* Document Header */}
            <header className="flex items-start justify-between gap-6 border-b-2 border-zinc-900 pb-4 mb-6">
                <div>
                    <p className="text-xs font-bold uppercase tracking-[0.2em] text-zinc-500">
                        {storeName}
                    </p>
                    <h1 className="text-2xl font-black tracking-tight text-zinc-900 mt-1">
                        {title}
                    </h1>
                </div>
                <dl className="text-right text-xs space-y-1 shrink-0">
                    <div className="flex justify-end gap-2">
                        <dt className="text-zinc-500 font-medium">Rapor No:</dt>
                        <dd className="font-mono font-bold text-zinc-900">{reportData.reportNo}</dd>
                    </div>
                    <div className="flex justify-end gap-2">
                        <dt className="text-zinc-500 font-medium">Rapor Tarihi:</dt>
                        <dd className="font-semibold text-zinc-900">{reportData.date}</dd>
                    </div>
                    <div className="flex justify-end gap-2">
                        <dt className="text-zinc-500 font-medium">Yazdırma:</dt>
                        <dd className="tabular-nums text-zinc-700">{model.printedAt}</dd>
                    </div>
                </dl>
            </header>

            {/* Two-Column Summary & Payments Tables */}
            <section className="grid grid-cols-2 gap-6 mb-6 break-inside-avoid">
                <div>
                    <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-700 mb-2">
                        Satış Özeti
                    </h2>
                    <table className="w-full border-collapse border border-zinc-300 text-xs">
                        <thead>
                            <tr className="bg-zinc-100 text-zinc-700">
                                <th className="text-left font-semibold px-3 py-2 border-b border-zinc-300">
                                    Kalem
                                </th>
                                <th className="text-right font-semibold px-3 py-2 border-b border-zinc-300">
                                    Değer
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {model.summaryRows.map((row) => (
                                <tr
                                    key={row.id}
                                    className={
                                        row.emphasized
                                            ? 'bg-zinc-50 font-bold border-y border-zinc-300'
                                            : 'border-b border-zinc-200'
                                    }
                                >
                                    <td className="px-3 py-2 text-zinc-800">{row.label}</td>
                                    <td
                                        className={`px-3 py-2 text-right font-mono tabular-nums ${
                                            row.tone === 'negative'
                                                ? 'text-red-700 font-semibold'
                                                : 'text-zinc-900'
                                        }`}
                                    >
                                        {row.value}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <div>
                    <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-700 mb-2">
                        Tahsilat Dağılımı
                    </h2>
                    <table className="w-full border-collapse border border-zinc-300 text-xs">
                        <thead>
                            <tr className="bg-zinc-100 text-zinc-700">
                                <th className="text-left font-semibold px-3 py-2 border-b border-zinc-300">
                                    Ödeme Yöntemi
                                </th>
                                <th className="text-right font-semibold px-3 py-2 border-b border-zinc-300">
                                    Oran
                                </th>
                                <th className="text-right font-semibold px-3 py-2 border-b border-zinc-300">
                                    Tutar
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {model.paymentRows.map((row) => (
                                <tr key={row.id} className="border-b border-zinc-200">
                                    <td className="px-3 py-2 text-zinc-800">{row.label}</td>
                                    <td className="px-3 py-2 text-right font-mono tabular-nums text-zinc-600">
                                        {row.share}
                                    </td>
                                    <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-zinc-900">
                                        {row.value}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                        <tfoot>
                            <tr className="bg-zinc-50 font-bold border-t border-zinc-300">
                                <td className="px-3 py-2 text-zinc-900" colSpan={2}>
                                    Toplam Tahsilat
                                </td>
                                <td className="px-3 py-2 text-right font-mono tabular-nums text-zinc-900">
                                    {model.totalPaymentsFormatted}
                                </td>
                            </tr>
                        </tfoot>
                    </table>
                </div>
            </section>

            {/* Cash Flow Table */}
            <section className="mb-8 break-inside-avoid">
                <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-700 mb-2">
                    Z-Kasa Nakit Akışı
                </h2>
                <table className="w-full border-collapse border border-zinc-300 text-xs">
                    <thead>
                        <tr className="bg-zinc-100 text-zinc-700">
                            <th className="text-left font-semibold px-3 py-2 border-b border-zinc-300">
                                Hareket
                            </th>
                            <th className="text-right font-semibold px-3 py-2 border-b border-zinc-300">
                                Tutar
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {cashFlowBodyRows.map((row) => (
                            <tr key={row.id} className="border-b border-zinc-200">
                                <td className="px-3 py-2 text-zinc-800">{row.label}</td>
                                <td
                                    className={`px-3 py-2 text-right font-mono tabular-nums font-semibold ${
                                        row.tone === 'positive'
                                            ? 'text-emerald-700'
                                            : row.tone === 'negative'
                                              ? 'text-red-700'
                                              : 'text-zinc-900'
                                    }`}
                                >
                                    {row.value}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                    {cashFlowTotalRow && (
                        <tfoot>
                            <tr className="bg-zinc-100 font-bold border-t-2 border-zinc-400">
                                <td className="px-3 py-2.5 text-zinc-900">
                                    {cashFlowTotalRow.label}
                                </td>
                                <td className="px-3 py-2.5 text-right font-mono text-sm tabular-nums text-zinc-900">
                                    {cashFlowTotalRow.value}
                                </td>
                            </tr>
                        </tfoot>
                    )}
                </table>
            </section>

            {/* Notes & Signatures */}
            <section className="space-y-6 break-inside-avoid">
                <div>
                    <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-700 mb-2">
                        Notlar
                    </h2>
                    <div className="border border-zinc-300 rounded-sm h-24 p-3 text-[11px] text-zinc-400">
                        Kasa sayım notları / açıklamalar:
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-10 pt-4">
                    <div className="border-t border-zinc-400 pt-2 text-center">
                        <p className="text-xs font-bold text-zinc-900">Hazırlayan / Kasiyer</p>
                        <p className="text-[11px] text-zinc-500 mt-1">Ad Soyad &amp; İmza</p>
                    </div>
                    <div className="border-t border-zinc-400 pt-2 text-center">
                        <p className="text-xs font-bold text-zinc-900">Onaylayan / Yetkili</p>
                        <p className="text-[11px] text-zinc-500 mt-1">Ad Soyad &amp; İmza</p>
                    </div>
                </div>
            </section>

            {/* Footer */}
            <footer className="mt-10 pt-3 border-t border-zinc-200 flex items-center justify-between text-[10px] text-zinc-500">
                <span>
                    {storeName} • {reportData.reportNo}
                </span>
                <span>Yazdırma: {model.printedAt}</span>
            </footer>
        </div>
    );
};

export const ZReportPrintable = ({
    title,
    reportData,
    format,
    storeName = 'Peyker Moda',
}: ZReportPrintableProps) => {
    usePrintPageSize(format === 'a4' ? 'a4-portrait' : 'receipt-58mm');

    const model = buildZReportPrintModel(reportData);

    if (format === 'a4') {
        return (
            <ZReportA4Layout
                title={title}
                storeName={storeName}
                reportData={reportData}
                model={model}
            />
        );
    }

    return (
        <ZReportReceiptLayout
            title={title}
            storeName={storeName}
            reportData={reportData}
            model={model}
        />
    );
};
