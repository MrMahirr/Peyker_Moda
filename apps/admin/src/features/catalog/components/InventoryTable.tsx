import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Edit, MoreVertical, Package, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import { formatCurrency } from '@/utils/formatters';
import { productsService, type Product } from '../services/products.service';
import { getProductPrimaryImage } from '../utils/media';
import { CatalogErrorCard, CatalogLoadingCard } from './CatalogStateCard';
import { InventoryMobileList } from './InventoryMobileList';

type StockStatus = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';

interface InventoryTableProps {
  onTotalChange?: (total: number) => void;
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

export const InventoryTable = ({ onTotalChange }: InventoryTableProps) => {
  const navigate = useNavigate();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [total, setTotal] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    const fetchProducts = async () => {
      try {
        const res = await productsService.getAll({ limit: 10 });
        if (!active) return;
        setProducts(res.data);
        setTotal(res.meta.total);
        onTotalChange?.(res.meta.total);
        setError(null);
      } catch (err) {
        if (!active) return;
        console.error('Failed to fetch products', err);
        setError('Envanter tablosu yüklenemedi.');
        toast.error('Envanter tablosu yüklenemedi');
      } finally {
        if (active) setLoading(false);
      }
    };

    void fetchProducts();
    return () => {
      active = false;
    };
  }, [onTotalChange, reloadKey]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    setReloadKey((prev) => prev + 1);
  };

  if (loading) {
    return <CatalogLoadingCard message="Envanter yükleniyor..." />;
  }

  if (error) {
    return <CatalogErrorCard message={error} onRetry={handleRetry} />;
  }

  if (products.length === 0) {
    return (
      <div className="bg-surface rounded-xl border border-zinc-200/80 shadow-sm p-10 sm:p-12 flex flex-col items-center justify-center text-center gap-3">
        <div className="h-12 w-12 rounded-full bg-zinc-50 border border-zinc-200/80 flex items-center justify-center">
          <Package className="w-6 h-6 text-zinc-400" />
        </div>
        <p className="text-sm font-medium text-zinc-500">Henüz ürün bulunmuyor.</p>
      </div>
    );
  }

  return (
    <div className="bg-surface rounded-xl border border-zinc-200/80 shadow-sm overflow-hidden flex flex-col">
      <InventoryMobileList
        products={products}
        onSelectProduct={(productId) => navigate(`/catalog/${productId}`)}
      />

      {/* Desktop Table View */}
      <div className="hidden md:block overflow-x-auto">
        <table className="min-w-full w-full text-left border-collapse">
          <thead className="bg-zinc-50/70 border-b border-zinc-200/80">
            <tr>
              <th className="p-4 w-12 pl-6">
                <input
                  type="checkbox"
                  aria-label="Tüm ürünleri seç"
                  className="rounded border-zinc-300 accent-zinc-900 w-4 h-4 cursor-pointer"
                />
              </th>
              <th className="p-4 text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">
                Ürün
              </th>
              <th className="hidden lg:table-cell p-4 text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">
                Kategori
              </th>
              <th className="p-4 text-[11px] font-semibold text-zinc-500 uppercase tracking-wider text-center">
                Stok Durumu
              </th>
              <th className="p-4 text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">
                Fiyat
              </th>
              <th className="p-4 text-[11px] font-semibold text-zinc-500 uppercase tracking-wider text-right pr-6">
                İşlemler
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {products.map((product) => {
              const stockStatus = calculateStatus(product.totalStock);
              const imageUrl = getProductPrimaryImage(product) || FALLBACK_IMAGE;

              return (
                <tr
                  key={product.id}
                  className="hover:bg-zinc-50/60 motion-safe:transition-colors group cursor-pointer"
                  onClick={() => navigate(`/catalog/${product.id}`)}
                >
                  <td className="p-4 pl-6">
                    <input
                      type="checkbox"
                      aria-label={`${product.name} ürününü seç`}
                      className="rounded border-zinc-300 accent-zinc-900 w-4 h-4 cursor-pointer"
                      onClick={(event) => event.stopPropagation()}
                    />
                  </td>
                  <td className="p-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={imageUrl}
                        alt={product.name}
                        className={cn(
                          'w-[42px] h-[52px] shrink-0 rounded-md object-cover border border-zinc-200/80 bg-zinc-50',
                          stockStatus === 'OUT_OF_STOCK' && 'grayscale opacity-50',
                        )}
                      />
                      <div className="flex flex-col min-w-0">
                        <span className="text-sm font-semibold text-zinc-900 line-clamp-1">
                          {product.name}
                        </span>
                        <span className="text-[11px] text-zinc-400 font-medium">
                          SKU: {product.sku}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td className="hidden lg:table-cell p-4">
                    <Badge variant="neutral">{product.category?.name || 'Kategorisiz'}</Badge>
                  </td>
                  <td className="p-4">
                    <div className="flex flex-col items-center gap-1.5 w-24 mx-auto">
                      {stockStatus === 'OUT_OF_STOCK' ? (
                        <span className="text-[10px] font-bold text-red-600 uppercase tracking-wider">
                          Tükendi
                        </span>
                      ) : (
                        <span
                          className={cn(
                            'text-[13px] font-bold tabular-nums',
                            stockStatus === 'LOW_STOCK' ? 'text-amber-600' : 'text-zinc-700',
                          )}
                        >
                          {product.totalStock || 0} Adet
                        </span>
                      )}
                      <div className="w-full h-1.5 bg-zinc-100 rounded-full overflow-hidden shrink-0">
                        <div
                          className={cn(
                            'h-full rounded-full motion-safe:transition-all motion-safe:duration-300',
                            getStockColor(stockStatus),
                          )}
                          style={{
                            width: `${getStockPercentage(product.totalStock || 0, 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  </td>
                  <td className="p-4 text-[13px] font-semibold text-zinc-900 tabular-nums whitespace-nowrap">
                    {formatCurrency(Number(product.basePrice))}
                  </td>
                  <td className="p-4 pr-6 text-right">
                    <div
                      className="flex items-center justify-end gap-1 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 focus-within:opacity-100 motion-safe:transition-opacity"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`${product.name} ürününü düzenle`}
                        className="h-9 w-9 min-h-9 min-w-9 text-zinc-400 hover:text-primary hover:bg-zinc-100"
                      >
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`${product.name} ürününü sil`}
                        className="h-9 w-9 min-h-9 min-w-9 text-zinc-400 hover:text-red-500 hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`${product.name} diğer işlemler`}
                        className="h-9 w-9 min-h-9 min-w-9 text-zinc-400 hover:text-zinc-800 hover:bg-zinc-100"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 sm:px-6 border-t border-zinc-100 bg-surface text-sm">
        <p className="text-zinc-500 tabular-nums">
          <span className="font-semibold text-zinc-900">1-{products.length}</span> /{' '}
          <span className="font-semibold text-zinc-900">{total}</span> ürün gösteriliyor
        </p>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="flex-1 sm:flex-none min-h-11 sm:min-h-9"
            disabled
          >
            Önceki
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="flex-1 sm:flex-none min-h-11 sm:min-h-9"
          >
            Sonraki
          </Button>
        </div>
      </div>
    </div>
  );
};
