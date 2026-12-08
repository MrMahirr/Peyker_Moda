import { join } from 'path';
import type { NextFunction, Request, Response } from 'express';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  PUBLIC_UPLOAD_DIRS,
  createBlockPrivateUploadsMiddleware,
  isBlockedUploadPath,
  registerPublicStaticUploads,
} from './static-uploads';

describe('static-uploads security (A7)', () => {
  describe('isBlockedUploadPath', () => {
    it('blocks direct, uppercase, URL-encoded, and traversal paths targeting uploads/invoices', () => {
      expect(isBlockedUploadPath('/uploads/invoices/fatura-1.pdf')).toBe(true);
      expect(isBlockedUploadPath('/uploads/invoices')).toBe(true);
      expect(isBlockedUploadPath('/uploads/INVOICES/secret.pdf')).toBe(true);
      expect(isBlockedUploadPath('/uploads/%69nvoices/secret.pdf')).toBe(true);
      expect(
        isBlockedUploadPath('/uploads/products/../invoices/secret.pdf'),
      ).toBe(true);
      expect(isBlockedUploadPath('/api/uploads/invoices/secret.pdf')).toBe(
        true,
      );
    });

    it('allows public upload paths such as products, categories, and users', () => {
      expect(isBlockedUploadPath('/uploads/products/img-1.jpg')).toBe(false);
      expect(isBlockedUploadPath('/uploads/categories/cat-1.png')).toBe(false);
      expect(isBlockedUploadPath('/uploads/users/avatar.png')).toBe(false);
      expect(isBlockedUploadPath('/api/store/orders/123/invoice/pdf')).toBe(
        false,
      );
    });
  });

  describe('createBlockPrivateUploadsMiddleware', () => {
    it('returns 404 JSON for /uploads/invoices requests and never calls next', () => {
      const middleware = createBlockPrivateUploadsMiddleware();
      const json = jest.fn();
      const status = jest.fn().mockReturnValue({ json });
      const next = jest.fn() as unknown as NextFunction;

      middleware(
        { path: '/uploads/invoices/invoice-1.pdf' } as Request,
        { status } as unknown as Response,
        next,
      );

      expect(status).toHaveBeenCalledWith(404);
      expect(json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          statusCode: 404,
        }),
      );
      expect(next).not.toHaveBeenCalled();
    });

    it('calls next() for public product images', () => {
      const middleware = createBlockPrivateUploadsMiddleware();
      const status = jest.fn();
      const next = jest.fn() as unknown as NextFunction;

      middleware(
        { path: '/uploads/products/photo.jpg' } as Request,
        { status } as unknown as Response,
        next,
      );

      expect(next).toHaveBeenCalledTimes(1);
      expect(status).not.toHaveBeenCalled();
    });
  });

  describe('registerPublicStaticUploads', () => {
    it('mounts static assets only for public directories and never for invoices or root uploads', () => {
      const app = {
        use: jest.fn(),
        useStaticAssets: jest.fn(),
      } as unknown as NestExpressApplication;

      registerPublicStaticUploads(app, '/srv/app/uploads');

      expect(app.use).toHaveBeenCalledTimes(1);
      expect(app.useStaticAssets).toHaveBeenCalledTimes(
        PUBLIC_UPLOAD_DIRS.length,
      );

      for (const dir of PUBLIC_UPLOAD_DIRS) {
        expect(app.useStaticAssets).toHaveBeenCalledWith(
          join('/srv/app/uploads', dir),
          { prefix: `/uploads/${dir}/` },
        );
      }

      const mountedPrefixes = (app.useStaticAssets as jest.Mock).mock.calls.map(
        (call) => call[1].prefix,
      );
      expect(mountedPrefixes).not.toContain('/uploads/');
      expect(mountedPrefixes).not.toContain('/uploads/invoices/');
    });
  });
});
