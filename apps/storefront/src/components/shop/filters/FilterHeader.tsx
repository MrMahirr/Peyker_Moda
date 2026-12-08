import { Button } from "@/components/ui/button";

type FilterHeaderProps = {
  onReset: () => void;
  hasActiveFilters?: boolean;
};

export function FilterHeader({
  onReset,
  hasActiveFilters,
}: FilterHeaderProps) {
  return (
    <div className="flex items-center justify-between">
      <h2 className="font-serif text-lg font-semibold text-stone-900">
        Filtrele
      </h2>
      <Button
        type="button"
        variant="link"
        disabled={hasActiveFilters === false}
        className="min-h-[44px] px-1 text-sm text-amber-700 hover:text-amber-800 focus-visible:ring-amber-500 disabled:text-stone-400 disabled:no-underline"
        onClick={onReset}
      >
        Temizle
      </Button>
    </div>
  );
}
