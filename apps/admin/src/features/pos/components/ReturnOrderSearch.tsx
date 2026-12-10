import { formatDateTime } from '@/utils/date';
import type { RefObject } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { cn } from "@/lib/utils";
import {
  RETURN_TYPE_LABELS,
  type OrderDetail,
  type ReturnType,
} from "./returnExchange.types";

interface ReturnOrderSearchProps {
  inputRef: RefObject<HTMLInputElement | null>;
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  onSearch: () => void;
  loading: boolean;
  returnType: ReturnType;
  onReturnTypeChange: (type: ReturnType) => void;
  hasCurrentSession: boolean;
  foundOrder: OrderDetail | null;
}

const RETURN_TYPES: ReturnType[] = ["REFUND", "EXCHANGE"];

export const ReturnOrderSearch = ({
  inputRef,
  searchQuery,
  onSearchQueryChange,
  onSearch,
  loading,
  returnType,
  onReturnTypeChange,
  hasCurrentSession,
  foundOrder,
}: ReturnOrderSearchProps) => {
  return (
    <div className="space-y-4">
      {/* Search bar & return type selector */}
      <div className="p-4 sm:p-5 border-b border-zinc-200/80 bg-zinc-50/70 space-y-3.5">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="flex-1 min-w-0">
            <Input
              ref={inputRef}
              icon={<Search className="h-4 w-4" />}
              placeholder="Fiş no, barkod veya müşteri telefonu"
              className="h-11 bg-white border-zinc-200/80 text-base sm:text-sm"
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  onSearch();
                }
              }}
            />
          </div>
          <Button
            type="button"
            variant="primary"
            onClick={onSearch}
            className="h-11 px-6 w-full sm:w-auto shrink-0 rounded-xl font-semibold"
            loading={loading}
          >
            Sorgula
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {RETURN_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => onReturnTypeChange(type)}
              className={cn(
                "min-h-11 rounded-xl border px-3.5 py-2 text-xs font-bold motion-safe:transition-colors motion-safe:duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                returnType === type
                  ? "border-zinc-900 bg-zinc-900 text-white shadow-xs"
                  : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900",
              )}
            >
              {RETURN_TYPE_LABELS[type]}
            </button>
          ))}

          <button
            type="button"
            disabled
            className="min-h-11 rounded-xl border border-zinc-200 bg-zinc-100 px-3.5 py-2 text-xs font-bold text-zinc-400"
          >
            Mağaza kredisi yakında
          </button>

          {!hasCurrentSession && (
            <span className="sm:ml-auto inline-flex items-center rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700">
              Kasa kapalı
            </span>
          )}
        </div>
      </div>

      {/* Selected order summary banner */}
      {foundOrder && (
        <div className="px-4 sm:px-5">
          <div className="bg-zinc-50 p-4 rounded-xl border border-zinc-200/80 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <span className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
                Sipariş Özeti
              </span>
              <span className="text-xs font-bold text-zinc-900 border border-zinc-200 bg-white px-2.5 py-1 rounded-lg tabular-nums">
                Fiş No: {foundOrder.orderNumber}
              </span>
            </div>
            <div className="text-base sm:text-lg font-bold text-zinc-900">
              {foundOrder.customer
                ? `${foundOrder.customer.firstName || ""} ${foundOrder.customer.lastName || ""}`.trim() ||
                  "Müşteri"
                : "Müşteri"}
            </div>
            <div className="text-xs sm:text-sm font-medium text-zinc-500 mt-1 tabular-nums">
              {formatDateTime(foundOrder.createdAt)}
              {foundOrder.customer?.phone
                ? ` · ${foundOrder.customer.phone}`
                : ""}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
