"use client";

import type { ProductVariant } from "@/lib/api";
import {
  getNormalizedVariantStock,
  getVariantColor,
  getVariantSize,
} from "@/lib/cart/availability";

export interface ProductVariantSelectorProps {
  variants: ProductVariant[];
  availableSizes: string[];
  availableColors: string[];
  selectedSize: string;
  selectedColor: string;
  onSelectSize: (size: string) => void;
  onSelectColor: (color: string) => void;
}

export function ProductVariantSelector({
  variants,
  availableSizes,
  availableColors,
  selectedSize,
  selectedColor,
  onSelectSize,
  onSelectColor,
}: ProductVariantSelectorProps) {
  const isSizeAvailable = (size: string) =>
    variants.some((variant) => {
      const variantSize = getVariantSize(variant);
      const variantColor = getVariantColor(variant);
      const colorMatches =
        !selectedColor ||
        availableColors.length === 0 ||
        variantColor === selectedColor;
      return (
        variantSize === size &&
        colorMatches &&
        getNormalizedVariantStock(variant) > 0
      );
    });

  const isColorAvailable = (color: string) =>
    variants.some((variant) => {
      const variantSize = getVariantSize(variant);
      const variantColor = getVariantColor(variant);
      const sizeMatches =
        !selectedSize ||
        availableSizes.length === 0 ||
        variantSize === selectedSize;
      return (
        variantColor === color &&
        sizeMatches &&
        getNormalizedVariantStock(variant) > 0
      );
    });

  return (
    <>
      {availableSizes.length > 0 && (
        <div className="space-y-3">
          <span className="text-sm font-medium text-stone-700">Beden:</span>
          <div className="flex flex-wrap gap-2">
            {availableSizes.map((size) => {
              const available = isSizeAvailable(size);
              return (
                <button
                  key={size}
                  type="button"
                  aria-pressed={selectedSize === size}
                  onClick={() => onSelectSize(size)}
                  className={`h-12 min-w-[48px] rounded-md border px-4 text-sm font-medium transition-all ${
                    selectedSize === size
                      ? "border-amber-600 bg-amber-50 font-bold text-amber-900 shadow-sm"
                      : available
                        ? "border-stone-200 bg-white text-stone-800 hover:border-stone-400"
                        : "border-stone-200 bg-stone-100 text-stone-400 line-through hover:border-stone-300"
                  }`}
                >
                  {size}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {availableColors.length > 0 && (
        <div className="space-y-3">
          <span className="text-sm font-medium text-stone-700">Renk:</span>
          <div className="flex flex-wrap gap-2">
            {availableColors.map((color) => {
              const available = isColorAvailable(color);
              return (
                <button
                  key={color}
                  type="button"
                  aria-pressed={selectedColor === color}
                  onClick={() => onSelectColor(color)}
                  className={`h-12 rounded-md border px-5 text-sm font-medium transition-all ${
                    selectedColor === color
                      ? "border-amber-600 bg-amber-50 font-bold text-amber-900 shadow-sm"
                      : available
                        ? "border-stone-200 bg-white text-stone-800 hover:border-stone-400"
                        : "border-stone-200 bg-stone-100 text-stone-400 line-through hover:border-stone-300"
                  }`}
                >
                  {color}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
