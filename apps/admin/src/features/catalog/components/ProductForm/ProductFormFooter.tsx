import { Button } from '@/components/ui/Button';

interface ProductFormFooterProps {
  currentStep: number;
  totalSteps: number;
  isEditing: boolean;
  isSubmitting: boolean;
  onPrev: () => void;
  onNext: () => void;
  onSubmit: () => void;
}

export const ProductFormFooter = ({
  currentStep,
  totalSteps,
  isEditing,
  isSubmitting,
  onPrev,
  onNext,
  onSubmit,
}: ProductFormFooterProps) => (
  <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 p-4 bg-surface rounded-xl border border-zinc-200/80 shadow-sm">
    <Button
      variant="secondary"
      onClick={onPrev}
      disabled={currentStep === 1}
      className="w-full sm:w-auto"
    >
      Geri Gel
    </Button>

    {currentStep < totalSteps ? (
      <Button variant="primary" onClick={onNext} className="w-full sm:w-auto">
        Sonraki Adım
      </Button>
    ) : (
      <Button
        variant="primary"
        className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white border-transparent"
        onClick={onSubmit}
        loading={isSubmitting}
      >
        {isEditing ? 'Değişiklikleri Kaydet' : 'Kataloğa Ekle'}
      </Button>
    )}
  </div>
);
