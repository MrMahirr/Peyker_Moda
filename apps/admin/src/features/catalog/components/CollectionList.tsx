import type React from 'react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { isAxiosError } from 'axios';
import { Edit, Layers, ListChecks, Plus, Trash } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { showDeleteConfirm } from '@/utils/swal';
import {
  collectionsService,
  type Collection,
  type CreateCollectionDto,
} from '../services/collections.service';
import { CatalogErrorCard, CatalogLoadingCard } from './CatalogStateCard';
import { CollectionFormModal, type CollectionFormValues } from './CollectionFormModal';

const EMPTY_FORM: CollectionFormValues = {
  name: '',
  description: '',
  imageUrl: '',
  isActive: true,
};

export const CollectionList = () => {
  const navigate = useNavigate();
  const [collections, setCollections] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingCollection, setEditingCollection] = useState<Collection | null>(null);
  const [formData, setFormData] = useState<CollectionFormValues>(EMPTY_FORM);

  useEffect(() => {
    let active = true;

    const loadCollections = async () => {
      try {
        const data = await collectionsService.getAll();
        if (!active) return;
        setCollections(data || []);
        setError(null);
      } catch (err) {
        if (!active) return;
        console.error('Collections fetch error:', err);
        setError('Koleksiyonlar yüklenemedi.');
        toast.error('Koleksiyonlar yüklenemedi');
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadCollections();
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const triggerReload = () => setReloadKey((prev) => prev + 1);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    triggerReload();
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingCollection(null);
    setFormData(EMPTY_FORM);
  };

  const openCreateForm = () => {
    setEditingCollection(null);
    setFormData(EMPTY_FORM);
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: CreateCollectionDto = {
        name: formData.name,
        description: formData.description || undefined,
        imageUrl: formData.imageUrl || undefined,
        isActive: formData.isActive,
      };

      if (editingCollection) {
        await collectionsService.update(editingCollection.id, payload);
        toast.success('Koleksiyon güncellendi');
      } else {
        await collectionsService.create(payload);
        toast.success('Koleksiyon oluşturuldu');
      }
      closeForm();
      triggerReload();
    } catch (err) {
      console.error('Collection save error:', err);
      let message = 'İşlem başarısız';
      if (isAxiosError<{ message?: string | string[] }>(err)) {
        const apiMessage = err.response?.data?.message;
        if (Array.isArray(apiMessage) && apiMessage.length > 0) {
          message = apiMessage[0];
        } else if (typeof apiMessage === 'string' && apiMessage.trim()) {
          message = apiMessage;
        }
      }
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (collection: Collection) => {
    setEditingCollection(collection);
    setFormData({
      name: collection.name,
      description: collection.description || '',
      imageUrl: collection.imageUrl || '',
      isActive: collection.isActive,
    });
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    const result = await showDeleteConfirm(
      'Koleksiyonu Sil?',
      'Koleksiyonu silmek istediğinize emin misiniz? Koleksiyondaki ürünler etkilenmez.',
    );
    if (result.isConfirmed) {
      try {
        await collectionsService.delete(id);
        toast.success('Koleksiyon silindi');
        triggerReload();
      } catch (err) {
        console.error('Delete error:', err);
        let message = 'Koleksiyon silinemedi';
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
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Koleksiyonlar"
        subtitle="Kendi URL'i ve ürünleri olan koleksiyonlar oluşturun."
        actions={
          <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={openCreateForm}>
            Yeni Koleksiyon
          </Button>
        }
      />

      {loading ? (
        <CatalogLoadingCard message="Koleksiyonlar yükleniyor..." />
      ) : error ? (
        <CatalogErrorCard message={error} onRetry={handleRetry} />
      ) : (
        <div className="bg-surface rounded-xl border border-zinc-200/80 overflow-hidden shadow-sm divide-y divide-zinc-100">
          {collections.length === 0 ? (
            <div className="p-10 sm:p-12 text-center flex flex-col items-center gap-3">
              <div className="h-12 w-12 rounded-full bg-zinc-50 border border-zinc-200/80 flex items-center justify-center">
                <Layers className="h-6 w-6 text-zinc-400" />
              </div>
              <div>
                <p className="text-sm font-semibold text-zinc-800">Henüz koleksiyon bulunmuyor.</p>
                <p className="text-xs text-zinc-500 mt-1">
                  Vitrin ve kampanya sayfaları için ilk koleksiyonunuzu oluşturun.
                </p>
              </div>
              <Button
                variant="primary"
                size="sm"
                icon={<Plus className="h-4 w-4" />}
                onClick={openCreateForm}
              >
                Yeni Koleksiyon Oluştur
              </Button>
            </div>
          ) : (
            collections.map((collection) => (
              <div
                key={collection.id}
                className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between p-4 hover:bg-zinc-50/60 motion-safe:transition-colors group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {collection.imageUrl ? (
                    <img
                      src={collection.imageUrl}
                      alt={collection.name}
                      className="h-11 w-11 shrink-0 rounded-lg object-cover border border-zinc-200/80"
                    />
                  ) : (
                    <div className="h-11 w-11 shrink-0 rounded-lg bg-zinc-100 flex items-center justify-center border border-zinc-200/60">
                      <Layers className="h-5 w-5 text-zinc-400" aria-hidden="true" />
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-zinc-900 truncate">
                        {collection.name}
                      </span>
                      <Badge variant={collection.isActive ? 'success' : 'neutral'} dot>
                        {collection.isActive ? 'Aktif' : 'Pasif'}
                      </Badge>
                    </div>
                    <p className="text-xs text-zinc-400 mt-0.5 truncate">
                      /koleksiyonlar/{collection.slug} · {collection._count?.products || 0} ürün
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 pt-2 border-t border-zinc-100 sm:pt-0 sm:border-t-0 shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 motion-safe:transition-opacity">
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<ListChecks className="h-4 w-4" />}
                    className="flex-1 sm:flex-none min-h-11 sm:min-h-9"
                    onClick={() => navigate(`/catalog/collections/${collection.id}/products`)}
                  >
                    Ürünleri Yönet
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-11 w-11 min-h-11 min-w-11 sm:h-9 sm:w-9 sm:min-h-9 sm:min-w-9 text-zinc-400 hover:text-amber-600 hover:bg-amber-50"
                    aria-label={`${collection.name} koleksiyonunu düzenle`}
                    onClick={() => handleEdit(collection)}
                  >
                    <Edit className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-11 w-11 min-h-11 min-w-11 sm:h-9 sm:w-9 sm:min-h-9 sm:min-w-9 text-zinc-400 hover:text-red-600 hover:bg-red-50"
                    aria-label={`${collection.name} koleksiyonunu sil`}
                    onClick={() => void handleDelete(collection.id)}
                  >
                    <Trash className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      <CollectionFormModal
        isOpen={showForm}
        editingSlug={editingCollection?.slug}
        saving={saving}
        values={formData}
        onChange={setFormData}
        onClose={closeForm}
        onSubmit={handleSubmit}
      />
    </div>
  );
};
