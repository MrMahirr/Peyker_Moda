import type React from 'react';
import { useEffect, useState } from 'react';
import { isAxiosError } from 'axios';
import { ChevronRight, Edit, FolderTree, Plus, Trash } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import { showDeleteConfirm } from '@/utils/swal';
import {
  categoriesService,
  type Category,
  type CreateCategoryDto,
} from '../services/categories.service';
import { CatalogErrorCard, CatalogLoadingCard } from './CatalogStateCard';
import { CategoryFormModal, type CategoryFormValues } from './CategoryFormModal';

const DEPTH_PADDING_CLASSES = [
  'pl-4',
  'pl-8 sm:pl-10',
  'pl-12 sm:pl-16',
  'pl-16 sm:pl-20',
] as const;

const EMPTY_FORM: CategoryFormValues = { name: '', description: '', parentId: '' };

export const CategoryList = () => {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [formData, setFormData] = useState<CategoryFormValues>(EMPTY_FORM);

  useEffect(() => {
    let active = true;

    const loadCategories = async () => {
      try {
        const data = await categoriesService.getTree();
        if (!active) return;
        setCategories(data || []);
        setError(null);
      } catch (err) {
        if (!active) return;
        console.error('Categories fetch error:', err);
        setError('Kategoriler yüklenemedi.');
        toast.error('Kategoriler yüklenemedi');
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadCategories();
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
    setEditingCategory(null);
    setFormData(EMPTY_FORM);
  };

  const openCreateForm = () => {
    setEditingCategory(null);
    setFormData(EMPTY_FORM);
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: CreateCategoryDto = {
        name: formData.name,
        description: formData.description,
        ...(formData.parentId ? { parentId: formData.parentId } : {}),
      };

      if (editingCategory) {
        await categoriesService.update(editingCategory.id, payload);
        toast.success('Kategori güncellendi');
      } else {
        await categoriesService.create(payload);
        toast.success('Kategori oluşturuldu');
      }
      closeForm();
      triggerReload();
    } catch (err) {
      console.error('Category save error:', err);
      toast.error('İşlem başarısız');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (category: Category) => {
    setEditingCategory(category);
    setFormData({
      name: category.name,
      description: category.description || '',
      parentId: category.parentId || '',
    });
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    const result = await showDeleteConfirm(
      'Kategoriyi Sil?',
      'Kategoriyi silmek istediğinize emin misiniz? (Eğer alt kategorisi veya ürünü varsa silinemez)',
    );
    if (result.isConfirmed) {
      try {
        await categoriesService.delete(id);
        toast.success('Kategori silindi');
        triggerReload();
      } catch (err) {
        console.error('Delete error:', err);
        let message = 'Kategori silinemedi';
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

  const parentOptions = categories.map((cat) => ({ value: cat.id, label: cat.name }));

  const renderCategory = (category: Category, depth = 0) => {
    const paddingClass =
      DEPTH_PADDING_CLASSES[Math.min(depth, DEPTH_PADDING_CLASSES.length - 1)];

    return (
      <div key={category.id}>
        <div
          className={cn(
            'flex items-center justify-between gap-2 py-3 pr-3 sm:pr-4 hover:bg-zinc-50/60 border-b border-zinc-100 motion-safe:transition-colors group',
            paddingClass,
          )}
        >
          <div className="flex items-center gap-2 min-w-0">
            {category.children && category.children.length > 0 && (
              <ChevronRight className="h-4 w-4 text-zinc-300 shrink-0" aria-hidden="true" />
            )}
            <FolderTree className="h-4 w-4 text-zinc-400 shrink-0" aria-hidden="true" />
            <span className="font-medium text-sm text-zinc-800 truncate">{category.name}</span>
            <Badge variant="neutral" className="shrink-0 tabular-nums">
              {category._count?.products || 0} ürün
            </Badge>
          </div>

          <div className="flex items-center gap-1 shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 motion-safe:transition-opacity">
            <Button
              variant="ghost"
              size="icon"
              className="h-11 w-11 min-h-11 min-w-11 sm:h-9 sm:w-9 sm:min-h-9 sm:min-w-9 text-zinc-400 hover:text-amber-600 hover:bg-amber-50"
              aria-label={`${category.name} kategorisini düzenle`}
              onClick={() => handleEdit(category)}
            >
              <Edit className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-11 w-11 min-h-11 min-w-11 sm:h-9 sm:w-9 sm:min-h-9 sm:min-w-9 text-zinc-400 hover:text-red-600 hover:bg-red-50"
              aria-label={`${category.name} kategorisini sil`}
              onClick={() => void handleDelete(category.id)}
            >
              <Trash className="h-4 w-4" />
            </Button>
          </div>
        </div>
        {category.children?.map((child) => renderCategory(child, depth + 1))}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kategoriler"
        subtitle="Ürün kategorilerini ve hiyerarşisini buradan yönetin."
        actions={
          <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={openCreateForm}>
            Yeni Kategori
          </Button>
        }
      />

      {loading ? (
        <CatalogLoadingCard message="Kategoriler yükleniyor..." />
      ) : error ? (
        <CatalogErrorCard message={error} onRetry={handleRetry} />
      ) : (
        <div className="bg-surface rounded-xl border border-zinc-200/80 overflow-hidden shadow-sm">
          {categories.length === 0 ? (
            <div className="p-10 sm:p-12 text-center flex flex-col items-center gap-3">
              <div className="h-12 w-12 rounded-full bg-zinc-50 border border-zinc-200/80 flex items-center justify-center">
                <FolderTree className="h-6 w-6 text-zinc-400" />
              </div>
              <div>
                <p className="text-sm font-semibold text-zinc-800">Henüz kategori bulunmuyor.</p>
                <p className="text-xs text-zinc-500 mt-1">
                  Ürünlerinizi düzenlemek için ilk kategorinizi oluşturun.
                </p>
              </div>
              <Button
                variant="primary"
                size="sm"
                icon={<Plus className="h-4 w-4" />}
                onClick={openCreateForm}
              >
                Yeni Kategori Oluştur
              </Button>
            </div>
          ) : (
            categories.map((cat) => renderCategory(cat))
          )}
        </div>
      )}

      <CategoryFormModal
        isOpen={showForm}
        isEditing={Boolean(editingCategory)}
        saving={saving}
        values={formData}
        parentOptions={parentOptions}
        onChange={setFormData}
        onClose={closeForm}
        onSubmit={handleSubmit}
      />
    </div>
  );
};
