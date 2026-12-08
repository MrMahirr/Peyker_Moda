import type { ProductPriceRange } from "@/lib/api";
import { formatPrice } from "@/lib/utils";

import type { CatalogFilterChip, CatalogFilterValues } from "./types";

export const DEFAULT_PRICE_BOUNDS: [number, number] = [0, 5000];

export function normalizePriceBounds(
  priceRange?: ProductPriceRange | null,
  fallback: [number, number] = DEFAULT_PRICE_BOUNDS,
): [number, number] {
  if (!priceRange) {
    return fallback;
  }

  const rawMin = Number(priceRange.min);
  const rawMax = Number(priceRange.max);
  if (!Number.isFinite(rawMin) || !Number.isFinite(rawMax)) {
    return fallback;
  }

  const min = Math.max(0, Math.floor(rawMin));
  const max = Math.max(min, Math.ceil(rawMax));
  if (max === 0) {
    return fallback;
  }

  return [min, max];
}

export const PARAM_SIZE = "beden";
export const PARAM_COLOR = "renk";
export const PARAM_MIN_PRICE = "min";
export const PARAM_MAX_PRICE = "max";
export const PARAM_SORT = "sirala";
export const PARAM_CATEGORY = "kategori";

export interface ParsedCatalogParams extends CatalogFilterValues {
  sortBy: string;
  categoryQuery: string;
}

export function parseListParam(raw: string | null): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const items: string[] = [];
  for (const part of raw.split(",")) {
    const trimmed = part.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      items.push(trimmed);
    }
  }
  return items;
}

export function parsePriceParam(raw: string | null): number | null {
  if (raw === null || raw.trim() === "") return null;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.floor(parsed);
}

export function clampRangeToBounds(
  range: [number, number],
  bounds: [number, number],
): [number, number] {
  const min = Math.max(bounds[0], Math.min(range[0], bounds[1]));
  const max = Math.max(min, Math.min(range[1], bounds[1]));
  return [min, max];
}

export function isFullPriceBounds(
  range: [number, number],
  bounds: [number, number],
): boolean {
  return range[0] <= bounds[0] && range[1] >= bounds[1];
}

export function setListParamValue(
  params: URLSearchParams,
  key: string,
  value: string,
  include: boolean,
): void {
  const current = parseListParam(params.get(key));
  const next = include
    ? current.includes(value)
      ? current
      : [...current, value]
    : current.filter((item) => item !== value);

  if (next.length > 0) params.set(key, next.join(","));
  else params.delete(key);
}

export function toggleListParamValue(
  params: URLSearchParams,
  key: string,
  value: string,
): void {
  const current = parseListParam(params.get(key));
  setListParamValue(params, key, value, !current.includes(value));
}

export function setPriceParams(
  params: URLSearchParams,
  range: [number, number],
  bounds: [number, number],
): void {
  const clamped = clampRangeToBounds(range, bounds);
  if (isFullPriceBounds(clamped, bounds)) {
    params.delete(PARAM_MIN_PRICE);
    params.delete(PARAM_MAX_PRICE);
  } else {
    params.set(PARAM_MIN_PRICE, String(clamped[0]));
    params.set(PARAM_MAX_PRICE, String(clamped[1]));
  }
}

export function parseCatalogSearchParams(
  searchParamsString: string,
  defaultSortBy: string,
  allowedSorts?: string[],
): ParsedCatalogParams {
  const params = new URLSearchParams(searchParamsString);
  const sizes = parseListParam(params.get(PARAM_SIZE));
  const colors = parseListParam(params.get(PARAM_COLOR));
  const rawMin = parsePriceParam(params.get(PARAM_MIN_PRICE));
  const rawMax = parsePriceParam(params.get(PARAM_MAX_PRICE));
  const minPrice =
    rawMin !== null && rawMax !== null ? Math.min(rawMin, rawMax) : rawMin;
  const maxPrice =
    rawMin !== null && rawMax !== null ? Math.max(rawMin, rawMax) : rawMax;
  const rawSort = params.get(PARAM_SORT)?.trim() || "";
  const sortBy =
    rawSort && (!allowedSorts || allowedSorts.includes(rawSort))
      ? rawSort
      : defaultSortBy;
  const categoryQuery = params.get(PARAM_CATEGORY)?.trim() || "";

  return { sizes, colors, minPrice, maxPrice, sortBy, categoryQuery };
}

export function buildCatalogFilterChips(
  filters: CatalogFilterValues,
): CatalogFilterChip[] {
  const chips: CatalogFilterChip[] = [];

  for (const size of filters.sizes) {
    chips.push({
      id: `size:${size}`,
      type: "size",
      value: size,
      label: `Beden: ${size}`,
    });
  }

  for (const color of filters.colors) {
    chips.push({
      id: `color:${color}`,
      type: "color",
      value: color,
      label: `Renk: ${color}`,
    });
  }

  if (filters.minPrice !== null || filters.maxPrice !== null) {
    let priceLabel = "";
    if (filters.minPrice !== null && filters.maxPrice !== null) {
      priceLabel = `${formatPrice(filters.minPrice)} - ${formatPrice(filters.maxPrice)}`;
    } else if (filters.minPrice !== null) {
      priceLabel = `${formatPrice(filters.minPrice)} ve üzeri`;
    } else if (filters.maxPrice !== null) {
      priceLabel = `${formatPrice(filters.maxPrice)} ve altı`;
    }

    chips.push({ id: "price", type: "price", value: "price", label: priceLabel });
  }

  return chips;
}
