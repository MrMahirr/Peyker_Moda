"use client";

import { useEffect, useRef } from "react";
import type * as React from "react";

import FilterSidebar from "@/components/shop/FilterSidebar";
import { useFilterAttributes } from "@/components/shop/filters/hooks/useFilterAttributes";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { ProductPriceRange } from "@/lib/api";

import { useIsDesktop } from "./hooks/useMediaQuery";

export interface CatalogFiltersProps {
  categorySlug?: string;
  priceRange?: ProductPriceRange | null;
  selectedSizes: string[];
  selectedColors: string[];
  getActivePriceRange: (bounds: [number, number]) => [number, number];
  activeFilterCount: number;
  total: number;
  loading?: boolean;
  mobileOpen: boolean;
  sheetId?: string;
  onMobileOpenChange: (open: boolean) => void;
  resultsHeadingRef: React.RefObject<HTMLHeadingElement | null>;
  onSizeChange: (size: string, checked: boolean) => void;
  onColorChange: (color: string) => void;
  onPriceChange: (value: number[], bounds: [number, number]) => void;
  onPriceCommit: (value: number[], bounds: [number, number]) => void;
  onClearFilters: () => void;
}

export function CatalogFilters({
  categorySlug,
  priceRange,
  selectedSizes,
  selectedColors,
  getActivePriceRange,
  activeFilterCount,
  total,
  loading = false,
  mobileOpen,
  sheetId,
  onMobileOpenChange,
  resultsHeadingRef,
  onSizeChange,
  onColorChange,
  onPriceChange,
  onPriceCommit,
  onClearFilters,
}: CatalogFiltersProps) {
  const isDesktop = useIsDesktop();
  const focusResultsOnCloseRef = useRef(false);

  const attributes = useFilterAttributes({ categorySlug, priceRange });
  const activePriceRange = getActivePriceRange(attributes.priceRange);

  const sheetOpen = mobileOpen && !isDesktop;

  useEffect(() => {
    if (isDesktop && mobileOpen) {
      onMobileOpenChange(false);
    }
  }, [isDesktop, mobileOpen, onMobileOpenChange]);

  const handlePriceChange = (value: number[]) => {
    onPriceChange(value, attributes.priceRange);
  };

  const handlePriceCommit = (value: number[]) => {
    onPriceCommit(value, attributes.priceRange);
  };

  const handleShowResults = () => {
    focusResultsOnCloseRef.current = true;
    onMobileOpenChange(false);
  };

  const handleCloseAutoFocus = (event: Event) => {
    if (!focusResultsOnCloseRef.current && !isDesktop) return;
    event.preventDefault();
    focusResultsOnCloseRef.current = false;
    resultsHeadingRef.current?.focus();
  };

  return (
    <>
      <aside
        aria-label="Ürün filtreleri"
        className="hidden w-64 shrink-0 md:block"
      >
        <div className="sticky top-32">
          {isDesktop && (
            <FilterSidebar
              attributes={attributes}
              selectedSizes={selectedSizes}
              selectedColors={selectedColors}
              activePriceRange={activePriceRange}
              onSizeChange={onSizeChange}
              onColorChange={onColorChange}
              onPriceChange={handlePriceChange}
              onPriceCommit={handlePriceCommit}
              onReset={onClearFilters}
              hasActiveFilters={activeFilterCount > 0}
            />
          )}
        </div>
      </aside>

      <Sheet open={sheetOpen} onOpenChange={onMobileOpenChange}>
        <SheetContent
          id={sheetId}
          side="left"
          onCloseAutoFocus={handleCloseAutoFocus}
          className="flex w-[320px] flex-col p-0 sm:w-[400px]"
        >
          <SheetHeader className="border-b border-stone-200 px-5 py-4 pr-14">
            <SheetTitle className="font-serif text-2xl">Filtreler</SheetTitle>
            <SheetDescription className="sr-only">
              Ürünleri fiyat, beden ve renge göre filtreleyin.
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto px-5 py-4">
            {sheetOpen && (
              <FilterSidebar
                attributes={attributes}
                selectedSizes={selectedSizes}
                selectedColors={selectedColors}
                activePriceRange={activePriceRange}
                onSizeChange={onSizeChange}
                onColorChange={onColorChange}
                onPriceChange={handlePriceChange}
                onPriceCommit={handlePriceCommit}
                onReset={onClearFilters}
                hideHeader
                hasActiveFilters={activeFilterCount > 0}
              />
            )}
          </div>

          <div className="flex items-center gap-3 border-t border-stone-200 bg-white p-4">
            <Button
              type="button"
              variant="outline"
              onClick={onClearFilters}
              disabled={activeFilterCount === 0}
              className="min-h-[44px] border-stone-300 px-4 text-stone-700 hover:border-amber-500 hover:text-amber-700"
            >
              Temizle
            </Button>
            <Button
              type="button"
              onClick={handleShowResults}
              aria-busy={loading || undefined}
              className="min-h-[44px] flex-1 bg-stone-900 text-white hover:bg-amber-600"
            >
              {loading ? "Yükleniyor…" : `Sonuçları Göster (${total} ürün)`}
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
