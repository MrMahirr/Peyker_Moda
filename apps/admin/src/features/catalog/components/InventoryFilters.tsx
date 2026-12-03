import { useState } from 'react';
import { RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { cn } from '@/lib/utils';
import type { Category } from '../services/categories.service';
import type { InventoryStatsData } from '../services/products.service';
import type { InventoryStockFilter } from './InventoryStats';

export type InventorySortOption =
  | 'createdAt:desc'
  | 'name:asc'
  | 'basePrice:asc'
  | 'basePrice:desc';

interface InventoryFiltersProps {
  search: string;
  onSearchChange: (value: string) => void;
  stockStatus: InventoryStockFilter;
  onStockStatusChange: (status: InventoryStockFilter) => void;
  categoryId: string;
  onCategoryChange: (categoryId: string) => void;
  sortOption: InventorySortOption;
  onSortChange: (option: InventorySortOption) => void;
  categories: Category[];
  stats?: InventoryStatsData | null;
  onResetFilters: () => void;
}

const STOCK_FILTER_CHIPS: readonly { id: InventoryStockFilter; label: string }[] = [
  { id: 'ALL', label: 'Tümü' },
  { id: 'IN_STOCK', label: 'Stokta' },
  { id: 'LOW_STOCK', label: 'Düşük Stok' },
  { id: 'OUT_OF_STOCK', label: 'Tükendi' },
];

const SORT_OPTIONS: { value: InventorySortOption; label: string }[] = [
  { value: 'createdAt:desc', label: 'En Yeni' },
  { value: 'name:asc', label: 'Ad (A-Z)' },
  { value: 'basePrice:asc', label: 'Fiyat (Artan)' },
  { value: 'basePrice:desc', label: 'Fiyat (Azalan)' },
];

export const InventoryFilters = ({
  search,
  onSearchChange,
  stockStatus,
  onStockStatusChange,
  categoryId,
  onCategoryChange,
  sortOption,
  onSortChange,
  categories,
  stats,
  onResetFilters,
}: InventoryFiltersProps) => {
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  const hasActiveFilters =
    search.trim().length > 0 ||
    stockStatus !== 'ALL' ||
    categoryId !== '' ||
    sortOption !== 'createdAt:desc';

  const getChipCount = (id: InventoryStockFilter): number | null => {
    if (!stats) return null;
    switch (id) {
      case 'ALL':
        return stats.totalProducts;
      case 'IN_STOCK':
        return stats.inStockCount;
      case 'LOW_STOCK':
        return stats.lowStockCount;
      case 'OUT_OF_STOCK':
        return stats.outOfStockCount;
    }
  };

  const categoryOptions = categories.map((category) => ({
    value: category.id,
    label: category.name,
  }));

  return (
    <div className="bg-surface rounded-xl border border-zinc-200/80 p-3 sm:p-4 shadow-sm">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Search & Mobile Filter Toggle */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
          <div className="flex items-center gap-2 w-full lg:w-72 shrink-0">
            <div className="flex-1 min-w-0">
              <Input
                icon={<Search className="w-4 h-4 text-zinc-400" />}
                placeholder="Ürün adı, SKU veya barkod ara..."
                aria-label="Ürünlerde ara"
                type="text"
                value={search}
                onChange={(event) => onSearchChange(event.target.value)}
              />
            </div>

            <Button
              type="button"
              variant={showMobileFilters ? 'primary' : 'secondary'}
              size="md"
              className="sm:hidden shrink-0 px-3"
              icon={<SlidersHorizontal className="w-4 h-4" />}
              aria-expanded={showMobileFilters}
              aria-controls="inventory-filters-panel"
              onClick={() => setShowMobileFilters((prev) => !prev)}
            >
              Filtreler
            </Button>
          </div>

          {/* Stock Status Filter Chips (collapsible on mobile, always visible on sm+) */}
          <div
            id="inventory-filters-panel"
            className={cn(
              'min-w-0 flex-1',
              showMobileFilters ? 'block' : 'hidden sm:block',
            )}
          >
            <div
              role="group"
              aria-label="Stok durumu filtreleri"
              className="flex items-center gap-2 overflow-x-auto snap-x pb-1 sm:pb-0 -mx-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {STOCK_FILTER_CHIPS.map((chip) => {
                const isActive = stockStatus === chip.id;
                const count = getChipCount(chip.id);
                return (
                  <button
                    key={chip.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => onStockStatusChange(chip.id)}
                    className={cn(
                      'inline-flex shrink-0 snap-start min-h-11 sm:min-h-9 items-center gap-1.5 rounded-lg px-3.5 text-[13px] font-medium border whitespace-nowrap shadow-sm motion-safe:transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 cursor-pointer',
                      isActive
                        ? 'bg-zinc-900 text-white border-zinc-900'
                        : 'bg-white text-zinc-600 hover:bg-zinc-50 border-zinc-200/80',
                    )}
                  >
                    <span>{chip.label}</span>
                    {count !== null && (
                      <span
                        className={cn(
                          'text-[11px] font-semibold px-1.5 py-0.5 rounded-md tabular-nums',
                          isActive
                            ? 'bg-white/15 text-white'
                            : 'bg-zinc-100 text-zinc-600',
                        )}
                      >
                        {count.toLocaleString('tr-TR')}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Category & Sort Controls */}
        <div
          className={cn(
            'flex-col sm:flex-row sm:items-center sm:justify-end gap-2 pt-2 border-t border-zinc-100 sm:pt-0 sm:border-t-0 shrink-0',
            showMobileFilters ? 'flex' : 'hidden sm:flex',
          )}
        >
          <div className="w-full sm:w-44">
            <Select
              aria-label="Kategori filtresi"
              placeholder="Tüm Kategoriler"
              placeholderSelectable
              options={categoryOptions}
              value={categoryId}
              onChange={(event) => onCategoryChange(event.target.value)}
            />
          </div>

          <div className="w-full sm:w-40">
            <Select
              aria-label="Sıralama"
              options={SORT_OPTIONS}
              value={sortOption}
              onChange={(event) =>
                onSortChange(event.target.value as InventorySortOption)
              }
            />
          </div>

          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              icon={<RotateCcw className="w-3.5 h-3.5" />}
              onClick={onResetFilters}
              className="w-full sm:w-auto min-h-11 sm:min-h-9 text-zinc-600"
            >
              Temizle
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};
