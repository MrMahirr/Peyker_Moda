import { useEffect, useMemo, useState } from "react";

import { normalizePriceBounds } from "@/components/catalog/filterParams";
import { storeApi, type ProductPriceRange } from "@/lib/api";

import { DEFAULT_PRICE_RANGE, type FilterAttributes } from "../types";

type UseFilterAttributesParams = {
  categorySlug?: string;
  priceRange?: ProductPriceRange | null;
};

interface FetchedAttributesState {
  sizes: string[];
  colors: Array<{ name: string; value: string }>;
}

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
    () => normalizePriceBounds(priceRange, DEFAULT_PRICE_RANGE),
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
