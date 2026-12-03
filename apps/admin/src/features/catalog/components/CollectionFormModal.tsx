import type React from 'react';
import { ImageUpload } from '@/components/shared/ImageUpload';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';

export interface CollectionFormValues {
  name: string;
  description: string;
  imageUrl: string;
  isActive: boolean;
}

interface CollectionFormModalProps {
  isOpen: boolean;
  editingSlug?: string;
  saving: boolean;
  values: CollectionFormValues;
  onChange: (next: CollectionFormValues) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const CollectionFormModal = ({
  isOpen,
  editingSlug,
  saving,
  values,
  onChange,
  onClose,
  onSubmit,
}: CollectionFormModalProps) => {
  const isEditing = Boolean(editingSlug);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Koleksiyon Düzenle' : 'Yeni Koleksiyon Oluştur'}
      description="Koleksiyon bilgilerini, kapak görselini ve yayın durumunu ayarlayın."
      size="md"
      footer={
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} className="w-full sm:w-auto">
            İptal
          </Button>
          <Button
            type="submit"
            form="collection-form"
            variant="primary"
            loading={saving}
            className="w-full sm:w-auto"
          >
            {isEditing ? 'Değişiklikleri Kaydet' : 'Oluştur'}
          </Button>
        </div>
      }
    >
      <form id="collection-form" onSubmit={onSubmit} className="space-y-4">
        <div>
          <Input
            label="Koleksiyon Adı"
            placeholder="Örn: Yaz Sezonu"
            value={values.name}
            onChange={(e) => onChange({ ...values, name: e.target.value })}
            required
          />
          <p className="text-[11px] text-zinc-400 mt-1.5">
            Koleksiyonun URL adresi (/koleksiyonlar/...) bu isimden otomatik oluşturulur.
            {editingSlug && (
              <span className="font-medium text-zinc-500">
                {' '}
                Mevcut: /koleksiyonlar/{editingSlug}
              </span>
            )}
          </p>
        </div>

        <Input
          label="Açıklama"
          placeholder="Koleksiyon hakkında kısa bilgi..."
          value={values.description}
          onChange={(e) => onChange({ ...values, description: e.target.value })}
        />

        <div className="space-y-1.5">
          <span className="block text-sm font-medium text-zinc-700">Kapak Görseli</span>
          <ImageUpload
            folder="collections"
            maxFiles={1}
            value={values.imageUrl ? [values.imageUrl] : []}
            onChange={(items: unknown[]) => {
              const first = items[0];
              const url =
                typeof first === 'string'
                  ? first
                  : first && typeof first === 'object' && 'url' in first
                    ? String((first as { url?: unknown }).url || '')
                    : '';
              onChange({ ...values, imageUrl: url });
            }}
          />
        </div>

        <label
          htmlFor="collectionIsActive"
          className="flex items-center gap-3 min-h-11 px-3 py-2 rounded-lg border border-zinc-200/80 bg-zinc-50/40 cursor-pointer"
        >
          <input
            type="checkbox"
            id="collectionIsActive"
            checked={values.isActive}
            onChange={(e) => onChange({ ...values, isActive: e.target.checked })}
            className="h-4 w-4 rounded border-zinc-300 accent-zinc-900 shrink-0"
          />
          <span className="text-sm font-medium text-zinc-700">Aktif</span>
        </label>
      </form>
    </Modal>
  );
};
