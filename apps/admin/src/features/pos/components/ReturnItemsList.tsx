import { Minus, Plus } from "lucide-react";
import { Input } from "@/components/ui/Input";
import { formatCurrency } from "@/utils/formatters";
import type { PaymentMethod } from "../services/pos.service";
import {
  getOrderItemName,
  getOrderItemPrice,
  RETURN_REASONS,
  type OrderItem,
  type ReturnType,
} from "./returnExchange.types";

interface ReturnItemsListProps {
  items: OrderItem[];
  returnType: ReturnType;
  returnReason: string;
  onReturnReasonChange: (value: string) => void;
  refundMethod: PaymentMethod;
  onRefundMethodChange: (value: PaymentMethod) => void;
  reference: string;
  onReferenceChange: (value: string) => void;
  returnedByVariant: Map<string, number>;
  selectedQuantities: Record<string, number>;
  itemReasons: Record<string, string>;
  onUpdateQuantity: (item: OrderItem, nextQuantity: number) => void;
  onUpdateItemReason: (itemId: string, reason: string) => void;
}

export const ReturnItemsList = ({
  items,
  returnType,
  returnReason,
  onReturnReasonChange,
  refundMethod,
  onRefundMethodChange,
  reference,
  onReferenceChange,
  returnedByVariant,
  selectedQuantities,
  itemReasons,
  onUpdateQuantity,
  onUpdateItemReason,
}: ReturnItemsListProps) => {
  return (
    <div className="space-y-4">
      {/* Return options grid: 1 col on phone, 2-3 cols on sm/md+ */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <label className="block space-y-1.5">
          <span className="block text-xs font-bold text-zinc-500 uppercase tracking-wide">
            Genel sebep
          </span>
          <select
            className="h-11 w-full rounded-xl border border-zinc-200 bg-white px-3 text-base sm:text-sm font-semibold text-zinc-800 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40"
            value={returnReason}
            onChange={(e) => onReturnReasonChange(e.target.value)}
          >
            {RETURN_REASONS.map((reason) => (
              <option key={reason} value={reason}>
                {reason}
              </option>
            ))}
          </select>
        </label>

        {returnType === "REFUND" && (
          <>
            <label className="block space-y-1.5">
              <span className="block text-xs font-bold text-zinc-500 uppercase tracking-wide">
                İade yöntemi
              </span>
              <select
                className="h-11 w-full rounded-xl border border-zinc-200 bg-white px-3 text-base sm:text-sm font-semibold text-zinc-800 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40"
                value={refundMethod}
                onChange={(e) =>
                  onRefundMethodChange(e.target.value as PaymentMethod)
                }
              >
                <option value="CASH">Nakit</option>
                <option value="CREDIT_CARD">Kredi kartı</option>
                <option value="BANK_TRANSFER">Havale/EFT</option>
                <option value="OTHER">Diğer</option>
              </select>
            </label>

            <label className="block space-y-1.5 sm:col-span-2 lg:col-span-1">
              <span className="block text-xs font-bold text-zinc-500 uppercase tracking-wide">
                Referans
              </span>
              <Input
                value={reference}
                onChange={(e) => onReferenceChange(e.target.value)}
                placeholder="Opsiyonel"
                className="h-11 rounded-xl text-base sm:text-sm"
              />
            </label>
          </>
        )}
      </div>

      {/* Returnable order lines */}
      <div className="space-y-2.5">
        <h3 className="font-semibold text-zinc-900 text-sm px-0.5">
          İade Edilebilir Kalemler
        </h3>

        {items.length === 0 ? (
          <p className="text-sm text-zinc-500 py-3">Ürün bilgisi yok</p>
        ) : (
          items.map((item) => {
            const returnedQuantity = returnedByVariant.get(item.variantId) || 0;
            const returnableQuantity = Math.max(
              0,
              item.quantity - returnedQuantity,
            );
            const selectedQuantity = selectedQuantities[item.id] || 0;
            const itemName = getOrderItemName(item);
            const itemPrice = getOrderItemPrice(item);

            return (
              <div
                key={item.id}
                className="bg-white p-3.5 rounded-xl border border-zinc-200/80 shadow-xs space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-sm text-zinc-900 leading-snug">
                      {itemName}
                    </div>
                    <div className="text-zinc-900 font-bold text-[15px] mt-1 tabular-nums">
                      {formatCurrency(itemPrice)}
                    </div>
                    <div className="mt-1 text-xs font-medium text-zinc-500 tabular-nums">
                      Satılan: {item.quantity} · Önceki iade: {returnedQuantity}{" "}
                      · İade edilebilir: {returnableQuantity}
                    </div>
                  </div>

                  <div className="inline-flex items-center self-start sm:self-center gap-0.5 bg-zinc-100/80 rounded-xl p-0.5 border border-zinc-200/60 shrink-0">
                    <button
                      type="button"
                      aria-label={`${itemName} iade adedini azalt`}
                      className="h-11 w-11 min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg bg-white border border-zinc-200/60 text-zinc-700 hover:text-zinc-900 active:scale-95 disabled:opacity-40 motion-safe:transition-all motion-safe:duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                      disabled={selectedQuantity <= 0}
                      onClick={() =>
                        onUpdateQuantity(item, selectedQuantity - 1)
                      }
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="min-w-8 px-1 text-center text-sm font-black text-zinc-900 tabular-nums select-none">
                      {selectedQuantity}
                    </span>
                    <button
                      type="button"
                      aria-label={`${itemName} iade adedini artır`}
                      className="h-11 w-11 min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg bg-white border border-zinc-200/60 text-zinc-700 hover:text-zinc-900 active:scale-95 disabled:opacity-40 motion-safe:transition-all motion-safe:duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                      disabled={selectedQuantity >= returnableQuantity}
                      onClick={() =>
                        onUpdateQuantity(item, selectedQuantity + 1)
                      }
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {selectedQuantity > 0 && (
                  <Input
                    value={itemReasons[item.id] || ""}
                    onChange={(e) => onUpdateItemReason(item.id, e.target.value)}
                    placeholder="Kalem sebebi (boş bırakılırsa genel sebep kullanılır)"
                    className="h-10 text-base sm:text-sm rounded-xl"
                  />
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
