"use client";

import { useId } from "react";
import type * as React from "react";
import { Filter, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

import type {
  CatalogFilterChip,
  CatalogSortOption,
  CatalogToolbarLayout,
} from "./types";

export interface CatalogToolbarProps {
  total: number;
  loading?: boolean;
  resultsCountLabel?: (total: number) => React.ReactNode;
  resultsHeadingRef?: React.Ref<HTMLHeadingElement>;
  sortBy?: string;
  sortOptions?: CatalogSortOption[];
  onSortChange?: (value: string) => void;
  showMobileFilterButton?: boolean;
  activeFilterCount?: number;
  mobileOpen?: boolean;
  mobileFiltersId?: string;
  onOpenMobileFilters?: () => void;
  activeChips?: CatalogFilterChip[];
  onRemoveChip?: (chip: CatalogFilterChip) => void;
  onClearFilters?: () => void;
  layout?: CatalogToolbarLayout;
  stickyOnMobile?: boolean;
  className?: string;
}

export function CatalogToolbar({
  total,
  loading = false,
  resultsCountLabel,
  resultsHeadingRef,
  sortBy,
  sortOptions,
  onSortChange,
  showMobileFilterButton = false,
  activeFilterCount = 0,
  mobileOpen = false,
  mobileFiltersId,
  onOpenMobileFilters,
  activeChips = [],
  onRemoveChip,
  onClearFilters,
  layout = "stacked-md",
  stickyOnMobile = false,
  className,
}: CatalogToolbarProps) {
  const sortTriggerId = useId();
  const hasSort = Boolean(sortOptions && sortOptions.length > 0 && onSortChange);
  const isInline = layout === "inline";
  const isStackedStart = layout === "stacked-start";

  return (
    <div
      className={cn(
        "mb-8",
        stickyOnMobile &&
          "sticky top-[80px] z-30 rounded-lg bg-stone-50/95 p-4 backdrop-blur-sm md:static md:bg-transparent md:p-0",
        className,
      )}
    >
      <div
        className={
          isInline
            ? "flex items-center justify-between gap-3"
            : isStackedStart
              ? "flex flex-col items-start justify-between gap-4 md:flex-row md:items-center"
              : "flex flex-col items-center justify-between gap-4 md:flex-row"
        }
      >
        <h2
          ref={resultsHeadingRef}
          tabIndex={-1}
          aria-live="polite"
          aria-atomic="true"
          aria-busy={loading || undefined}
          className={cn(
            !isStackedStart && "text-sm",
            "font-normal text-stone-600 outline-none focus-visible:rounded focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2",
          )}
        >
          {loading ? (
            "Ürünler yükleniyor…"
          ) : resultsCountLabel ? (
            resultsCountLabel(total)
          ) : (
            <>
              <span className="font-semibold text-stone-900">{total}</span> ürün
              listeleniyor
            </>
          )}
        </h2>

        {(showMobileFilterButton || hasSort) && (
          <div
            className={
              isInline
                ? "flex shrink-0 items-center gap-3"
                : "flex w-full items-center gap-3 md:w-auto"
            }
          >
            {showMobileFilterButton && onOpenMobileFilters && (
              <Button
                type="button"
                variant="outline"
                aria-haspopup="dialog"
                aria-expanded={mobileOpen}
                aria-controls={mobileFiltersId}
                onClick={onOpenMobileFilters}
                className="min-h-[44px] flex-1 border-stone-300 bg-white text-stone-700 hover:border-amber-500 hover:text-amber-700 focus-visible:ring-amber-500 md:hidden"
              >
                <Filter className="h-4 w-4" aria-hidden="true" />
                <span>
                  {activeFilterCount > 0
                    ? `Filtrele (${activeFilterCount})`
                    : "Filtrele"}
                </span>
              </Button>
            )}

            {hasSort && sortOptions && onSortChange && (
              <div
                className={
                  isInline
                    ? "flex items-center"
                    : "flex flex-1 items-center md:flex-initial"
                }
              >
                <label htmlFor={sortTriggerId} className="sr-only">
                  Sıralama
                </label>
                <Select value={sortBy} onValueChange={onSortChange}>
                  <SelectTrigger
                    id={sortTriggerId}
                    aria-label="Sıralama"
                    className={
                      isInline
                        ? "min-h-[44px] w-[180px] border-stone-300 bg-white focus-visible:ring-amber-500"
                        : "min-h-[44px] w-full border-stone-300 bg-white focus-visible:ring-amber-500 md:w-[180px]"
                    }
                  >
                    <SelectValue placeholder="Sıralama" />
                  </SelectTrigger>
                  <SelectContent>
                    {sortOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
        )}
      </div>

      {activeChips.length > 0 && (
        <div
          role="region"
          aria-label="Aktif filtreler"
          className="mt-4 flex flex-wrap items-center gap-2"
        >
          {activeChips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => onRemoveChip?.(chip)}
              aria-label={`${chip.label} filtresini kaldır`}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3.5 py-2 text-sm text-stone-800 transition-colors hover:border-amber-500 hover:text-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2"
            >
              <span>{chip.label}</span>
              <X className="h-3.5 w-3.5 text-stone-500" aria-hidden="true" />
            </button>
          ))}

          {onClearFilters && (
            <button
              type="button"
              onClick={onClearFilters}
              className="inline-flex min-h-[44px] items-center rounded-md px-3 text-sm font-medium text-amber-700 underline-offset-4 transition-colors hover:text-amber-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2"
            >
              Filtreleri temizle
            </button>
          )}
        </div>
      )}
    </div>
  );
}
