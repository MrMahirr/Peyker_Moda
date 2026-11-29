import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Package, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { cn } from '@/lib/utils';
import { collectionsService, type Collection } from '../services/collections.service';
import { productsService, type Product } from '../services/products.service';
import { CatalogErrorCard, CatalogLoadingCard } from './CatalogStateCard';

export const CollectionProducts = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [collection, setCollection] = useState<Collection | null>(null);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(Boolean(id));
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!id) return;
    let active = true;

    const loadData = async () => {
      try {
        const [collectionData, productsData] = await Promise.all([
          collectionsService.getById(id),
          productsService.getAll({ limit: 500 }),
        ]);
        if (!active) return;
        setCollection(collectionData);
        setSelected((collectionData.products || []).map((p) => p.id));
        setAllProducts(productsData.data || []);
        setError(null);
      } catch (err) {
        if (!active) return;
        console.error('Collection products fetch error:', err);
        setError('Koleksiyon ürünleri yüklenemedi.');
        toast.error('Ürünler yüklenemedi');
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadData();
    return () => {
      active = false;
    };
  }, [id, reloadKey]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    setReloadKey((prev) => prev + 1);
  };

  const groups = useMemo(() => {
    const term = search.trim().toLowerCase();
    const filtered = term
      ? allProducts.filter((p) => p.name.toLowerCase().includes(term))
      : allProducts;

    const byCategory = new Map<string, { label: string; products: Product[] }>();
    for (const product of filtered) {
      const key = product.category?.id || 'uncategorized';
      const label = product.category?.name || 'Kategorisiz';
      if (!byCategory.has(key)) byCategory.set(key, { label, products: [] });
      byCategory.get(key)!.products.push(product);
    }
    return Array.from(byCategory.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [allProducts, search]);

  const toggleProduct = (productId: string) => {
    setSelected((prev) =>
      prev.includes(productId) ? prev.filter((p) => p !== productId) : [...prev, productId],
    );
  };

  const toggleGroup = (groupProducts: Product[]) => {
    const ids = groupProducts.map((p) => p.id);
    const allSelected = ids.every((pid) => selected.includes(pid));
    setSelected((prev) =>
      allSelected
        ? prev.filter((pid) => !ids.includes(pid))
        : Array.from(new Set([...prev, ...ids])),
    );
  };

  const handleSave = async () => {
    if (!id) return;
    setSaving(true);
    try {
      await collectionsService.setProducts(id, selected);
      toast.success('Koleksiyon ürünleri güncellendi');
      navigate('/catalog/collections');
    } catch (err) {
      console.error('Save products error:', err);
      toast.error('Kaydedilemedi');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <CatalogLoadingCard message="Koleksiyon ürünleri yükleniyor..." />;
  }

  if (error || !collection) {
    return (
      <CatalogErrorCard
        message={error || 'Koleksiyon bulunamadı.'}
        onRetry={error ? handleRetry : undefined}
        secondaryAction={{
          label: 'Koleksiyonlara Dön',
          onClick: () => navigate('/catalog/collections'),
        }}
      />
    );
  }

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-start gap-3">
        <Button
          variant="secondary"
          size="icon"
          className="h-11 w-11 min-h-11 min-w-11 sm:h-10 sm:w-10 sm:min-h-10 sm:min-w-10 shrink-0"
          aria-label="Koleksiyonlara dön"
          onClick={() => navigate('/catalog/collections')}
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-zinc-900 break-words">
            {collection.name} — Ürünleri Yönet
          </h1>
          <p className="text-[13px] font-medium text-zinc-500 mt-1">
            Bu koleksiyonda görünmesini istediğiniz ürünleri seçin.
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="w-full sm:max-w-sm">
          <Input
            icon={<Search className="h-4 w-4 text-zinc-400" />}
            placeholder="Ürün ara..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Badge variant="neutral" className="self-start sm:self-auto px-3 py-1 text-xs tabular-nums">
          {selected.length} ürün seçili
        </Badge>
      </div>

      <div className="space-y-3">
        {groups.length === 0 ? (
          <div className="p-10 sm:p-12 text-center flex flex-col items-center gap-3 bg-surface rounded-xl border border-zinc-200/80 shadow-sm">
            <div className="h-12 w-12 rounded-full bg-zinc-50 border border-zinc-200/80 flex items-center justify-center">
              <Package className="h-6 w-6 text-zinc-400" />
            </div>
            <p className="text-sm font-medium text-zinc-500">
              {search.trim() ? 'Aramanızla eşleşen ürün bulunamadı.' : 'Ürün bulunamadı.'}
            </p>
          </div>
        ) : (
          groups.map((group) => {
            const ids = group.products.map((p) => p.id);
            const selectedCount = ids.filter((pid) => selected.includes(pid)).length;
            const allSelected = selectedCount === ids.length;

            return (
              <div
                key={group.label}
                className="bg-surface rounded-xl border border-zinc-200/80 p-4 shadow-sm"
              >
                <div className="flex items-center justify-between gap-2 pb-2 mb-3 border-b border-zinc-100">
                  <label className="flex items-center gap-2.5 min-h-11 text-sm font-semibold text-zinc-900 cursor-pointer min-w-0">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={() => toggleGroup(group.products)}
                      className="h-4 w-4 rounded border-zinc-300 accent-zinc-900 shrink-0"
                    />
                    <span className="truncate">{group.label}</span>
                  </label>
                  <Badge variant="neutral" className="shrink-0 tabular-nums">
                    {selectedCount}/{ids.length}
                  </Badge>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {group.products.map((product) => {
                    const isChecked = selected.includes(product.id);
                    return (
                      <label
                        key={product.id}
                        className={cn(
                          'flex items-center gap-2.5 min-h-11 px-3 py-2 rounded-lg border text-[13px] cursor-pointer motion-safe:transition-colors',
                          isChecked
                            ? 'border-zinc-300 bg-zinc-50 text-zinc-900 font-medium'
                            : 'border-zinc-200/70 bg-white text-zinc-700 hover:bg-zinc-50/70',
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleProduct(product.id)}
                          className="h-4 w-4 rounded border-zinc-300 accent-zinc-900 shrink-0"
                        />
                        <span className="min-w-0 break-words leading-snug">{product.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="sticky bottom-3 z-10 bg-surface/95 backdrop-blur-sm border border-zinc-200/80 rounded-xl p-3 sm:p-4 shadow-lg flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
        <span className="text-xs sm:text-sm font-medium text-zinc-500 text-center sm:text-left tabular-nums">
          Toplam <span className="font-semibold text-zinc-900">{selected.length}</span> ürün seçili
        </span>
        <div className="flex flex-col-reverse sm:flex-row gap-2 w-full sm:w-auto">
          <Button
            variant="secondary"
            onClick={() => navigate('/catalog/collections')}
            className="w-full sm:w-auto"
          >
            İptal
          </Button>
          <Button
            variant="primary"
            onClick={handleSave}
            loading={saving}
            className="w-full sm:w-auto"
          >
            Kaydet
          </Button>
        </div>
      </div>
    </div>
  );
};
