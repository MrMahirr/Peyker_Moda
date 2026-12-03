import { ChevronLeft, Save } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface ProductFormHeaderProps {
  isEditing: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onSave: () => void;
}

export const ProductFormHeader = ({
  isEditing,
  isSubmitting,
  onClose,
  onSave,
}: ProductFormHeaderProps) => (
  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
    <div className="flex items-start gap-3 min-w-0">
      <button
        type="button"
        onClick={onClose}
        aria-label="Kataloğa dön"
        className="h-11 w-11 sm:h-10 sm:w-10 shrink-0 flex items-center justify-center rounded-lg bg-surface border border-zinc-200 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50 motion-safe:transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      >
        <ChevronLeft className="w-5 h-5" />
      </button>
      <div className="min-w-0">
        <h1 className="text-xl sm:text-2xl font-black tracking-tight text-zinc-900 truncate">
          {isEditing ? 'Ürünü Düzenle' : 'Yeni Ürün Ekle'}
        </h1>
        <p className="text-[13px] font-medium text-zinc-500 mt-1">
          {isEditing
            ? 'Ürün detaylarını güncelleyin.'
            : 'Ürün detaylarını doldurarak kataloğunuza işleyin.'}
        </p>
      </div>
    </div>

    <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto shrink-0">
      <Button variant="secondary" onClick={onClose} className="w-full sm:w-auto">
        İptal
      </Button>
      <Button
        variant="primary"
        onClick={onSave}
        loading={isSubmitting}
        icon={!isSubmitting ? <Save className="w-4 h-4" /> : undefined}
        className="w-full sm:w-auto"
      >
        Kaydet
      </Button>
    </div>
  </div>
);
