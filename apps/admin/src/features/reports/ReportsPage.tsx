import { useState } from 'react';
import { TrendingUp, PackageSearch } from 'lucide-react';
import { SalesReport } from './components/SalesReport';
import { ProductPerformance } from './components/ProductPerformance';
import { PageHeader } from '@/components/shared/PageHeader';
import { TabStrip, type TabStripItem } from '@/components/ui/TabStrip';

type Tab = 'sales' | 'products';

const TABS: TabStripItem<Tab>[] = [
    { id: 'sales', label: 'Satış & Ciro Raporu', icon: TrendingUp },
    { id: 'products', label: 'Ürün & Kategori Performansı', icon: PackageSearch },
];

export const ReportsPage = () => {
    const [activeTab, setActiveTab] = useState<Tab>('sales');

    return (
        <div className="space-y-6 min-w-0">
            <PageHeader
                title="Analiz & İstatistik"
                subtitle="Mağazanızın satış, ciro, ürün ve kategori performansını detaylı inceleyin."
            />

            <TabStrip
                tabs={TABS}
                value={activeTab}
                onChange={setActiveTab}
                ariaLabel="Rapor sekmeleri"
            />

            <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-sm min-h-[400px] min-w-0 overflow-hidden">
                {activeTab === 'sales' && <SalesReport />}
                {activeTab === 'products' && <ProductPerformance />}
            </div>
        </div>
    );
};
