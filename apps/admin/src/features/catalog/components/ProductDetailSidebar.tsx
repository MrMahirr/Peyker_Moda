import { formatDate } from '@/utils/date';
import { Card, CardHeader } from '@/components/ui/Card';
import { formatCurrency } from '@/utils/formatters';
import type { Product } from '../services/products.service';

interface ProductDetailSidebarProps {
  product: Product;
  basePrice: number;
  salePrice: number | null;
  currency: string;
  totalStock: number;
  variantCount: number;
}

const formatPrice = (value: number, currency = 'TRY') => {
  if (currency === 'TRY') return formatCurrency(value);
  return new Intl.NumberFormat('tr-TR', { style: 'currency', currency }).format(value);
};

export const ProductDetailSidebar = ({
  product,
  basePrice,
  salePrice,
  currency,
  totalStock,
  variantCount,
}: ProductDetailSidebarProps) => (
  <div className="space-y-6 min-w-0">
    <Card padding={false} className="p-4 sm:p-6">
      <CardHeader title="Fiyat ve Stok" />
      <div className="space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div className="text-sm text-zinc-500">Güncel Fiyat</div>
          <div className="text-2xl font-bold text-zinc-900 tabular-nums">
            {formatPrice(salePrice ?? basePrice, currency)}
          </div>
        </div>
        {salePrice && (
          <div className="flex items-center justify-between gap-3 text-sm text-zinc-500">
            <span>Liste Fiyatı</span>
            <span className="line-through tabular-nums">{formatPrice(basePrice, currency)}</span>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-lg border border-zinc-200/80 p-3">
            <div className="text-xs text-zinc-500">Toplam Stok</div>
            <div className="text-lg font-semibold text-zinc-900 tabular-nums mt-0.5">
              {totalStock}
            </div>
          </div>
          <div className="rounded-lg border border-zinc-200/80 p-3">
            <div className="text-xs text-zinc-500">Varyant</div>
            <div className="text-lg font-semibold text-zinc-900 tabular-nums mt-0.5">
              {variantCount}
            </div>
          </div>
        </div>
      </div>
    </Card>

    <Card padding={false} className="p-4 sm:p-6">
      <CardHeader title="Ürün Bilgileri" />
      <dl className="space-y-3 text-sm text-zinc-600">
        <div className="flex items-center justify-between gap-4">
          <dt className="shrink-0 text-zinc-500">SKU</dt>
          <dd className="font-medium text-zinc-900 truncate">{product.sku}</dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="shrink-0 text-zinc-500">Slug</dt>
          <dd className="font-medium text-zinc-900 truncate">{product.slug || '-'}</dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="shrink-0 text-zinc-500">Kategori</dt>
          <dd className="font-medium text-zinc-900 truncate">
            {product.category?.name || 'Kategorisiz'}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="shrink-0 text-zinc-500">Oluşturma</dt>
          <dd className="font-medium text-zinc-900 tabular-nums text-right">
            {product.createdAt ? formatDate(product.createdAt, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-'}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="shrink-0 text-zinc-500">Güncelleme</dt>
          <dd className="font-medium text-zinc-900 tabular-nums text-right">
            {product.updatedAt ? formatDate(product.updatedAt, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-'}
          </dd>
        </div>
      </dl>
    </Card>
  </div>
);
