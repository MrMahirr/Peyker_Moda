import { useEffect, useMemo, useState } from "react";

import { storeApi, type ProductPriceRange } from "@/lib/api";

import { DEFAULT_PRICE_RANGE, FilterAttributes } from "../types";

type UseFilterAttributesParams = {
  categorySlug?: string;
  priceRange?: ProductPriceRange | null;
};

interface FetchedAttributesState {
  sizes: string[];
  colors: Array<{ name: string; value: string }>;
}

const normalizePriceRange = (
  priceRange?: ProductPriceRange | null,
): [number, number] => {
  if (!priceRange) {
    return DEFAULT_PRICE_RANGE;
  }

  const rawMin = Number(priceRange.min);
  const rawMax = Number(priceRange.max);
  if (!Number.isFinite(rawMin) || !Number.isFinite(rawMax)) {
    return DEFAULT_PRICE_RANGE;
  }

  const min = Math.max(0, Math.floor(rawMin));
  const max = Math.max(min, Math.ceil(rawMax));
  if (max === 0) {
    return DEFAULT_PRICE_RANGE;
  }

  return [min, max];
};

export const useFilterAttributes = ({
  categorySlug,
  priceRange,
}: UseFilterAttributesParams): FilterAttributes => {
  const [fetched, setFetched] = useState<FetchedAttributesState>({
    sizes: [],
    colors: [],
  });

  useEffect(() => {
    const controller = new AbortController();
    let isMounted = true;

    const fetchAttributes = async () => {
      try {
        const data = await storeApi.getAttributes(categorySlug, {
          signal: controller.signal,
        });
        if (isMounted) {
          setFetched({
            sizes: data.sizes,
            colors: data.colors,
          });
        }
      } catch (error) {
        if (!isMounted || controller.signal.aborted) return;
        console.error("Failed to fetch filter attributes:", error);
      }
    };

    void fetchAttributes();

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [categorySlug]);

  const normalizedPriceRange = useMemo<[number, number]>(
    () => normalizePriceRange(priceRange),
    [priceRange],
  );

  return useMemo<FilterAttributes>(
    () => ({
      sizes: fetched.sizes,
      colors: fetched.colors,
      priceRange: normalizedPriceRange,
    }),
    [fetched.colors, fetched.sizes, normalizedPriceRange],
  );
};
