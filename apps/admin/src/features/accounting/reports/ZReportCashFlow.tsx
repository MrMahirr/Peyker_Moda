import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { formatCurrency } from '@/utils/formatters';
import type { ZReportData } from '../services/zreport.service';

interface ZReportCashFlowProps {
    cashFlow: ZReportData['cashFlow'];
}

export const ZReportCashFlow = ({ cashFlow }: ZReportCashFlowProps) => {
    return (
        <div className="bg-surface border border-zinc-200/80 rounded-2xl shadow-sm overflow-hidden">
            <div className="bg-zinc-50/70 border-b border-zinc-200/70 px-4 sm:px-5 py-3">
                <h3 className="font-bold text-zinc-900 text-sm">Z-Kasa Nakit Akışı</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 p-4 sm:p-5">
                <div className="p-4 sm:p-5 rounded-xl border border-zinc-200/70 bg-zinc-50/60 text-center">
                    <p className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-1.5">
                        Devreden Kasa
                    </p>
                    <p className="text-lg sm:text-xl font-black font-mono text-zinc-800 tabular-nums break-words">
                        {formatCurrency(cashFlow.startBalance)}
                    </p>
                </div>
                <div className="p-4 sm:p-5 rounded-xl border border-emerald-200/60 bg-emerald-50/50 text-center">
                    <p className="text-xs font-bold text-emerald-700 uppercase tracking-wider mb-1.5 flex items-center justify-center gap-1">
                        <ArrowUpRight className="h-3.5 w-3.5 shrink-0" /> Nakit Giriş
                    </p>
                    <p className="text-lg sm:text-xl font-black font-mono text-emerald-600 tabular-nums break-words">
                        +{formatCurrency(cashFlow.cashIn)}
                    </p>
                </div>
                <div className="p-4 sm:p-5 rounded-xl border border-red-200/60 bg-red-50/50 text-center">
                    <p className="text-xs font-bold text-red-700 uppercase tracking-wider mb-1.5 flex items-center justify-center gap-1">
                        <ArrowDownLeft className="h-3.5 w-3.5 shrink-0" /> Nakit Çıkış
                    </p>
                    <p className="text-lg sm:text-xl font-black font-mono text-red-600 tabular-nums break-words">
                        -{formatCurrency(cashFlow.cashOut)}
                    </p>
                </div>
                <div className="p-4 sm:p-5 rounded-xl bg-zinc-900 text-white text-center relative overflow-hidden">
                    <div
                        aria-hidden="true"
                        className="pointer-events-none hidden sm:block absolute top-0 right-0 -mt-6 -mr-6 w-24 h-24 bg-white/10 rounded-full blur-2xl"
                    />
                    <p className="text-xs font-bold text-zinc-400 uppercase tracking-wider mb-1.5 relative z-10">
                        Aktarılacak Kasa
                    </p>
                    <p className="text-xl sm:text-2xl font-black font-mono tracking-tight tabular-nums break-words relative z-10">
                        {formatCurrency(cashFlow.safeBalance)}
                    </p>
                </div>
            </div>
        </div>
    );
};
