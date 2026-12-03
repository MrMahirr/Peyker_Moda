import {
  AlertCircle,
  AlertTriangle,
  Package,
  PackageX,
  RefreshCw,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import { formatCurrency } from '@/utils/formatters';
import type {
  InventoryStatsData,
  ProductStockStatus,
} from '../services/products.service';

export type InventoryStockFilter = 'ALL' | ProductStockStatus;

interface InventoryStatsProps {
  stats: InventoryStatsData | null;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  activeStockStatus?: InventoryStockFilter;
  onSelectStockStatus?: (status: InventoryStockFilter) => void;
}

const INITIAL_STATS: InventoryStatsData = {
  totalProducts: 0,
  inStockCount: 0,
  lowStockCount: 0,
  outOfStockCount: 0,
  totalStockUnits: 0,
  totalStockValue: 0,
  threshold: 5,
};

export const InventoryStats = ({
  stats,
  loading = false,
  error = null,
  onRetry,
  activeStockStatus = 'ALL',
  onSelectStockStatus,
}: InventoryStatsProps) => {
  const displayStats = stats ?? INITIAL_STATS;

  const handleCardSelect = (target: InventoryStockFilter) => {
    if (!onSelectStockStatus) return;
    onSelectStockStatus(activeStockStatus === target ? 'ALL' : target);
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[1, 2, 3].map((item) => (
          <div
            key={item}
            className={
              item === 1
                ? 'sm:col-span-2 lg:col-span-1 bg-surface rounded-xl border border-zinc-200/80 p-5 shadow-sm space-y-3 animate-pulse'
                : 'bg-surface rounded-xl border border-zinc-200/80 p-5 shadow-sm space-y-3 animate-pulse'
            }
          >
            <div className="h-3.5 w-28 bg-zinc-200 rounded" />
            <div className="h-8 w-36 bg-zinc-100 rounded" />
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="bg-surface rounded-xl border border-red-200/80 p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
      >
        <div className="flex items-center gap-2.5 text-sm font-medium text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
        {onRetry && (
          <Button
            variant="secondary"
            size="sm"
            icon={<RefreshCw className="w-4 h-4" />}
            onClick={onRetry}
            className="w-full sm:w-auto min-h-11 sm:min-h-9"
          >
            Tekrar Dene
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      <button
        type="button"
        onClick={() => onSelectStockStatus?.('ALL')}
        className={cn(
          'sm:col-span-2 lg:col-span-1 bg-surface rounded-xl border p-5 flex flex-col gap-2 shadow-sm text-left motion-safe:transition-colors',
          activeStockStatus === 'ALL' && onSelectStockStatus
            ? 'border-zinc-900/40 ring-1 ring-zinc-900/10'
            : 'border-zinc-200/80 hover:border-zinc-300',
          onSelectStockStatus && 'cursor-pointer',
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
            Toplam Stok Değeri
          </p>
          <Package className="w-4 h-4 text-zinc-400" aria-hidden="true" />
        </div>
        <p className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 tabular-nums">
          {formatCurrency(displayStats.totalStockValue)}
        </p>
        <p className="text-xs text-zinc-500 tabular-nums">
          {displayStats.totalStockUnits.toLocaleString('tr-TR')} adet stok ·{' '}
          {displayStats.totalProducts.toLocaleString('tr-TR')} ürün
        </p>
      </button>

      <button
        type="button"
        onClick={() => handleCardSelect('LOW_STOCK')}
        className={cn(
          'bg-surface rounded-xl border p-5 flex flex-col gap-2 shadow-sm text-left motion-safe:transition-colors',
          activeStockStatus === 'LOW_STOCK'
            ? 'border-amber-400 ring-1 ring-amber-400/30 bg-amber-50/30'
            : 'border-zinc-200/80 hover:border-zinc-300',
          onSelectStockStatus && 'cursor-pointer',
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
            Kritik Stok
          </p>
          {displayStats.lowStockCount > 0 && <Badge variant="warning">İşlem Gerekli</Badge>}
        </div>
        <div className="flex items-baseline gap-2">
          <p className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 tabular-nums">
            {displayStats.lowStockCount.toLocaleString('tr-TR')}
          </p>
          <AlertTriangle className="w-5 h-5 text-amber-500" aria-hidden="true" />
        </div>
        <p className="text-xs text-zinc-500">
          {displayStats.threshold} adet ve altı toplam stoklu ürünler
        </p>
      </button>

      <button
        type="button"
        onClick={() => handleCardSelect('OUT_OF_STOCK')}
        className={cn(
          'bg-surface rounded-xl border p-5 flex flex-col gap-2 shadow-sm text-left motion-safe:transition-colors',
          activeStockStatus === 'OUT_OF_STOCK'
            ? 'border-red-400 ring-1 ring-red-400/30 bg-red-50/30'
            : 'border-zinc-200/80 hover:border-zinc-300',
          onSelectStockStatus && 'cursor-pointer',
        )}
      >
        <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Tükenenler</p>
        <div className="flex items-baseline gap-2">
          <p className="text-2xl sm:text-3xl font-bold tracking-tight text-red-600 tabular-nums">
            {displayStats.outOfStockCount.toLocaleString('tr-TR')}
          </p>
          <PackageX className="w-5 h-5 text-red-500" aria-hidden="true" />
        </div>
        <p className="text-xs text-zinc-500">Stokta bulunmayan ürünler</p>
      </button>
    </div>
  );
};
