import api from '../../../lib/axios';
import { Banner, PageHeader, PageSlug } from '../types/content.types';

export interface BannerPayload {
  title?: string;
  subtitle?: string;
  imageUrl?: string;
  linkUrl?: string;
  ctaText?: string;
  ctaLink?: string;
  position?: number;
  isActive?: boolean;
}

export interface PageHeaderPayload {
  title?: string;
  subtitle?: string;
  imageUrl?: string;
  iconName?: string;
  isActive?: boolean;
}

export function toBannerPayload(data: Partial<Banner>): BannerPayload {
  const payload: BannerPayload = {};

  if (data.title !== undefined && data.title !== null) {
    payload.title = String(data.title);
  }

  if (data.subtitle !== undefined && data.subtitle !== null) {
    payload.subtitle = String(data.subtitle);
  }

  if (data.imageUrl !== undefined && data.imageUrl !== null) {
    payload.imageUrl = String(data.imageUrl);
  }

  if (data.linkUrl !== undefined && data.linkUrl !== null) {
    payload.linkUrl = String(data.linkUrl);
  }

  if (data.ctaText !== undefined && data.ctaText !== null) {
    payload.ctaText = String(data.ctaText);
  }

  if (data.ctaLink !== undefined && data.ctaLink !== null) {
    payload.ctaLink = String(data.ctaLink);
  }

  if (data.position !== undefined && data.position !== null) {
    const raw = typeof data.position === 'string' ? (data.position as string).trim() : data.position;
    if (raw !== '') {
      const parsed = Math.trunc(Number(raw));
      if (!Number.isNaN(parsed) && Number.isFinite(parsed)) {
        payload.position = parsed;
      }
    }
  }

  if (data.isActive !== undefined && data.isActive !== null) {
    payload.isActive = Boolean(data.isActive);
  }

  return payload;
}

export function toPageHeaderPayload(data: Partial<PageHeader>): PageHeaderPayload {
  const payload: PageHeaderPayload = {};

  if (data.title !== undefined && data.title !== null) {
    payload.title = String(data.title);
  }

  if (data.subtitle !== undefined && data.subtitle !== null) {
    payload.subtitle = String(data.subtitle);
  }

  if (data.imageUrl !== undefined && data.imageUrl !== null) {
    payload.imageUrl = String(data.imageUrl);
  }

  if (data.iconName !== undefined && data.iconName !== null) {
    payload.iconName = String(data.iconName);
  }

  if (data.isActive !== undefined && data.isActive !== null) {
    payload.isActive = Boolean(data.isActive);
  }

  return payload;
}

export const bannerService = {
  getAll: async () => {
    const response = await api.get('/banners');
    return response.data.data;
  },
  create: async (data: Partial<Banner>) => {
    const payload = toBannerPayload(data);
    const response = await api.post('/banners', payload);
    return response.data.data;
  },
  update: async (id: string, data: Partial<Banner>) => {
    const payload = toBannerPayload(data);
    const response = await api.patch(`/banners/${id}`, payload);
    return response.data.data;
  },
  delete: async (id: string) => {
    const response = await api.delete(`/banners/${id}`);
    return response.data.data;
  }
};

export const pageHeaderService = {
  getAll: async () => {
    const response = await api.get('/banners/page-headers/all');
    return response.data.data;
  },
  upsert: async (pageSlug: PageSlug | string, data: Partial<PageHeader>) => {
    const payload = toPageHeaderPayload(data);
    const response = await api.put(`/banners/page-headers/${pageSlug}`, payload);
    return response.data.data;
  }
};
