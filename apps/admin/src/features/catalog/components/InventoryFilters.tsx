import { useState } from 'react';
import {
  ArrowUpDown,
  CheckSquare,
  ChevronDown,
  Filter,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { cn } from '@/lib/utils';

const FILTER_CHIPS = [
  { id: 'all', label: 'Tüm Ürünler', hasDropdown: false },
  { id: 'dresses', label: 'Elbiseler', hasDropdown: true },
  { id: 'outerwear', label: 'Dış Giyim', hasDropdown: true },
  { id: 'accessories', label: 'Aksesuarlar', hasDropdown: true },
] as const;

export const InventoryFilters = () => {
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  return (
    <div className="bg-surface rounded-xl border border-zinc-200/80 p-3 sm:p-4 shadow-sm">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Search & Mobile Filter Toggle */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
          <div className="flex items-center gap-2 w-full lg:w-72 shrink-0">
            <div className="flex-1 min-w-0">
              <Input
                icon={<Search className="w-4 h-4 text-zinc-400" />}
                placeholder="Ürünlerde ara..."
                aria-label="Ürünlerde ara"
                type="text"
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

          {/* Filter Chips (collapsible on mobile, always visible on sm+) */}
          <div
            id="inventory-filters-panel"
            className={cn(
              'min-w-0 flex-1',
              showMobileFilters ? 'block' : 'hidden sm:block',
            )}
          >
            <div className="flex items-center gap-2 overflow-x-auto snap-x pb-1 sm:pb-0 -mx-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {FILTER_CHIPS.map((chip, index) => {
                const isActive = index === 0;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    className={cn(
                      'inline-flex shrink-0 snap-start min-h-11 sm:min-h-9 items-center gap-1.5 rounded-lg px-3.5 text-[13px] font-medium border whitespace-nowrap shadow-sm motion-safe:transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                      isActive
                        ? 'bg-zinc-900 text-white border-zinc-900'
                        : 'bg-white text-zinc-600 hover:bg-zinc-50 border-zinc-200/80',
                    )}
                  >
                    <span>{chip.label}</span>
                    {chip.hasDropdown && (
                      <ChevronDown className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Toolbar Actions */}
        <div
          className={cn(
            'items-center justify-between sm:justify-end gap-2 pt-2 border-t border-zinc-100 sm:pt-0 sm:border-t-0 shrink-0',
            showMobileFilters ? 'flex' : 'hidden sm:flex',
          )}
        >
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Filtre seçenekleri"
              className="h-11 w-11 min-h-11 min-w-11 sm:h-9 sm:w-9 sm:min-h-9 sm:min-w-9 text-zinc-500 border border-zinc-200/80 sm:border-transparent hover:border-zinc-200"
            >
              <Filter className="w-4 h-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Sırala"
              className="h-11 w-11 min-h-11 min-w-11 sm:h-9 sm:w-9 sm:min-h-9 sm:min-w-9 text-zinc-500 border border-zinc-200/80 sm:border-transparent hover:border-zinc-200"
            >
              <ArrowUpDown className="w-4 h-4" />
            </Button>
          </div>

          <div className="hidden sm:block h-6 w-px bg-zinc-200 mx-1" aria-hidden="true" />

          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="flex-1 sm:flex-none min-h-11 sm:min-h-9"
          >
            <CheckSquare className="w-4 h-4 text-zinc-400" aria-hidden="true" />
            <span>Toplu İşlem</span>
            <ChevronDown className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  );
};
