import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  detectFileMimeType,
  detectImageMimeType,
  readFileHeader,
  removeTempFile,
} from './file-signature.util';

describe('file-signature.util', () => {
  const JPEG_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  const PNG_BYTES = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
  ]);
  const WEBP_BYTES = Buffer.concat([
    Buffer.from('RIFF', 'ascii'),
    Buffer.from([0x24, 0x00, 0x00, 0x00]),
    Buffer.from('WEBP', 'ascii'),
    Buffer.from('VP8 ', 'ascii'),
  ]);
  const GIF87A_BYTES = Buffer.from('GIF87a\x01\x00', 'ascii');
  const GIF89A_BYTES = Buffer.from('GIF89a\x01\x00', 'ascii');

  describe('detectImageMimeType', () => {
    it('detects JPEG signature', () => {
      expect(detectImageMimeType(JPEG_BYTES)).toBe('image/jpeg');
    });

    it('detects PNG signature', () => {
      expect(detectImageMimeType(PNG_BYTES)).toBe('image/png');
    });

    it('detects WEBP signature', () => {
      expect(detectImageMimeType(WEBP_BYTES)).toBe('image/webp');
    });

    it('detects GIF87a and GIF89a signatures', () => {
      expect(detectImageMimeType(GIF87A_BYTES)).toBe('image/gif');
      expect(detectImageMimeType(GIF89A_BYTES)).toBe('image/gif');
    });

    it('returns null for RIFF containers that are not WEBP (e.g. WAV)', () => {
      const wavBytes = Buffer.concat([
        Buffer.from('RIFF', 'ascii'),
        Buffer.from([0x24, 0x00, 0x00, 0x00]),
        Buffer.from('WAVE', 'ascii'),
      ]);
      expect(detectImageMimeType(wavBytes)).toBeNull();
    });

    it('returns null for truncated headers, text, HTML/SVG, or empty buffers', () => {
      expect(detectImageMimeType(Buffer.alloc(0))).toBeNull();
      expect(detectImageMimeType(Buffer.from([0xff, 0xd8]))).toBeNull();
      expect(detectImageMimeType(PNG_BYTES.subarray(0, 7))).toBeNull();
      expect(detectImageMimeType(WEBP_BYTES.subarray(0, 11))).toBeNull();
      expect(detectImageMimeType(Buffer.from('<svg></svg>'))).toBeNull();
      expect(detectImageMimeType(Buffer.from('hello world'))).toBeNull();
    });
  });

  describe('detectFileMimeType', () => {
    it('detects PDF signature (%PDF-)', () => {
      expect(detectFileMimeType(Buffer.from('%PDF-1.7\n', 'ascii'))).toBe(
        'application/pdf',
      );
      expect(detectFileMimeType(Buffer.from('%PDF-1.4\r\n', 'ascii'))).toBe(
        'application/pdf',
      );
    });

    it('detects supported image signatures via detectFileMimeType', () => {
      expect(detectFileMimeType(JPEG_BYTES)).toBe('image/jpeg');
      expect(detectFileMimeType(PNG_BYTES)).toBe('image/png');
      expect(detectFileMimeType(WEBP_BYTES)).toBe('image/webp');
      expect(detectFileMimeType(GIF89A_BYTES)).toBe('image/gif');
    });

    it('returns null for truncated or spoofed PDF headers', () => {
      expect(detectFileMimeType(Buffer.from('%PDF', 'ascii'))).toBeNull();
      expect(detectFileMimeType(Buffer.from(' %PDF-1.7', 'ascii'))).toBeNull();
      expect(detectFileMimeType(Buffer.from('<html></html>'))).toBeNull();
      expect(detectFileMimeType(Buffer.alloc(0))).toBeNull();
    });
  });

  describe('readFileHeader & removeTempFile', () => {
    it('reads leading bytes from memory buffer', () => {
      const header = readFileHeader({
        buffer: WEBP_BYTES,
        path: '',
      });
      expect(header).toEqual(WEBP_BYTES.subarray(0, 12));
    });

    it('reads leading bytes from diskStorage file path and removes it cleanly', () => {
      const tempPath = path.join(
        os.tmpdir(),
        `sig-test-${Date.now()}-${Math.random().toString(36).slice(2)}.png`,
      );
      fs.writeFileSync(tempPath, PNG_BYTES);

      try {
        const header = readFileHeader({
          buffer: undefined as never,
          path: tempPath,
        });
        expect(header).toEqual(PNG_BYTES);
      } finally {
        removeTempFile(tempPath);
      }

      expect(fs.existsSync(tempPath)).toBe(false);
    });

    it('returns null when disk file cannot be opened', () => {
      const header = readFileHeader({
        buffer: undefined as never,
        path: path.join(os.tmpdir(), 'non-existent-file-signature-test.bin'),
      });
      expect(header).toBeNull();
    });
  });
});
