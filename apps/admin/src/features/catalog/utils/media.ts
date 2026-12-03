import type { Product } from '../services/products.service';

export type ProductMediaSource = string | { url?: string; id?: string } | null | undefined;

type ProductWithOptionalMedia = Product & {
  primaryImage?: string | null;
  images?: ProductMediaSource[];
};

export function resolveProductImageUrl(src: ProductMediaSource): string | null {
  if (!src) return null;
  const urlStr = typeof src === 'string' ? src : src.url;
  if (!urlStr) return null;
  if (urlStr.startsWith('http://') || urlStr.startsWith('https://') || urlStr.startsWith('/')) {
    return urlStr;
  }
  const base = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';
  return `${base}/uploads/${urlStr}`;
}

export function getProductPrimaryImage(product: Product): string | null {
  const mediaProduct = product as ProductWithOptionalMedia;
  const fromPrimary = resolveProductImageUrl(mediaProduct.primaryImage);
  if (fromPrimary) return fromPrimary;

  if (Array.isArray(mediaProduct.images) && mediaProduct.images.length > 0) {
    return resolveProductImageUrl(mediaProduct.images[0]);
  }
  return null;
}
