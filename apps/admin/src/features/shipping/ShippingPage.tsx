import { useState } from 'react';
import { Truck, Package, MapPin, BarChart3 } from 'lucide-react';
import { CarrierList } from './components/CarrierList';
import { ShipmentTracking } from './components/ShipmentTracking';
import { ShippingRates } from './components/ShippingRates';
import { DeliveryReport } from './components/DeliveryReport';
import { PageHeader } from '@/components/shared/PageHeader';
import { cn } from '@/lib/utils';

type Tab = 'shipments' | 'carriers' | 'rates' | 'reports';

const TABS: { key: Tab; label: string; icon: typeof Truck }[] = [
    { key: 'shipments', label: 'Gönderiler', icon: Package },
    { key: 'carriers', label: 'Kargo Firmaları', icon: Truck },
    { key: 'rates', label: 'Ücret Tarifeleri', icon: MapPin },
    { key: 'reports', label: 'Teslimat Raporu', icon: BarChart3 },
];

export const ShippingPage = () => {
    const [activeTab, setActiveTab] = useState<Tab>('shipments');

    return (
        <div className="space-y-6 min-w-0">
            <PageHeader
                title="Kargo & Lojistik"
                subtitle="Kargo firmaları, gönderiler, ücret tarifeleri ve teslimat takibi."
            />

            <div
                role="tablist"
                aria-label="Kargo yönetim sekmeleri"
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

            <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-sm min-h-[400px] overflow-hidden min-w-0">
                {activeTab === 'shipments' && <ShipmentTracking />}
                {activeTab === 'carriers' && <CarrierList />}
                {activeTab === 'rates' && <ShippingRates />}
                {activeTab === 'reports' && <DeliveryReport />}
            </div>
        </div>
    );
};
