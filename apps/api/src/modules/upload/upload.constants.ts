import { BadRequestException } from '@nestjs/common';

export enum UploadFolder {
  GENERAL = 'general',
  PRODUCTS = 'products',
  COLLECTIONS = 'collections',
  CATEGORIES = 'categories',
  BANNERS = 'banners',
  CMS = 'cms',
  HOMEPAGE = 'homepage',
  PAGE_HEADERS = 'page-headers',
  MEDIA = 'media',
  INVOICES = 'invoices',
  AVATARS = 'avatars',
  QA = 'qa',
}

export const ALLOWED_UPLOAD_FOLDERS = new Set<string>(
  Object.values(UploadFolder),
);

export function validateUploadFolder(
  folder: string | undefined,
  defaultFolder: UploadFolder = UploadFolder.GENERAL,
): UploadFolder {
  if (folder === undefined || folder === '') {
    return defaultFolder;
  }

  const trimmed = folder.trim();
  if (
    !trimmed ||
    trimmed.includes('..') ||
    trimmed.startsWith('/') ||
    trimmed.includes('/') ||
    trimmed.includes('\\') ||
    !ALLOWED_UPLOAD_FOLDERS.has(trimmed)
  ) {
    throw new BadRequestException(
      `Geçersiz yükleme klasörü: '${folder}'. İzin verilen klasörler: ${Array.from(ALLOWED_UPLOAD_FOLDERS).join(', ')}`,
    );
  }

  return trimmed as UploadFolder;
}
