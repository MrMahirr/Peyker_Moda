"use client";

import { useEffect, useState } from "react";
import { storeApi, type CollectionData, type Product } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";

interface OverrideState<T> {
  key: string;
  data: T;
}

type CustomerResourceFetcher<T> = (
  slug: string,
  signal: AbortSignal,
) => Promise<T | null>;

function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === "AbortError") ||
    (error instanceof Error && error.name === "AbortError")
  );
}

const fetchCustomerProduct: CustomerResourceFetcher<Product> = (slug, signal) =>
  storeApi.getProductBySlug(slug, { signal });

const fetchCustomerCollection: CustomerResourceFetcher<CollectionData> = (
  slug,
  signal,
) => storeApi.getCollectionBySlug(slug, { signal });

function useCustomerPricedResource<T>(
  slug: string,
  initialData: T,
  fetcher: CustomerResourceFetcher<T>,
  resourceLabel: string,
): T {
  const { status, customer } = useAuth();
  const [override, setOverride] = useState<OverrideState<T> | null>(null);

  const trimmedSlug = slug.trim();
  const sessionId = customer?.id ?? "authenticated";
  const currentKey =
    status === "authenticated" && trimmedSlug
      ? `${sessionId}:${trimmedSlug}`
      : null;

  useEffect(() => {
    if (!currentKey || !trimmedSlug) {
      return;
    }

    let active = true;
    const controller = new AbortController();

    const loadCustomerData = async () => {
      try {
        const nextData = await fetcher(trimmedSlug, controller.signal);
        if (!active || controller.signal.aborted || nextData === null) {
          return;
        }
        setOverride({ key: currentKey, data: nextData });
      } catch (error) {
        if (!active || controller.signal.aborted || isAbortError(error)) {
          return;
        }
        console.warn(
          `Müşteriye özel ${resourceLabel} verisi alınamadı, sunucu verisi kullanılıyor:`,
          error,
        );
      }
    };

    void loadCustomerData();

    return () => {
      active = false;
      controller.abort();
    };
  }, [currentKey, trimmedSlug, fetcher, resourceLabel]);

  return override !== null && currentKey !== null && override.key === currentKey
    ? override.data
    : initialData;
}

export function useCustomerPricedProduct(
  slug: string,
  initialProduct: Product,
): Product {
  return useCustomerPricedResource(
    slug,
    initialProduct,
    fetchCustomerProduct,
    "ürün",
  );
}

export function useCustomerPricedCollection(
  slug: string,
  initialCollection: CollectionData,
): CollectionData {
  return useCustomerPricedResource(
    slug,
    initialCollection,
    fetchCustomerCollection,
    "koleksiyon",
  );
}
