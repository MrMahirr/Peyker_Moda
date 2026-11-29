import { FileText } from 'lucide-react';
import { formatCurrency } from '@/utils/formatters';
import type { InvoiceTotals } from './invoiceForm';

interface InvoiceSummaryCardProps {
    totals: InvoiceTotals;
}

export const InvoiceSummaryCard = ({ totals }: InvoiceSummaryCardProps) => {
    return (
        <div className="bg-zinc-900 rounded-2xl p-5 sm:p-6 text-white shadow-sm space-y-3.5 self-start relative overflow-hidden">
            <div
                aria-hidden="true"
                className="pointer-events-none hidden sm:block absolute top-0 right-0 w-28 h-28 bg-white/5 rounded-full -mr-14 -mt-14 blur-2xl"
            />

            <div className="flex justify-between items-center gap-3 text-zinc-400 relative z-10">
                <span className="text-xs font-bold uppercase tracking-wider">Ara Toplam</span>
                <span className="font-mono text-sm tabular-nums">
                    {formatCurrency(totals.subtotal)}
                </span>
            </div>

            <div className="flex justify-between items-center gap-3 text-zinc-400 relative z-10">
                <span className="text-xs font-bold uppercase tracking-wider">KDV Toplamı</span>
                <span className="font-mono text-sm tabular-nums">
                    {formatCurrency(totals.tax)}
                </span>
            </div>

            <div className="h-px bg-white/10 my-2 relative z-10" />

            <div className="flex justify-between items-end gap-3 relative z-10">
                <div className="min-w-0">
                    <p className="text-[11px] font-bold text-zinc-400 uppercase tracking-widest mb-1">
                        Genel Toplam
                    </p>
                    <h3 className="text-2xl sm:text-3xl font-black tracking-tight font-mono tabular-nums break-words">
                        {formatCurrency(totals.total)}
                    </h3>
                </div>
                <div className="p-2.5 sm:p-3 bg-white/10 rounded-xl shrink-0">
                    <FileText className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
                </div>
            </div>
        </div>
    );
};
