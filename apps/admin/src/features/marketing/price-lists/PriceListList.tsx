import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Plus, Search, Tag } from 'lucide-react';
import type { PriceList } from '../services/price-lists.service';
import { statusFilterOptions } from './priceList.constants';
import { PriceListItemCard } from './PriceListItemCard';

interface PriceListListProps {
    priceLists: PriceList[];
    onCreateClick: () => void;
    onToggleActive: (priceList: PriceList) => void;
    onEdit: (priceList: PriceList) => void;
    onDelete: (id: string) => void;
}

export const PriceListList = ({
    priceLists,
    onCreateClick,
    onToggleActive,
    onEdit,
    onDelete,
}: PriceListListProps) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('ALL');

    const filteredLists = useMemo(() => {
        const query = searchTerm.trim().toLowerCase();
        return priceLists.filter((list) => {
            if (statusFilter !== 'ALL' && list.effectiveStatus !== statusFilter) {
                return false;
            }
            if (!query) {
                return true;
            }
            return (
                list.name.toLowerCase().includes(query) ||
                (list.targetName?.toLowerCase().includes(query) ?? false) ||
                (list.customerGroupName?.toLowerCase().includes(query) ?? false) ||
                (list.description?.toLowerCase().includes(query) ?? false)
            );
        });
    }, [priceLists, searchTerm, statusFilter]);

    if (priceLists.length === 0) {
        return (
            <div className="rounded-2xl border border-zinc-200/80 bg-white px-6 py-14 text-center shadow-sm">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-zinc-100 text-zinc-400">
                    <Tag className="h-6 w-6" />
                </div>
                <p className="text-base font-semibold text-zinc-800">
                    Henüz fiyat listesi oluşturulmamış
                </p>
                <p className="mt-1 text-sm text-zinc-500">
                    Müşteri gruplarına, kategorilere veya ürünlere özel fiyat kuralları tanımlayın.
                </p>
                <Button
                    variant="primary"
                    className="mt-5 w-full sm:w-auto"
                    icon={<Plus className="h-4 w-4" />}
                    onClick={onCreateClick}
                >
                    İlk Listeyi Oluştur
                </Button>
            </div>
        );
    }

    return (
        <div className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-3 rounded-xl border border-zinc-200/80 bg-white p-3 shadow-sm">
                <div className="flex-1 min-w-0">
                    <Input
                        icon={<Search className="h-4 w-4 text-zinc-400" />}
                        placeholder="Liste adı, hedef veya müşteri grubu ara..."
                        value={searchTerm}
                        onChange={(event) => setSearchTerm(event.target.value)}
                        aria-label="Fiyat listesi ara"
                    />
                </div>
                <div className="w-full sm:w-48 shrink-0">
                    <Select
                        value={statusFilter}
                        onChange={(event) => setStatusFilter(event.target.value)}
                        options={statusFilterOptions}
                        aria-label="Duruma göre filtrele"
                    />
                </div>
            </div>

            {filteredLists.length === 0 ? (
                <div className="rounded-2xl border border-zinc-200/80 bg-white px-6 py-12 text-center shadow-sm">
                    <p className="text-sm font-medium text-zinc-600">
                        Filtrelerle eşleşen fiyat listesi bulunamadı.
                    </p>
                    <Button
                        variant="secondary"
                        size="sm"
                        className="mt-3"
                        onClick={() => {
                            setSearchTerm('');
                            setStatusFilter('ALL');
                        }}
                    >
                        Filtreleri Temizle
                    </Button>
                </div>
            ) : (
                <div className="space-y-3">
                    {filteredLists.map((priceList) => (
                        <PriceListItemCard
                            key={priceList.id}
                            priceList={priceList}
                            onToggleActive={onToggleActive}
                            onEdit={onEdit}
                            onDelete={onDelete}
                        />
                    ))}
                </div>
            )}
        </div>
    );
};
