import { Banknote, CreditCard, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PosPaymentMethod } from "./payment.types";

interface PaymentMethodSelectorProps {
  selectedMethod: PosPaymentMethod;
  onSelect: (method: PosPaymentMethod) => void;
}

const METHODS: {
  id: PosPaymentMethod;
  label: string;
  Icon: typeof Banknote;
  activeIconClass: string;
}[] = [
  {
    id: "cash",
    label: "Nakit Tahsilat",
    Icon: Banknote,
    activeIconClass: "text-emerald-500",
  },
  {
    id: "credit_card",
    label: "Kredi Kartı",
    Icon: CreditCard,
    activeIconClass: "text-indigo-500",
  },
  {
    id: "iban",
    label: "Havale / EFT",
    Icon: Wallet,
    activeIconClass: "text-amber-500",
  },
];

export const PaymentMethodSelector = ({
  selectedMethod,
  onSelect,
}: PaymentMethodSelectorProps) => {
  return (
    <div className="w-full md:w-60 lg:w-64 md:shrink-0 border-b md:border-b-0 md:border-r border-zinc-200/80 bg-zinc-50/70 p-4 sm:p-5">
      <p className="text-[11px] font-bold text-zinc-500 uppercase tracking-widest mb-3">
        Ödeme Yöntemi
      </p>

      <div
        role="radiogroup"
        aria-label="Ödeme yöntemi seçimi"
        className="grid grid-cols-1 sm:grid-cols-3 md:grid-cols-1 gap-2"
      >
        {METHODS.map(({ id, label, Icon, activeIconClass }) => {
          const isSelected = selectedMethod === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onSelect(id)}
              className={cn(
                "w-full min-h-12 flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold text-left motion-safe:transition-all motion-safe:duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                isSelected
                  ? "bg-zinc-900 text-white shadow-md shadow-zinc-900/15"
                  : "bg-white border border-zinc-200/80 text-zinc-700 hover:bg-zinc-100/80 hover:border-zinc-300 hover:text-zinc-900",
              )}
            >
              <Icon
                className={cn(
                  "h-5 w-5 shrink-0",
                  isSelected ? activeIconClass : "text-zinc-400",
                )}
              />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
