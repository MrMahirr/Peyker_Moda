import "server-only";

import { cache } from "react";
import { extractApiErrorMessage } from "../apiError";
import { getShippingInfoServer } from "../cartService";
import { API_BASE_URL } from "../config";
import { safeParseJson, unwrapApiData } from "../http";
import { mapCollection, mapProduct } from "../productMapper";
import type { CollectionData, Product, ShippingInfo } from "../types";

const CATALOG_REVALIDATE_SECONDS = 300;
const CATALOG_FETCH_TIMEOUT_MS = 8000;

export const getProductForPage = cache(
  async (slug: string): Promise<Product | null> => {
    const trimmedSlug = slug.trim();
    if (!trimmedSlug) {
      return null;
    }

    const response = await fetch(
      `${API_BASE_URL}/store/products/${encodeURIComponent(trimmedSlug)}`,
      {
        next: { revalidate: CATALOG_REVALIDATE_SECONDS },
        signal: AbortSignal.timeout(CATALOG_FETCH_TIMEOUT_MS),
      },
    );

    if (response.status === 404) {
      return null;
    }

    const raw = await safeParseJson(response);
    if (!response.ok) {
      const message = extractApiErrorMessage(
        raw,
        `Ürün bilgileri yüklenemedi (HTTP ${response.status}).`,
      );
      throw new Error(message);
    }

    const data = unwrapApiData<unknown>(raw);
    if (!data || typeof data !== "object") {
      return null;
    }

    return mapProduct(data);
  },
);

export const getCollectionForPage = cache(
  async (slug: string): Promise<CollectionData | null> => {
    const trimmedSlug = slug.trim();
    if (!trimmedSlug) {
      return null;
    }

    const response = await fetch(
      `${API_BASE_URL}/store/collections/${encodeURIComponent(trimmedSlug)}`,
      {
        next: { revalidate: CATALOG_REVALIDATE_SECONDS },
        signal: AbortSignal.timeout(CATALOG_FETCH_TIMEOUT_MS),
      },
    );

    if (response.status === 404) {
      return null;
    }

    const raw = await safeParseJson(response);
    if (!response.ok) {
      const message = extractApiErrorMessage(
        raw,
        `Koleksiyon bilgileri yüklenemedi (HTTP ${response.status}).`,
      );
      throw new Error(message);
    }

    const data = unwrapApiData<CollectionData>(raw);
    if (!data || typeof data !== "object") {
      return null;
    }

    return mapCollection(data);
  },
);

export const getShippingInfoForPage = cache(
  async (): Promise<ShippingInfo | null> => getShippingInfoServer(),
);
