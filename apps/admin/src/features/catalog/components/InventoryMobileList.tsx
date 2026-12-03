import { Edit, MoreVertical, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import { formatCurrency } from '@/utils/formatters';
import type { Product } from '../services/products.service';
import { getProductPrimaryImage } from '../utils/media';

type StockStatus = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';

interface InventoryMobileListProps {
  products: Product[];
  onSelectProduct: (id: string) => void;
}

const FALLBACK_IMAGE = '/peyker-moda-kapak3.png';

const calculateStatus = (stock = 0): StockStatus => {
  if (stock <= 0) return 'OUT_OF_STOCK';
  if (stock <= 5) return 'LOW_STOCK';
  return 'IN_STOCK';
};

const getStockColor = (status: StockStatus) => {
  switch (status) {
    case 'IN_STOCK':
      return 'bg-emerald-500';
    case 'LOW_STOCK':
      return 'bg-amber-500';
    case 'OUT_OF_STOCK':
      return 'bg-red-500';
  }
};

const getStockPercentage = (current: number, max: number) =>
  Math.min(100, Math.max(0, (current / max) * 100));

export const InventoryMobileList = ({
  products,
  onSelectProduct,
}: InventoryMobileListProps) => {
  return (
    <div className="md:hidden divide-y divide-zinc-100">
      {products.map((product) => {
        const stockStatus = calculateStatus(product.totalStock);
        const imageUrl = getProductPrimaryImage(product) || FALLBACK_IMAGE;

        return (
          <div
            key={product.id}
            onClick={() => onSelectProduct(product.id)}
            className="p-4 space-y-3 hover:bg-zinc-50/50 active:bg-zinc-50 cursor-pointer motion-safe:transition-colors"
          >
            <div className="flex items-start gap-3">
              <input
                type="checkbox"
                aria-label={`${product.name} ürününü seç`}
                className="mt-1 rounded border-zinc-300 accent-zinc-900 w-4 h-4 shrink-0"
                onClick={(event) => event.stopPropagation()}
              />

              <img
                src={imageUrl}
                alt={product.name}
                className={cn(
                  'w-12 h-14 shrink-0 rounded-lg object-cover border border-zinc-200/80 bg-zinc-50',
                  stockStatus === 'OUT_OF_STOCK' && 'grayscale opacity-50',
                )}
              />

              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-semibold text-zinc-900 line-clamp-2 leading-snug">
                    {product.name}
                  </span>
                  <Badge
                    variant={
                      stockStatus === 'OUT_OF_STOCK'
                        ? 'error'
                        : stockStatus === 'LOW_STOCK'
                          ? 'warning'
                          : 'success'
                    }
                    className="shrink-0"
                  >
                    {stockStatus === 'OUT_OF_STOCK'
                      ? 'Tükendi'
                      : `${product.totalStock || 0} Adet`}
                  </Badge>
                </div>
                <p className="text-xs text-zinc-400 font-medium mt-0.5 truncate">
                  SKU: {product.sku}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-zinc-100">
              <Badge variant="neutral" className="truncate max-w-[55%]">
                {product.category?.name || 'Kategorisiz'}
              </Badge>
              <span className="text-sm font-bold text-zinc-900 tabular-nums shrink-0">
                {formatCurrency(Number(product.basePrice))}
              </span>
            </div>

            <div className="w-full h-1.5 bg-zinc-100 rounded-full overflow-hidden">
              <div
                className={cn(
                  'h-full rounded-full motion-safe:transition-all motion-safe:duration-300',
                  getStockColor(stockStatus),
                )}
                style={{ width: `${getStockPercentage(product.totalStock || 0, 100)}%` }}
              />
            </div>

            <div
              className="flex items-center justify-end gap-1 pt-1"
              onClick={(event) => event.stopPropagation()}
            >
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`${product.name} ürününü düzenle`}
                className="h-11 w-11 min-h-11 min-w-11 text-zinc-400 hover:text-primary hover:bg-zinc-100"
              >
                <Edit className="w-4 h-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`${product.name} ürününü sil`}
                className="h-11 w-11 min-h-11 min-w-11 text-zinc-400 hover:text-red-500 hover:bg-red-50"
              >
                <Trash2 className="w-4 h-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`${product.name} diğer işlemler`}
                className="h-11 w-11 min-h-11 min-w-11 text-zinc-400 hover:text-zinc-800 hover:bg-zinc-100"
              >
                <MoreVertical className="w-4 h-4" />
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
};
