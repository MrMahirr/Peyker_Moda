import { BadRequestException } from '@nestjs/common';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { UploadService } from './upload.service';
import { UploadController } from './upload.controller';
import { UploadFolder, validateUploadFolder } from './upload.constants';

describe('UploadService', () => {
  const createService = (baseUrl = 'http://localhost:9000/peyker-media') => {
    const configServiceMock = {
      get: jest.fn((key: string, defaultValue?: string) => {
        if (key === 'UPLOAD_BASE_URL') return baseUrl;
        return defaultValue;
      }),
    };
    const prismaMock = {
      media: {
        create: jest.fn(),
        findUnique: jest.fn(),
        delete: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
      },
    };

    return new UploadService(configServiceMock as never, prismaMock as never);
  };

  describe('extractKeyFromUrl', () => {
    it('extracts managed key under avatars/ prefix', () => {
      const service = createService('http://localhost:9000/peyker-media/');

      expect(
        service.extractKeyFromUrl(
          'http://localhost:9000/peyker-media/avatars/123-abc.webp?v=2',
          'avatars/',
        ),
      ).toBe('avatars/123-abc.webp');
    });

    it('returns null for external URLs even if path contains avatars/', () => {
      const service = createService();

      expect(
        service.extractKeyFromUrl(
          'https://evil.example/peyker-media/avatars/victim.png',
          'avatars/',
        ),
      ).toBeNull();
    });

    it('returns null when key is outside required prefix or contains path traversal', () => {
      const service = createService();

      expect(
        service.extractKeyFromUrl(
          'http://localhost:9000/peyker-media/products/123.png',
          'avatars/',
        ),
      ).toBeNull();

      expect(
        service.extractKeyFromUrl(
          'http://localhost:9000/peyker-media/avatars/../products/123.png',
          'avatars/',
        ),
      ).toBeNull();

      expect(
        service.extractKeyFromUrl(
          'http://localhost:9000/peyker-media/avatars/',
          'avatars/',
        ),
      ).toBeNull();
    });
  });

  describe('folder whitelist validation', () => {
    it('accepts all whitelisted folders and falls back to default when omitted', () => {
      expect(validateUploadFolder(undefined, UploadFolder.PRODUCTS)).toBe(
        UploadFolder.PRODUCTS,
      );
      expect(validateUploadFolder('', UploadFolder.GENERAL)).toBe(
        UploadFolder.GENERAL,
      );

      for (const folder of Object.values(UploadFolder)) {
        expect(validateUploadFolder(folder)).toBe(folder);
      }
    });

    it('rejects unknown folders, path traversal, and leading slashes with BadRequestException', () => {
      const invalidFolders = [
        '../etc',
        '..',
        'products/../avatars',
        '/products',
        'products/nested',
        'products\\nested',
        'arbitrary-folder',
      ];

      for (const invalid of invalidFolders) {
        expect(() => validateUploadFolder(invalid)).toThrow(
          BadRequestException,
        );
      }
    });

    it('rejects invalid folder in uploadFile and cleans up temp file', async () => {
      const service = createService();
      const tempPath = path.join(
        os.tmpdir(),
        `upload-folder-test-${Date.now()}.png`,
      );
      fs.writeFileSync(tempPath, Buffer.from('test'));

      const file = {
        originalname: 'test.png',
        mimetype: 'image/png',
        size: 4,
        path: tempPath,
      } as Express.Multer.File;

      await expect(service.uploadFile(file, '../evil')).rejects.toThrow(
        BadRequestException,
      );
      expect(fs.existsSync(tempPath)).toBe(false);
    });

    it('rejects invalid folder in uploadMultiple and cleans up all temp files', async () => {
      const service = createService();
      const tempPath = path.join(
        os.tmpdir(),
        `upload-multi-folder-test-${Date.now()}.png`,
      );
      fs.writeFileSync(tempPath, Buffer.from('test'));

      const file = {
        originalname: 'test.png',
        mimetype: 'image/png',
        size: 4,
        path: tempPath,
      } as Express.Multer.File;

      await expect(service.uploadMultiple([file], '/products')).rejects.toThrow(
        BadRequestException,
      );
      expect(fs.existsSync(tempPath)).toBe(false);
    });

    it('rejects invalid folder in UploadController.uploadSingle and deleteByPath', async () => {
      const uploadServiceMock = {
        uploadFile: jest.fn(),
        uploadMultiple: jest.fn(),
        deleteByKey: jest.fn(),
      };
      const controller = new UploadController(uploadServiceMock as never);
      const file = {
        originalname: 'test.png',
        mimetype: 'image/png',
        size: 4,
        path: '',
      } as Express.Multer.File;

      await expect(controller.uploadSingle(file, '../secret')).rejects.toThrow(
        BadRequestException,
      );
      expect(uploadServiceMock.uploadFile).not.toHaveBeenCalled();

      await expect(
        controller.deleteByPath('../secret', 'a.png'),
      ).rejects.toThrow(BadRequestException);
      await expect(
        controller.deleteByPath('products', '../a.png'),
      ).rejects.toThrow(BadRequestException);
      expect(uploadServiceMock.deleteByKey).not.toHaveBeenCalled();
    });
  });

  describe('deletePublicFile', () => {
    it('rejects deleting a system folder media record by id', async () => {
      const service = createService();
      const prisma = (service as any).prisma;
      prisma.media.findUnique.mockResolvedValue({
        id: 'invoice-media',
        folder: UploadFolder.INVOICES,
      });
      const deleteFile = jest.spyOn(service, 'deleteFile');

      await expect(service.deletePublicFile('invoice-media')).rejects.toThrow(
        BadRequestException,
      );
      expect(deleteFile).not.toHaveBeenCalled();
    });
  });
});
