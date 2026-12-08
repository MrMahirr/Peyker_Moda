import { Box } from "lucide-react";
import { EmptyState } from "@/components/shared/states";

export function EmptyOrdersState() {
  return (
    <EmptyState
      variant="dashed"
      icon={<Box className="h-8 w-8 text-stone-300" />}
      title="Sipariş Bulunamadı"
      description="Henüz sipariş kaydınız bulunmuyor."
    />
  );
}
