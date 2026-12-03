import { Edit, Eye, ImageIcon, Trash } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/utils/formatters';
import type { Product } from '../services/products.service';
import { getProductPrimaryImage } from '../utils/media';

interface ProductMobileCardProps {
  product: Product;
  isUpdating: boolean;
  onView: (id: string) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onTogglePublish: (id: string, isActive: boolean) => void;
}

export const ProductMobileCard = ({
  product,
  isUpdating,
  onView,
  onEdit,
  onDelete,
  onTogglePublish,
}: ProductMobileCardProps) => {
  const imageUrl = getProductPrimaryImage(product);
  const stock = product.totalStock || 0;
  const displayPrice = product.salePrice || product.basePrice;

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-3">
        <div className="h-14 w-12 shrink-0 rounded-lg overflow-hidden bg-zinc-50 border border-zinc-200/80 flex items-center justify-center">
          {imageUrl ? (
            <img src={imageUrl} alt={product.name} className="h-full w-full object-cover" />
          ) : (
            <ImageIcon className="h-4 w-4 text-zinc-300" aria-hidden="true" />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-sm font-semibold text-zinc-900 line-clamp-2 leading-snug">
              {product.name}
            </h3>
            <Badge variant={product.isActive ? 'success' : 'neutral'} dot className="shrink-0">
              {product.isActive ? 'Yayında' : 'Taslak'}
            </Badge>
          </div>
          <p className="text-xs text-zinc-400 font-medium mt-0.5 truncate">SKU: {product.sku}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-100">
        <div className="flex items-center gap-2 min-w-0">
          <Badge variant="neutral" className="max-w-full truncate">
            {product.category?.name || 'Kategorisiz'}
          </Badge>
          <span
            className={
              stock < 10
                ? 'text-xs font-bold text-red-600 tabular-nums'
                : 'text-xs font-semibold text-zinc-600 tabular-nums'
            }
          >
            {stock} Adet
          </span>
        </div>

        <div className="flex items-baseline gap-1.5 tabular-nums">
          <span className="text-sm font-bold text-zinc-900">{formatCurrency(displayPrice)}</span>
          {product.salePrice && (
            <span className="text-xs text-zinc-400 line-through">
              {formatCurrency(product.basePrice)}
            </span>
          )}
        </div>
      </div>

      <div
        className="flex items-center gap-2 pt-2 border-t border-zinc-100"
        onClick={(event) => event.stopPropagation()}
      >
        <Button
          variant={product.isActive ? 'secondary' : 'primary'}
          size="sm"
          className={
            product.isActive
              ? 'flex-1 min-h-11 text-amber-700 border-amber-200/60 bg-amber-50 hover:bg-amber-100'
              : 'flex-1 min-h-11'
          }
          onClick={() => onTogglePublish(product.id, product.isActive)}
          disabled={isUpdating}
        >
          {isUpdating ? 'İşleniyor...' : product.isActive ? 'Yayından Al' : 'Yayınla'}
        </Button>

        <Button
          variant="ghost"
          size="icon"
          className="h-11 w-11 min-h-11 min-w-11 text-zinc-500 hover:text-primary hover:bg-zinc-100"
          aria-label={`${product.name} ürününü görüntüle`}
          onClick={() => onView(product.id)}
        >
          <Eye className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-11 w-11 min-h-11 min-w-11 text-zinc-500 hover:text-amber-600 hover:bg-amber-50"
          aria-label={`${product.name} ürününü düzenle`}
          onClick={() => onEdit(product.id)}
        >
          <Edit className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-11 w-11 min-h-11 min-w-11 text-zinc-500 hover:text-red-600 hover:bg-red-50"
          aria-label={`${product.name} ürününü sil`}
          onClick={() => onDelete(product.id)}
        >
          <Trash className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
};
