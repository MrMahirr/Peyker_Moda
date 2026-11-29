import { SupplierList } from './components/SupplierList';
import { PageHeader } from '@/components/shared/PageHeader';

export const SuppliersPage = () => {
    return (
        <div className="space-y-6 min-w-0">
            <PageHeader
                title="Tedarikçi Yönetimi"
                subtitle="Ürün tedarik ettiğiniz firmaları, yetkilileri ve iletişim bilgilerini yönetin."
            />

            <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-sm min-h-[400px] min-w-0">
                <SupplierList />
            </div>
        </div>
    );
};
