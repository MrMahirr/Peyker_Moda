import { useState } from 'react';
import { Truck, Package, MapPin, BarChart3 } from 'lucide-react';
import { CarrierList } from './components/CarrierList';
import { ShipmentTracking } from './components/ShipmentTracking';
import { ShippingRates } from './components/ShippingRates';
import { DeliveryReport } from './components/DeliveryReport';
import { PageHeader } from '@/components/shared/PageHeader';
import { TabStrip, type TabStripItem } from '@/components/ui/TabStrip';

type Tab = 'shipments' | 'carriers' | 'rates' | 'reports';

const TABS: TabStripItem<Tab>[] = [
    { id: 'shipments', label: 'Gönderiler', icon: Package },
    { id: 'carriers', label: 'Kargo Firmaları', icon: Truck },
    { id: 'rates', label: 'Ücret Tarifeleri', icon: MapPin },
    { id: 'reports', label: 'Teslimat Raporu', icon: BarChart3 },
];

export const ShippingPage = () => {
    const [activeTab, setActiveTab] = useState<Tab>('shipments');

    return (
        <div className="space-y-6 min-w-0">
            <PageHeader
                title="Kargo & Lojistik"
                subtitle="Kargo firmaları, gönderiler, ücret tarifeleri ve teslimat takibi."
            />

            <TabStrip
                tabs={TABS}
                value={activeTab}
                onChange={setActiveTab}
                ariaLabel="Kargo yönetim sekmeleri"
            />

            <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-sm min-h-[400px] overflow-hidden min-w-0">
                {activeTab === 'shipments' && <ShipmentTracking />}
                {activeTab === 'carriers' && <CarrierList />}
                {activeTab === 'rates' && <ShippingRates />}
                {activeTab === 'reports' && <DeliveryReport />}
            </div>
        </div>
    );
};
