import type React from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';

export interface CategoryFormValues {
  name: string;
  description: string;
  parentId: string;
}

interface CategoryFormModalProps {
  isOpen: boolean;
  isEditing: boolean;
  saving: boolean;
  values: CategoryFormValues;
  parentOptions: { value: string; label: string }[];
  onChange: (next: CategoryFormValues) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const CategoryFormModal = ({
  isOpen,
  isEditing,
  saving,
  values,
  parentOptions,
  onChange,
  onClose,
  onSubmit,
}: CategoryFormModalProps) => (
  <Modal
    isOpen={isOpen}
    onClose={onClose}
    title={isEditing ? 'Kategori Düzenle' : 'Yeni Kategori Oluştur'}
    description="Kategori adını, üst kategorisini ve isteğe bağlı açıklamasını belirleyin."
    size="md"
    footer={
      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onClose} className="w-full sm:w-auto">
          İptal
        </Button>
        <Button
          type="submit"
          form="category-form"
          variant="primary"
          loading={saving}
          className="w-full sm:w-auto"
        >
          {isEditing ? 'Değişiklikleri Kaydet' : 'Oluştur'}
        </Button>
      </div>
    }
  >
    <form id="category-form" onSubmit={onSubmit} className="space-y-4">
      <Input
        label="Kategori Adı"
        placeholder="Örn: Elbiseler"
        value={values.name}
        onChange={(e) => onChange({ ...values, name: e.target.value })}
        required
      />

      <Select
        label="Üst Kategori"
        placeholder="(Ana Kategori)"
        placeholderSelectable
        options={parentOptions}
        value={values.parentId}
        onChange={(e) => onChange({ ...values, parentId: e.target.value })}
      />

      <Input
        label="Açıklama"
        placeholder="Kategori hakkında kısa bilgi..."
        value={values.description}
        onChange={(e) => onChange({ ...values, description: e.target.value })}
      />
    </form>
  </Modal>
);
