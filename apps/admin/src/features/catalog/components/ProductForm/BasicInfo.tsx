import { useEffect, useState } from 'react';
import { Controller, type UseFormReturn } from 'react-hook-form';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import type { ProductFormData, ProductFormInput } from '../../schemas/product.schema';
import { categoriesService } from '../../services/categories.service';
import { StockAdjuster } from './StockAdjuster';

interface BasicInfoProps {
  form: UseFormReturn<ProductFormInput, unknown, ProductFormData>;
}

export const BasicInfo = ({ form }: BasicInfoProps) => {
  const {
    register,
    control,
    watch,
    setValue,
    formState: { errors },
  } = form;
  const [categories, setCategories] = useState<{ label: string; value: string }[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);

  useEffect(() => {
    let active = true;

    async function fetchCategories() {
      try {
        const data = await categoriesService.getAll();
        if (!active) return;
        setCategories(data.map((c) => ({ label: c.name, value: c.id })));
      } catch (err) {
        if (!active) return;
        console.error('Failed to fetch categories', err);
        toast.error('Kategoriler yüklenemedi');
      } finally {
        if (active) setLoadingCategories(false);
      }
    }

    void fetchCategories();
    return () => {
      active = false;
    };
  }, []);

  const generateSku = () => {
    // Örn: PM-A8B9C2
    const randomStr = Math.random().toString(36).substring(2, 8).toUpperCase();
    setValue('sku', `PM-${randomStr}`, { shouldValidate: true, shouldDirty: true });
  };

  const manageStock = watch('manageStock');
  const hasVariants = watch('hasVariants');

  return (
    <div className="space-y-6">
      <Card
        title="Temel Bilgiler"
        description="Ürünün adı, kategorisi ve temel fiyatlandırma bilgilerini girin."
        padding={false}
        className="p-4 sm:p-6 border-zinc-200/80 shadow-sm"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
          <div className="sm:col-span-2">
            <Input
              label="Ürün Adı"
              placeholder="Örn: Yazlık Çiçekli Elbise"
              error={errors.name?.message as string | undefined}
              {...register('name')}
            />
          </div>

          <div className="sm:col-span-2">
            <Textarea
              label="Ürün Açıklaması"
              placeholder="Ürün detayları, kumaş bilgisi vb."
              rows={4}
              error={errors.description?.message as string | undefined}
              {...register('description')}
            />
          </div>

          <Controller
            name="category"
            control={control}
            render={({ field }) => (
              <Select
                label="Kategori"
                placeholder={loadingCategories ? 'Kategoriler yükleniyor...' : 'Kategori seçin'}
                options={categories}
                disabled={loadingCategories}
                value={field.value ?? ''}
                onChange={field.onChange}
                onBlur={field.onBlur}
                name={field.name}
                ref={field.ref}
                className={!field.value ? 'text-zinc-400' : undefined}
                error={errors.category?.message as string | undefined}
              />
            )}
          />

          <Input
            label="Ürün Kodu (SKU)"
            placeholder="Örn: ELB-001"
            error={errors.sku?.message as string | undefined}
            {...register('sku')}
            suffix={
              <button
                type="button"
                onClick={generateSku}
                aria-label="Otomatik SKU oluştur"
                title="Otomatik SKU Oluştur"
                className="size-11 sm:size-10 inline-flex items-center justify-center text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 rounded-md motion-safe:transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            }
          />

          <Input
            label="Satış Fiyatı (TL)"
            type="number"
            step="0.01"
            placeholder="0.00"
            error={errors.price?.message as string | undefined}
            {...register('price')}
          />

          <Input
            label="Alış Fiyatı (Maliyet)"
            type="number"
            step="0.01"
            placeholder="0.00"
            error={errors.costPrice?.message as string | undefined}
            {...register('costPrice')}
          />
        </div>
      </Card>

      <Card
        title="Stok Ayarları"
        description="Stok takibi ve renk/beden varyant durumunu belirleyin."
        padding={false}
        className="p-4 sm:p-6 border-zinc-200/80 shadow-sm"
      >
        <div className="space-y-3">
          <label
            htmlFor="manageStock"
            className="flex items-center gap-3 min-h-11 px-3 py-2 rounded-lg border border-zinc-200/80 bg-zinc-50/40 hover:bg-zinc-50 cursor-pointer motion-safe:transition-colors"
          >
            <input
              type="checkbox"
              id="manageStock"
              className="h-4 w-4 rounded border-zinc-300 text-zinc-900 accent-zinc-900 focus:ring-primary/30 shrink-0"
              {...register('manageStock')}
            />
            <span className="text-sm font-medium text-zinc-700">
              Bu ürün için stok takibi yap
            </span>
          </label>

          <label
            htmlFor="hasVariants"
            className="flex items-center gap-3 min-h-11 px-3 py-2 rounded-lg border border-zinc-200/80 bg-zinc-50/40 hover:bg-zinc-50 cursor-pointer motion-safe:transition-colors"
          >
            <input
              type="checkbox"
              id="hasVariants"
              className="h-4 w-4 rounded border-zinc-300 text-zinc-900 accent-zinc-900 focus:ring-primary/30 shrink-0"
              {...register('hasVariants')}
            />
            <span className="text-sm font-medium text-zinc-700">
              Bu ürünün renk/beden gibi varyantları var
            </span>
          </label>

          {manageStock && !hasVariants && (
            <div className="pt-4 mt-4 border-t border-zinc-100">
              <Controller
                name="stock"
                control={control}
                render={({ field }) => (
                  <StockAdjuster
                    value={Number(field.value) || 0}
                    onChange={field.onChange}
                  />
                )}
              />
              {errors.stock?.message && (
                <p className="text-xs text-red-600 mt-1.5">{errors.stock.message as string}</p>
              )}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
};
