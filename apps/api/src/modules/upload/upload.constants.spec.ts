import { BadRequestException } from '@nestjs/common';
import {
  PUBLIC_UPLOAD_FOLDERS,
  UploadFolder,
  validatePublicUploadFolder,
  validateUploadFolder,
} from './upload.constants';

describe('upload folder validation', () => {
  it('allows admin-facing folders on general upload endpoints', () => {
    for (const folder of [
      'products',
      'collections',
      'categories',
      'banners',
      'cms',
      'homepage',
      'page-headers',
      'media',
      'general',
    ]) {
      expect(PUBLIC_UPLOAD_FOLDERS.has(folder)).toBe(true);
      expect(validatePublicUploadFolder(folder)).toBe(folder);
    }
  });

  it.each([UploadFolder.INVOICES, UploadFolder.AVATARS, UploadFolder.QA])(
    'rejects system folder %s on general endpoints while keeping it available to internal services',
    (folder) => {
      expect(() => validatePublicUploadFolder(folder)).toThrow(
        BadRequestException,
      );
      expect(validateUploadFolder(folder)).toBe(folder);
    },
  );
});
