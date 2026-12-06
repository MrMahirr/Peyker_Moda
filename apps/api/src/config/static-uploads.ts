import type { NextFunction, Request, Response } from 'express';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { join, posix } from 'path';

export const PUBLIC_UPLOAD_DIRS = ['products', 'categories', 'users'] as const;

/**
 * `/uploads/invoices` altındaki özel fatura dosyalarına statik erişimi tespit eder
 * (URL-encoded ve normalize edilmemiş traversal yolları dahil).
 */
export function isBlockedUploadPath(requestPath: string): boolean {
  let decodedPath = requestPath || '';
  try {
    decodedPath = decodeURIComponent(decodedPath);
  } catch {
    // Geçersiz URI kodlamasında ham yol üzerinden devam et
  }

  const normalizedPath = posix.normalize(decodedPath.replace(/\\/g, '/'));
  return /^(\/api)?\/uploads\/invoices(\/|$)/i.test(normalizedPath);
}

export function createBlockPrivateUploadsMiddleware() {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (isBlockedUploadPath(req.path || req.url || '')) {
      res.status(404).json({
        success: false,
        error: 'Not Found',
        statusCode: 404,
        message: ['Kaynak bulunamadı'],
      });
      return;
    }
    next();
  };
}

/**
 * Yalnızca kamuya açık medya alt dizinlerini (products, categories, users) statik servis eder.
 * `uploads/invoices` kesinlikle statik servis edilmez ve ek koruma middleware'i ile 404 döner.
 */
export function registerPublicStaticUploads(
  app: NestExpressApplication,
  uploadsRootDir: string,
): void {
  app.use(createBlockPrivateUploadsMiddleware());

  for (const dir of PUBLIC_UPLOAD_DIRS) {
    app.useStaticAssets(join(uploadsRootDir, dir), {
      prefix: `/uploads/${dir}/`,
    });
  }
}
