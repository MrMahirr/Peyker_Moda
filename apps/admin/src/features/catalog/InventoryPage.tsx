import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { Button } from '@/components/ui/Button';
import { InventoryFilters } from './components/InventoryFilters';
import { InventoryStats } from './components/InventoryStats';
import { InventoryTable } from './components/InventoryTable';

export const InventoryPage = () => {
  const navigate = useNavigate();
  const [totalProducts, setTotalProducts] = useState<number | null>(null);

  const subtitle =
    totalProducts !== null
      ? `Stok ve depo yönetimi · Mağazada toplam ${totalProducts.toLocaleString('tr-TR')} ürün mevcut`
      : 'Stok ve depo yönetimi.';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Envanter & Stok"
        subtitle={subtitle}
        actions={
          <Button
            variant="primary"
            icon={<Plus className="w-4 h-4" />}
            onClick={() => navigate('/catalog/new')}
          >
            Yeni Ürün Ekle
          </Button>
        }
      />

      <InventoryStats />
      <InventoryFilters />
      <InventoryTable onTotalChange={setTotalProducts} />
    </div>
  );
};
