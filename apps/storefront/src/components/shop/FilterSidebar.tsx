"use client";

import { Accordion } from "@/components/ui/accordion";

import { ColorFilterSection } from "./filters/ColorFilterSection";
import { FilterHeader } from "./filters/FilterHeader";
import { PriceFilterSection } from "./filters/PriceFilterSection";
import { SizeFilterSection } from "./filters/SizeFilterSection";
import type { FilterAttributes } from "./filters/types";

export interface FilterSidebarProps {
  attributes: FilterAttributes;
  selectedSizes: string[];
  selectedColors: string[];
  activePriceRange: [number, number];
  onSizeChange: (size: string, checked: boolean) => void;
  onColorChange: (color: string) => void;
  onPriceChange: (value: number[]) => void;
  onPriceCommit: (value: number[]) => void;
  onReset: () => void;
  hideHeader?: boolean;
  hasActiveFilters?: boolean;
}

export default function FilterSidebar({
  attributes,
  selectedSizes,
  selectedColors,
  activePriceRange,
  onSizeChange,
  onColorChange,
  onPriceChange,
  onPriceCommit,
  onReset,
  hideHeader = false,
  hasActiveFilters,
}: FilterSidebarProps) {
  return (
    <div className="space-y-6">
      {!hideHeader && (
        <FilterHeader onReset={onReset} hasActiveFilters={hasActiveFilters} />
      )}

      <Accordion
        type="multiple"
        defaultValue={["category", "price", "size"]}
        className="w-full"
      >
        <PriceFilterSection
          min={attributes.priceRange[0]}
          max={attributes.priceRange[1]}
          value={activePriceRange}
          onChange={onPriceChange}
          onCommit={onPriceCommit}
        />

        <SizeFilterSection
          sizes={attributes.sizes}
          selectedSizes={selectedSizes}
          onSizeChange={onSizeChange}
        />

        <ColorFilterSection
          colors={attributes.colors}
          selectedColors={selectedColors}
          onColorChange={onColorChange}
        />
      </Accordion>
    </div>
  );
}
