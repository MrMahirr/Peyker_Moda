import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { isAxiosError } from 'axios';
import type { ColumnDef } from '@tanstack/react-table';
import { Edit, Eye, ImageIcon, Plus, Trash } from 'lucide-react';
import { toast } from 'sonner';
import { DataGrid } from '@/components/shared/DataGrid';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/utils/formatters';
import { showDeleteConfirm } from '@/utils/swal';
import { productsService, type Product } from '../services/products.service';
import { getProductPrimaryImage } from '../utils/media';
import { CatalogErrorCard, CatalogLoadingCard } from './CatalogStateCard';
import { ProductMobileCard } from './ProductMobileCard';

export const ProductList = () => {
  const navigate = useNavigate();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    const loadProducts = async () => {
      try {
        const response = await productsService.getAll({ limit: 50 });
        if (!active) return;
        setProducts(response.data || []);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError('Ürünler yüklenirken bir sorun oluştu.');
        console.error('Products fetch error:', err);
        toast.error('Ürünler yüklenirken bir hata oluştu');
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadProducts();
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    setReloadKey((prev) => prev + 1);
  };

  const handleDelete = async (id: string) => {
    const result = await showDeleteConfirm(
      'Bu ürünü silmek istediğinize emin misiniz?',
      'Bu işlem geri alınamaz.',
    );
    if (!result.isConfirmed) return;

    try {
      await productsService.delete(id);
      setProducts((prev) => prev.filter((p) => p.id !== id));
      toast.success('Ürün başarıyla silindi');
    } catch (err) {
      console.error('Delete error:', err);
      let message = 'Ürün silinirken bir hata oluştu';
      if (isAxiosError<{ message?: string | string[] }>(err)) {
        const apiMessage = err.response?.data?.message;
        if (Array.isArray(apiMessage) && apiMessage.length > 0) {
          message = apiMessage.join(', ');
        } else if (typeof apiMessage === 'string' && apiMessage.trim()) {
          message = apiMessage;
        }
      }
      toast.error(message);
    }
  };

  const togglePublish = async (id: string, isActive: boolean) => {
    setUpdatingId(id);
    try {
      const updated = await productsService.update(id, { isActive: !isActive });
      setProducts((prev) => prev.map((p) => (p.id === id ? { ...p, ...updated } : p)));
      toast.success('Ürün durumu güncellendi');
    } catch (err) {
      console.error('Publish toggle error:', err);
      toast.error('Durum güncellenirken hata oluştu');
    } finally {
      setUpdatingId(null);
    }
  };

  const columns: ColumnDef<Product>[] = [
    {
      id: 'coverImage',
      header: 'Görsel',
      cell: ({ row }) => {
        const imageUrl = getProductPrimaryImage(row.original);
        return (
          <div className="h-[52px] w-[42px] shrink-0 rounded-md overflow-hidden bg-zinc-50 border border-zinc-200/80 flex items-center justify-center">
            {imageUrl ? (
              <img src={imageUrl} alt={row.original.name} className="h-full w-full object-cover" />
            ) : (
              <ImageIcon className="h-4 w-4 text-zinc-300" aria-hidden="true" />
            )}
          </div>
        );
      },
    },
    {
      accessorKey: 'name',
      header: 'Ürün Adı',
      cell: ({ row }) => (
        <div className="flex flex-col min-w-0">
          <span className="text-sm font-semibold text-zinc-900 line-clamp-1">
            {row.getValue('name')}
          </span>
          <span className="text-[11px] text-zinc-400 font-medium">SKU: {row.original.sku}</span>
        </div>
      ),
    },
    {
      accessorKey: 'category',
      header: 'Kategori',
      meta: { hideBelow: 'lg' },
      cell: ({ row }) => (
        <Badge variant="neutral">{row.original.category?.name || 'Kategorisiz'}</Badge>
      ),
    },
    {
      accessorKey: 'basePrice',
      header: 'Fiyat',
      cell: ({ row }) => {
        const { basePrice, salePrice } = row.original;
        const hasSalePrice = Number(salePrice) > 0;
        return (
          <div className="flex flex-col tabular-nums">
            <span className="text-[13px] font-semibold text-zinc-900">
              {formatCurrency(hasSalePrice ? salePrice! : basePrice)}
            </span>
            {hasSalePrice && (
              <span className="text-[11px] text-zinc-400 line-through font-medium">
                {formatCurrency(basePrice)}
              </span>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: 'totalStock',
      header: 'Stok',
      meta: { hideBelow: 'md' },
      cell: ({ row }) => {
        const stock = row.original.totalStock || 0;
        return (
          <span
            className={
              stock < 10
                ? 'text-[13px] font-bold text-red-600 tabular-nums'
                : 'text-[13px] font-semibold text-zinc-700 tabular-nums'
            }
          >
            {stock} Adet
          </span>
        );
      },
    },
    {
      accessorKey: 'isActive',
      header: 'Durum',
      meta: { hideBelow: 'lg' },
      cell: ({ row }) => (
        <Badge variant={row.original.isActive ? 'success' : 'neutral'} dot>
          {row.original.isActive ? 'Yayında' : 'Taslak'}
        </Badge>
      ),
    },
    {
      id: 'publish',
      header: 'Yayın',
      meta: { hideBelow: 'lg' },
      cell: ({ row }) => {
        const { id, isActive } = row.original;
        const isUpdating = updatingId === id;
        return (
          <Button
            variant={isActive ? 'secondary' : 'primary'}
            size="sm"
            className={
              isActive
                ? 'text-amber-700 border-amber-200/60 bg-amber-50 hover:bg-amber-100 whitespace-nowrap'
                : 'whitespace-nowrap'
            }
            onClick={(event) => {
              event.stopPropagation();
              void togglePublish(id, isActive);
            }}
            disabled={isUpdating}
          >
            {isUpdating ? 'İşleniyor...' : isActive ? 'Yayından Al' : 'Yayınla'}
          </Button>
        );
      },
    },
    {
      id: 'actions',
      header: '',
      cell: ({ row }) => (
        <div className="flex justify-end gap-1" onClick={(event) => event.stopPropagation()}>
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 min-h-9 min-w-9 text-zinc-400 hover:text-primary hover:bg-zinc-100"
            aria-label={`${row.original.name} ürününü görüntüle`}
            onClick={() => navigate(`/catalog/${row.original.id}`)}
          >
            <Eye className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 min-h-9 min-w-9 text-zinc-400 hover:text-amber-600 hover:bg-amber-50"
            aria-label={`${row.original.name} ürününü düzenle`}
            onClick={() => navigate(`/catalog/${row.original.id}/edit`)}
          >
            <Edit className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 min-h-9 min-w-9 text-zinc-400 hover:text-red-600 hover:bg-red-50"
            aria-label={`${row.original.name} ürününü sil`}
            onClick={() => void handleDelete(row.original.id)}
          >
            <Trash className="h-4 w-4" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ürün Kataloğu"
        subtitle="Tüm ürünlerinizi buradan görüntüleyip yönetebilirsiniz."
        actions={
          <Button
            variant="primary"
            icon={<Plus className="w-4 h-4" />}
            onClick={() => navigate('/catalog/new')}
          >
            Yeni Ürün
          </Button>
        }
      />

      {loading ? (
        <CatalogLoadingCard message="Ürünler yükleniyor..." />
      ) : error ? (
        <CatalogErrorCard
          message={error}
          description="Bağlantınızı kontrol edip tekrar deneyebilirsiniz."
          onRetry={handleRetry}
        />
      ) : (
        <div className="bg-surface rounded-xl border border-zinc-200/80 p-4 sm:p-5 shadow-sm">
          <DataGrid
            columns={columns}
            data={products}
            searchKey="name"
            onRowClick={(row) => navigate(`/catalog/${row.id}`)}
            renderMobileCard={(product) => (
              <ProductMobileCard
                product={product}
                isUpdating={updatingId === product.id}
                onView={(productId) => navigate(`/catalog/${productId}`)}
                onEdit={(productId) => navigate(`/catalog/${productId}/edit`)}
                onDelete={(productId) => void handleDelete(productId)}
                onTogglePublish={(productId, isActive) => void togglePublish(productId, isActive)}
              />
            )}
          />
        </div>
      )}
    </div>
  );
};
