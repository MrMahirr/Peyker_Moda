import { Banknote, CreditCard, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { formatCurrency } from "@/utils/formatters";
import type { ReturnType } from "./returnExchange.types";

interface ReturnSummaryFooterProps {
  returnType: ReturnType;
  selectedTotal: number;
  submitting: boolean;
  confirmDisabled: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export const ReturnSummaryFooter = ({
  returnType,
  selectedTotal,
  submitting,
  confirmDisabled,
  onClose,
  onConfirm,
}: ReturnSummaryFooterProps) => {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div className="min-w-0">
        <div className="text-[11px] font-bold uppercase tracking-wide text-zinc-500">
          Seçilen iade tutarı
        </div>
        <div className="flex items-center gap-2 text-lg sm:text-xl font-black text-zinc-900 tabular-nums">
          {returnType === "REFUND" ? (
            <Banknote className="h-5 w-5 text-emerald-600 shrink-0" />
          ) : (
            <CreditCard className="h-5 w-5 text-amber-600 shrink-0" />
          )}
          <span className="truncate">{formatCurrency(selectedTotal)}</span>
        </div>
      </div>

      <div className="flex flex-col-reverse sm:flex-row sm:items-center gap-2 w-full sm:w-auto shrink-0">
        <Button
          type="button"
          variant="secondary"
          onClick={onClose}
          className="w-full sm:w-auto min-h-11 px-5 font-semibold bg-white border border-zinc-200/80 shadow-xs text-zinc-700 rounded-xl"
        >
          Kapat
        </Button>
        <Button
          type="button"
          variant="primary"
          onClick={onConfirm}
          loading={submitting}
          disabled={confirmDisabled}
          className="w-full sm:w-auto min-h-11 px-5 font-bold rounded-xl whitespace-nowrap"
        >
          <RotateCcw className="h-4 w-4 shrink-0" />
          <span>
            {returnType === "REFUND"
              ? "İade Talebi Oluştur"
              : "Değişim Talebi Oluştur"}
          </span>
        </Button>
      </div>
    </div>
  );
};
