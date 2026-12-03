import { UploadService } from './upload.service';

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
});
