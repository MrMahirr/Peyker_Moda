import { ArrowLeftRight, ShoppingBag } from "lucide-react";
import type { CartItem } from "@/context/PosContext";
import { formatCurrency } from "@/utils/formatters";
import {
  getOrderItemName,
  type SelectedReturnLine,
} from "./returnExchange.types";

interface ExchangeItemsSectionProps {
  selectedItems: SelectedReturnLine[];
  cartSaleItems: CartItem[];
}

export const ExchangeItemsSection = ({
  selectedItems,
  cartSaleItems,
}: ExchangeItemsSectionProps) => {
  return (
    <div className="space-y-3 rounded-2xl border border-amber-200/80 bg-amber-50/60 p-4">
      <div className="flex items-start gap-2.5">
        <div className="h-8 w-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
          <ArrowLeftRight className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <h4 className="text-sm font-bold text-zinc-900">
            Değişim Ürün Özeti
          </h4>
          <p className="text-xs font-medium text-zinc-600 mt-0.5 leading-relaxed">
            Değişim talebi oluşturulduktan sonra İade Onayları ekranından
            onaylanır. Onaylı değişim iadesini bu ekrandan sepete değişim
            kredisi olarak ekleyip yalnızca fark tutarını tahsil edebilirsiniz.
          </p>
        </div>
      </div>

      {/* Selected items to be returned for exchange */}
      {selectedItems.length > 0 && (
        <div className="space-y-1.5 pt-2 border-t border-amber-200/60">
          <p className="text-[11px] font-bold uppercase tracking-wide text-amber-800">
            Sepete Eklenecek İade Satırları
          </p>
          <div className="space-y-1.5">
            {selectedItems.map((line) => (
              <div
                key={line.item.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-white/90 border border-zinc-200/70 px-3 py-2 text-xs"
              >
                <span className="font-semibold text-zinc-800 truncate min-w-0">
                  {getOrderItemName(line.item)} × {line.quantity}
                </span>
                <span className="font-bold text-rose-600 tabular-nums shrink-0">
                  -{formatCurrency(line.price * line.quantity)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Existing replacement items already in POS cart */}
      {cartSaleItems.length > 0 && (
        <div className="space-y-1.5 pt-2 border-t border-amber-200/60">
          <p className="text-[11px] font-bold uppercase tracking-wide text-zinc-600 flex items-center gap-1.5">
            <ShoppingBag className="h-3.5 w-3.5" />
            Sepetteki Mevcut Satış Ürünleri
          </p>
          <div className="space-y-1.5">
            {cartSaleItems.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-white/90 border border-zinc-200/70 px-3 py-2 text-xs"
              >
                <span className="font-semibold text-zinc-800 truncate min-w-0">
                  {item.name} × {item.quantity}
                </span>
                <span className="font-bold text-zinc-900 tabular-nums shrink-0">
                  {formatCurrency(item.price * item.quantity)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
