"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import {
  buildCatalogFilterChips,
  clampRangeToBounds,
  isFullPriceBounds,
  PARAM_COLOR,
  PARAM_MAX_PRICE,
  PARAM_MIN_PRICE,
  PARAM_SIZE,
  PARAM_SORT,
  parseCatalogSearchParams,
  setListParamValue,
  setPriceParams,
  toggleListParamValue,
} from "../filterParams";
import type { CatalogFilterChip, CatalogFilterValues } from "../types";

export interface UseCatalogFiltersOptions {
  defaultSortBy?: string;
  allowedSorts?: string[];
}

export function useCatalogFilters({
  defaultSortBy = "newest",
  allowedSorts,
}: UseCatalogFiltersOptions = {}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchParamsString = searchParams.toString();

  const searchParamsRef = useRef(searchParamsString);

  useEffect(() => {
    searchParamsRef.current = searchParamsString;
  }, [searchParamsString]);

  const allowedSortsKey = allowedSorts ? allowedSorts.join(",") : "";
  const parsed = useMemo(
    () =>
      parseCatalogSearchParams(
        searchParamsString,
        defaultSortBy,
        allowedSortsKey ? allowedSortsKey.split(",") : undefined,
      ),
    [allowedSortsKey, defaultSortBy, searchParamsString],
  );

  const priceUrlKey = `${parsed.minPrice ?? ""}:${parsed.maxPrice ?? ""}`;
  const [draftPriceState, setDraftPriceState] = useState<{
    syncedKey: string;
    range: [number, number] | null;
  }>({ syncedKey: priceUrlKey, range: null });

  const draftPriceRange =
    draftPriceState.syncedKey === priceUrlKey ? draftPriceState.range : null;

  const replaceParams = useCallback(
    (mutate: (params: URLSearchParams) => void) => {
      const current = searchParamsRef.current;
      const next = new URLSearchParams(current);
      mutate(next);
      const nextString = next.toString();
      if (nextString === current) return;
      searchParamsRef.current = nextString;
      router.replace(nextString ? `${pathname}?${nextString}` : pathname, {
        scroll: false,
      });
    },
    [pathname, router],
  );

  const setSortBy = useCallback(
    (nextSort: string) => {
      replaceParams((params) => {
        if (!nextSort || nextSort === defaultSortBy) params.delete(PARAM_SORT);
        else params.set(PARAM_SORT, nextSort);
      });
    },
    [defaultSortBy, replaceParams],
  );

  const handleSizeChange = useCallback(
    (size: string, checked: boolean) => {
      replaceParams((params) => setListParamValue(params, PARAM_SIZE, size, checked));
    },
    [replaceParams],
  );

  const handleColorChange = useCallback(
    (color: string) => {
      replaceParams((params) => toggleListParamValue(params, PARAM_COLOR, color));
    },
    [replaceParams],
  );

  const handlePriceChange = useCallback(
    (nextValue: number[], bounds: [number, number]) => {
      const clamped = clampRangeToBounds(
        [nextValue[0] ?? bounds[0], nextValue[1] ?? bounds[1]],
        bounds,
      );
      setDraftPriceState({ syncedKey: priceUrlKey, range: clamped });
    },
    [priceUrlKey],
  );

  const handlePriceCommit = useCallback(
    (nextValue: number[], bounds: [number, number]) => {
      const clamped = clampRangeToBounds(
        [nextValue[0] ?? bounds[0], nextValue[1] ?? bounds[1]],
        bounds,
      );
      const matchesCurrentUrl =
        (isFullPriceBounds(clamped, bounds) &&
          parsed.minPrice === null &&
          parsed.maxPrice === null) ||
        (clamped[0] === parsed.minPrice && clamped[1] === parsed.maxPrice);
      setDraftPriceState({
        syncedKey: priceUrlKey,
        range: matchesCurrentUrl ? null : clamped,
      });
      replaceParams((params) => setPriceParams(params, clamped, bounds));
    },
    [parsed.maxPrice, parsed.minPrice, priceUrlKey, replaceParams],
  );

  const clearFilters = useCallback(() => {
    setDraftPriceState({ syncedKey: priceUrlKey, range: null });
    replaceParams((params) => {
      params.delete(PARAM_SIZE);
      params.delete(PARAM_COLOR);
      params.delete(PARAM_MIN_PRICE);
      params.delete(PARAM_MAX_PRICE);
    });
  }, [priceUrlKey, replaceParams]);

  const removeChip = useCallback(
    (chip: CatalogFilterChip) => {
      if (chip.type === "size") return handleSizeChange(chip.value, false);
      if (chip.type === "color") return handleColorChange(chip.value);
      setDraftPriceState({ syncedKey: priceUrlKey, range: null });
      replaceParams((params) => {
        params.delete(PARAM_MIN_PRICE);
        params.delete(PARAM_MAX_PRICE);
      });
    },
    [handleColorChange, handleSizeChange, priceUrlKey, replaceParams],
  );

  const getActivePriceRange = useCallback(
    (bounds: [number, number]): [number, number] => {
      if (draftPriceRange) return clampRangeToBounds(draftPriceRange, bounds);
      if (parsed.minPrice !== null || parsed.maxPrice !== null) {
        return clampRangeToBounds(
          [parsed.minPrice ?? bounds[0], parsed.maxPrice ?? bounds[1]],
          bounds,
        );
      }
      return bounds;
    },
    [draftPriceRange, parsed.maxPrice, parsed.minPrice],
  );

  const filters = useMemo<CatalogFilterValues>(
    () => ({
      sizes: parsed.sizes,
      colors: parsed.colors,
      minPrice: parsed.minPrice,
      maxPrice: parsed.maxPrice,
    }),
    [parsed.colors, parsed.maxPrice, parsed.minPrice, parsed.sizes],
  );

  const activeChips = useMemo(() => buildCatalogFilterChips(filters), [filters]);

  return {
    filters,
    sortBy: parsed.sortBy,
    categoryQuery: parsed.categoryQuery,
    getActivePriceRange,
    activeChips,
    activeFilterCount: activeChips.length,
    setSortBy,
    handleSizeChange,
    handleColorChange,
    handlePriceChange,
    handlePriceCommit,
    removeChip,
    clearFilters,
  };
}
