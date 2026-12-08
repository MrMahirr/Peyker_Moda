import { MapPin, Plus } from "lucide-react";
import { EmptyState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";

interface EmptyAddressesStateProps {
  onAddClick: () => void;
}

export function EmptyAddressesState({ onAddClick }: EmptyAddressesStateProps) {
  return (
    <EmptyState
      variant="card"
      icon={<MapPin className="h-8 w-8 text-stone-300" />}
      title="Kayıtlı adresiniz yok"
      description="Siparişlerinizi daha hızlı tamamlamak için adres ekleyin."
      action={
        <Button
          type="button"
          onClick={onAddClick}
          className="min-h-[44px] bg-stone-900 text-white hover:bg-amber-600"
        >
          <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
          Adres Ekle
        </Button>
      }
    />
  );
}
