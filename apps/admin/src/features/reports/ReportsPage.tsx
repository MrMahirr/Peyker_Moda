import { useState } from 'react';
import { TrendingUp, PackageSearch } from 'lucide-react';
import { SalesReport } from './components/SalesReport';
import { ProductPerformance } from './components/ProductPerformance';
import { PageHeader } from '@/components/shared/PageHeader';
import { cn } from '@/lib/utils';

type Tab = 'sales' | 'products';

const TABS: { key: Tab; label: string; icon: typeof TrendingUp }[] = [
    { key: 'sales', label: 'Satış & Ciro Raporu', icon: TrendingUp },
    { key: 'products', label: 'Ürün & Kategori Performansı', icon: PackageSearch },
];

export const ReportsPage = () => {
    const [activeTab, setActiveTab] = useState<Tab>('sales');

    return (
        <div className="space-y-6 min-w-0">
            <PageHeader
                title="Analiz & İstatistik"
                subtitle="Mağazanızın satış, ciro, ürün ve kategori performansını detaylı inceleyin."
            />

            <div
                role="tablist"
                aria-label="Rapor sekmeleri"
                className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden snap-x snap-mandatory bg-zinc-100/80 p-1 rounded-xl border border-zinc-200/70 w-full sm:w-fit max-w-full"
            >
                {TABS.map((t) => {
                    const isActive = activeTab === t.key;
                    const Icon = t.icon;
                    return (
                        <button
                            key={t.key}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            onClick={() => setActiveTab(t.key)}
                            className={cn(
                                'shrink-0 snap-start whitespace-nowrap min-h-11 sm:min-h-10 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold motion-safe:transition-all motion-safe:duration-200 focus-visible:outline-2 focus-visible:outline-zinc-900/40',
                                isActive
                                    ? 'bg-white text-zinc-900 shadow-sm border border-zinc-200/70'
                                    : 'text-zinc-500 hover:text-zinc-800 hover:bg-zinc-50 border border-transparent',
                            )}
                        >
                            <Icon className="w-4 h-4 shrink-0" />
                            <span>{t.label}</span>
                        </button>
                    );
                })}
            </div>

            <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-sm min-h-[400px] min-w-0 overflow-hidden">
                {activeTab === 'sales' && <SalesReport />}
                {activeTab === 'products' && <ProductPerformance />}
            </div>
        </div>
    );
};
