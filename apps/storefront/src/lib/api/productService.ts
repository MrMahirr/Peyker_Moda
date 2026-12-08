import { getAuthHeaders } from "./authStorage";
import { API_BASE_URL } from "./config";
import { assertResponseOk, safeParseJson, unwrapApiData } from "./http";
import { mapProduct } from "./productMapper";
import {
  AttributeResponse,
  CollectionData,
  CollectionSummary,
  Product,
  ProductListResult,
  ProductPriceRange,
  ProductQueryParams,
} from "./types";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ProductRequestOptions {
  signal?: AbortSignal;
}

const buildProductSearchParams = (params?: ProductQueryParams) => {
  const searchParams = new URLSearchParams();

  if (params?.categorySlug) {
    if (UUID_PATTERN.test(params.categorySlug)) {
      searchParams.append("categoryId", params.categorySlug);
    } else {
      searchParams.append("categorySlug", params.categorySlug);
    }
  }

  if (params?.search) searchParams.append("search", params.search);
  if (params?.page) searchParams.append("page", String(params.page));
  if (params?.limit) searchParams.append("limit", String(params.limit));
  if (params?.sortBy) searchParams.append("sort", params.sortBy);
  if (params?.onSale) searchParams.append("onSale", "true");
  if (params?.sizes?.length) {
    searchParams.append("sizes", params.sizes.join(","));
  }
  if (params?.colors?.length) {
    searchParams.append("colors", params.colors.join(","));
  }
  if (typeof params?.minPrice === "number" && Number.isFinite(params.minPrice)) {
    searchParams.append("minPrice", String(params.minPrice));
  }
  if (typeof params?.maxPrice === "number" && Number.isFinite(params.maxPrice)) {
    searchParams.append("maxPrice", String(params.maxPrice));
  }

  return searchParams;
};

const parsePriceRange = (raw: unknown): ProductPriceRange | null => {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const min = Number(record.min);
  const max = Number(record.max);
  if (!Number.isFinite(min) || !Number.isFinite(max)) return null;
  return { min, max };
};

const fetchProductList = async (
  url: string,
  fallbackError: string,
  options?: ProductRequestOptions,
): Promise<Product[]> => {
  const response = await fetch(url, {
    headers: getAuthHeaders(),
    signal: options?.signal,
  });
  const raw = await safeParseJson(response);
  assertResponseOk(response, raw, fallbackError);

  const items = unwrapApiData<unknown[]>(raw);
  return Array.isArray(items) ? items.map(mapProduct) : [];
};

export const productService = {
  async getProducts(
    params?: ProductQueryParams,
    options?: ProductRequestOptions,
  ): Promise<ProductListResult> {
    const searchParams = buildProductSearchParams(params);
    const response = await fetch(
      `${API_BASE_URL}/store/products?${searchParams}`,
      {
        headers: getAuthHeaders(),
        signal: options?.signal,
      },
    );

    const raw = (await safeParseJson(response)) as {
      data?: unknown[];
      meta?: {
        total?: number;
        page?: number;
        totalPages?: number;
        priceRange?: unknown;
      };
      priceRange?: unknown;
    } | null;

    assertResponseOk(response, raw, "Ürünler yüklenemedi.");

    const products = Array.isArray(raw?.data) ? raw.data.map(mapProduct) : [];
    const priceRange = parsePriceRange(
      raw?.meta?.priceRange ?? raw?.priceRange,
    );

    return {
      products,
      total: Number(raw?.meta?.total ?? products.length),
      page: Number(raw?.meta?.page ?? params?.page ?? 1),
      totalPages: Math.max(1, Number(raw?.meta?.totalPages ?? 1)),
      priceRange,
    };
  },

  async getProductBySlug(
    slug: string,
    options?: ProductRequestOptions,
  ): Promise<Product | null> {
    const response = await fetch(
      `${API_BASE_URL}/store/products/${encodeURIComponent(slug)}`,
      {
        headers: getAuthHeaders(),
        signal: options?.signal,
      },
    );

    if (response.status === 404) {
      return null;
    }

    const raw = await safeParseJson(response);
    assertResponseOk(response, raw, "Ürün bilgileri yüklenemedi.");

    const data = unwrapApiData<unknown>(raw);
    return data ? mapProduct(data) : null;
  },

  async recordProductView(slug: string): Promise<void> {
    if (!slug) return;
    try {
      await fetch(
        `${API_BASE_URL}/store/products/${encodeURIComponent(slug)}/view`,
        {
          method: "POST",
          headers: getAuthHeaders(),
          cache: "no-store",
        },
      );
    } catch {
      // Silent by contract
    }
  },

  async getSaleProducts(options?: ProductRequestOptions): Promise<Product[]> {
    return fetchProductList(
      `${API_BASE_URL}/store/products?onSale=true&limit=8`,
      "İndirimli ürünler yüklenemedi.",
      options,
    );
  },

  async getTopProducts(
    limit = 10,
    options?: ProductRequestOptions,
  ): Promise<Product[]> {
    return fetchProductList(
      `${API_BASE_URL}/store/products?sort=bestseller&limit=${limit}`,
      "Çok satan ürünler yüklenemedi.",
      options,
    );
  },

  async getNewArrivals(
    limit = 8,
    options?: ProductRequestOptions,
  ): Promise<Product[]> {
    return fetchProductList(
      `${API_BASE_URL}/store/products?sort=newest&limit=${limit}`,
      "Yeni gelen ürünler yüklenemedi.",
      options,
    );
  },

  async getCollections(
    options?: ProductRequestOptions,
  ): Promise<CollectionSummary[]> {
    const response = await fetch(`${API_BASE_URL}/store/collections`, {
      signal: options?.signal,
    });
    const raw = await safeParseJson(response);
    assertResponseOk(response, raw, "Koleksiyonlar yüklenemedi.");

    const data = unwrapApiData<CollectionSummary[]>(raw);
    return Array.isArray(data) ? data : [];
  },

  async getCollectionBySlug(
    slug: string,
    options?: ProductRequestOptions,
  ): Promise<CollectionData | null> {
    const response = await fetch(
      `${API_BASE_URL}/store/collections/${encodeURIComponent(slug)}`,
      {
        headers: getAuthHeaders(),
        signal: options?.signal,
      },
    );

    if (response.status === 404) {
      return null;
    }

    const raw = await safeParseJson(response);
    assertResponseOk(response, raw, "Koleksiyon bilgileri yüklenemedi.");

    const data = unwrapApiData<CollectionData>(raw);
    if (!data) return null;

    return {
      ...data,
      products: Array.isArray(data.products)
        ? data.products.map(mapProduct)
        : [],
    };
  },

  async getAttributes(
    categorySlug?: string,
    options?: ProductRequestOptions,
  ): Promise<AttributeResponse> {
    const url = categorySlug
      ? `${API_BASE_URL}/store/attributes?categorySlug=${encodeURIComponent(categorySlug)}`
      : `${API_BASE_URL}/store/attributes`;
    const response = await fetch(url, { signal: options?.signal });
    const raw = await safeParseJson(response);
    assertResponseOk(response, raw, "Filtre seçenekleri yüklenemedi.");

    const data = unwrapApiData<AttributeResponse>(raw);
    return {
      sizes: Array.isArray(data?.sizes) ? data.sizes : [],
      colors: Array.isArray(data?.colors) ? data.colors : [],
    };
  },
};
