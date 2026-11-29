import { useMemo } from 'react';
import type { PriceList } from '../services/price-lists.service';

interface PriceListSummaryCardsProps {
    priceLists: PriceList[];
}

export const PriceListSummaryCards = ({ priceLists }: PriceListSummaryCardsProps) => {
    const summary = useMemo(() => {
        let active = 0;
        let scheduled = 0;
        let inactive = 0;
        for (const list of priceLists) {
            if (list.effectiveStatus === 'ACTIVE') active += 1;
            else if (list.effectiveStatus === 'SCHEDULED') scheduled += 1;
            else inactive += 1;
        }
        return { total: priceLists.length, active, scheduled, inactive };
    }, [priceLists]);

    return (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="rounded-xl border border-zinc-200/80 bg-white p-4 shadow-sm">
                <p className="text-xs font-medium text-zinc-500">Toplam Liste</p>
                <p className="mt-1 text-2xl font-bold text-zinc-900">{summary.total}</p>
            </div>
            <div className="rounded-xl border border-zinc-200/80 bg-white p-4 shadow-sm">
                <p className="text-xs font-medium text-zinc-500">Aktif</p>
                <p className="mt-1 text-2xl font-bold text-emerald-600">{summary.active}</p>
            </div>
            <div className="rounded-xl border border-zinc-200/80 bg-white p-4 shadow-sm">
                <p className="text-xs font-medium text-zinc-500">Zamanlanmış</p>
                <p className="mt-1 text-2xl font-bold text-amber-600">{summary.scheduled}</p>
            </div>
            <div className="rounded-xl border border-zinc-200/80 bg-white p-4 shadow-sm">
                <p className="text-xs font-medium text-zinc-500">Pasif / Süresi Dolmuş</p>
                <p className="mt-1 text-2xl font-bold text-zinc-600">{summary.inactive}</p>
            </div>
        </div>
    );
};
