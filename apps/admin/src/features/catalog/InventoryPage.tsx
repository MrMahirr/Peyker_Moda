import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/PageHeader';
import { Button } from '@/components/ui/Button';
import { useDebounce } from '@/hooks/useDebounce';
import { usePaginatedFilters } from '@/hooks/usePaginatedFilters';
import {
  InventoryFilters,
  type InventorySortOption,
} from './components/InventoryFilters';
import {
  InventoryStats,
  type InventoryStockFilter,
} from './components/InventoryStats';
import { InventoryTable } from './components/InventoryTable';
import { categoriesService, type Category } from './services/categories.service';
import {
  productsService,
  type InventoryStatsData,
} from './services/products.service';

export const InventoryPage = () => {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [stockStatus, setStockStatus] = useState<InventoryStockFilter>('ALL');
  const [categoryId, setCategoryId] = useState('');
  const [sortOption, setSortOption] = useState<InventorySortOption>('createdAt:desc');
  const [categories, setCategories] = useState<Category[]>([]);
  const [stats, setStats] = useState<InventoryStatsData | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [filteredTotal, setFilteredTotal] = useState<number | null>(null);

  const isMountedRef = useRef(true);
  const statsRequestIdRef = useRef(0);

  const filterKey = `${debouncedSearch.trim()}|${stockStatus}|${categoryId}|${sortOption}`;
  const { page, setPage, resetPage } = usePaginatedFilters(filterKey);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadInventoryStats = useCallback(async () => {
    const requestId = ++statsRequestIdRef.current;
    try {
      const data = await productsService.getInventoryStats();
      if (!isMountedRef.current || requestId !== statsRequestIdRef.current) return;
      setStats(data);
      setStatsError(null);
    } catch (err) {
      if (!isMountedRef.current || requestId !== statsRequestIdRef.current) return;
      console.error('Failed to fetch inventory stats', err);
      setStatsError('Envanter istatistikleri yüklenemedi.');
      toast.error('Envanter istatistikleri yüklenemedi');
    } finally {
      if (isMountedRef.current && requestId === statsRequestIdRef.current) {
        setStatsLoading(false);
      }
    }
  }, []);

  const handleRetryStats = useCallback(() => {
    setStatsLoading(true);
    setStatsError(null);
    void loadInventoryStats();
  }, [loadInventoryStats]);

  useEffect(() => {
    void loadInventoryStats();
  }, [loadInventoryStats]);

  useEffect(() => {
    let active = true;
    categoriesService
      .getAll()
      .then((data) => {
        if (active && Array.isArray(data)) {
          setCategories(data);
        }
      })
      .catch((err) => {
        console.error('Failed to fetch categories for inventory filter', err);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleResetFilters = useCallback(() => {
    setSearch('');
    setStockStatus('ALL');
    setCategoryId('');
    setSortOption('createdAt:desc');
    resetPage();
  }, [resetPage]);

  const [sortBy, sortOrder] = sortOption.split(':') as [string, 'asc' | 'desc'];
  const totalProducts = stats?.totalProducts ?? filteredTotal;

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

      <InventoryStats
        stats={stats}
        loading={statsLoading}
        error={statsError}
        onRetry={handleRetryStats}
        activeStockStatus={stockStatus}
        onSelectStockStatus={setStockStatus}
      />

      <InventoryFilters
        search={search}
        onSearchChange={setSearch}
        stockStatus={stockStatus}
        onStockStatusChange={setStockStatus}
        categoryId={categoryId}
        onCategoryChange={setCategoryId}
        sortOption={sortOption}
        onSortChange={setSortOption}
        categories={categories}
        stats={stats}
        onResetFilters={handleResetFilters}
      />

      <InventoryTable
        search={debouncedSearch}
        stockStatus={stockStatus}
        categoryId={categoryId}
        sortBy={sortBy}
        sortOrder={sortOrder}
        page={page}
        onPageChange={setPage}
        onResetFilters={handleResetFilters}
        onTotalChange={setFilteredTotal}
        onStockChange={loadInventoryStats}
      />
    </div>
  );
};
