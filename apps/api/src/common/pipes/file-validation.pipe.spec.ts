import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { FileValidationPipe } from './file-validation.pipe';

const JPEG_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
]);
const WEBP_BYTES = Buffer.concat([
  Buffer.from('RIFF', 'ascii'),
  Buffer.from([0x24, 0x00, 0x00, 0x00]),
  Buffer.from('WEBP', 'ascii'),
]);
const GIF_BYTES = Buffer.from('GIF89a\x01\x00', 'ascii');
const TEXT_BYTES = Buffer.from('<html>not an image</html>', 'utf8');

function createTempDiskFile(
  content: Buffer,
  overrides: Partial<Express.Multer.File> = {},
): Express.Multer.File {
  const tempPath = path.join(
    os.tmpdir(),
    `pipe-test-${Date.now()}-${Math.random().toString(36).slice(2)}.tmp`,
  );
  fs.writeFileSync(tempPath, content);

  return {
    fieldname: 'file',
    originalname: 'photo.png',
    encoding: '7bit',
    mimetype: 'image/png',
    size: content.length,
    destination: os.tmpdir(),
    filename: path.basename(tempPath),
    path: tempPath,
    buffer: undefined as never,
    stream: undefined as never,
    ...overrides,
  };
}

function createMemoryFile(
  content: Buffer,
  overrides: Partial<Express.Multer.File> = {},
): Express.Multer.File {
  return {
    fieldname: 'file',
    originalname: 'photo.png',
    encoding: '7bit',
    mimetype: 'image/png',
    size: content.length,
    destination: '',
    filename: '',
    path: '',
    buffer: content,
    stream: undefined as never,
    ...overrides,
  };
}

describe('FileValidationPipe', () => {
  const createdTempPaths: string[] = [];

  const trackTempFile = (file: Express.Multer.File) => {
    if (file.path) {
      createdTempPaths.push(file.path);
    }
    return file;
  };

  afterEach(() => {
    while (createdTempPaths.length > 0) {
      const filePath = createdTempPaths.pop();
      if (filePath && fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }
  });

  it('accepts valid JPEG, PNG, WEBP, and GIF images from memory and disk', () => {
    const pipe = new FileValidationPipe();

    const jpeg = createMemoryFile(JPEG_BYTES, {
      originalname: 'item.jpg',
      mimetype: 'image/jpeg',
    });
    const png = trackTempFile(
      createTempDiskFile(PNG_BYTES, {
        originalname: 'banner.png',
        mimetype: 'image/png',
      }),
    );
    const webp = trackTempFile(
      createTempDiskFile(WEBP_BYTES, {
        originalname: 'avatar.webp',
        mimetype: 'image/webp',
      }),
    );
    const gif = createMemoryFile(GIF_BYTES, {
      originalname: 'anim.gif',
      mimetype: 'image/gif',
    });

    expect(pipe.transform(jpeg)).toBe(jpeg);
    expect(pipe.transform(png)).toBe(png);
    expect(pipe.transform(webp)).toBe(webp);
    expect(pipe.transform(gif)).toBe(gif);
    expect(fs.existsSync(png.path)).toBe(true);
    expect(fs.existsSync(webp.path)).toBe(true);
  });

  it('continues to allow valid PDF uploads with %PDF- magic bytes', () => {
    const pipe = new FileValidationPipe();
    const pdf = createMemoryFile(Buffer.from('%PDF-1.7\n'), {
      originalname: 'invoice.pdf',
      mimetype: 'application/pdf',
    });

    expect(pipe.transform(pdf)).toBe(pdf);
  });

  it('rejects non-PDF payload spoofed as application/pdf and removes disk temp file', () => {
    const pipe = new FileValidationPipe();
    const spoofedPdf = trackTempFile(
      createTempDiskFile(TEXT_BYTES, {
        originalname: 'invoice.pdf',
        mimetype: 'application/pdf',
      }),
    );

    expect(() => pipe.transform(spoofedPdf)).toThrow(BadRequestException);
    expect(fs.existsSync(spoofedPdf.path)).toBe(false);
  });

  it('rejects PNG payload spoofed as application/pdf', () => {
    const pipe = new FileValidationPipe();
    const pngAsPdf = createMemoryFile(PNG_BYTES, {
      originalname: 'fake.pdf',
      mimetype: 'application/pdf',
    });

    expect(() => pipe.transform(pngAsPdf)).toThrow(BadRequestException);
  });

  it('rejects non-image payload spoofed as PNG and removes disk temp file', () => {
    const pipe = new FileValidationPipe({
      maxSizeMB: 2,
      allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    });
    const spoofed = trackTempFile(
      createTempDiskFile(TEXT_BYTES, {
        originalname: 'evil.png',
        mimetype: 'image/png',
      }),
    );

    expect(() => pipe.transform(spoofed)).toThrow(BadRequestException);
    expect(fs.existsSync(spoofed.path)).toBe(false);
  });

  it('rejects PNG payload disguised as JPEG and removes disk temp file', () => {
    const pipe = new FileValidationPipe();
    const mismatched = trackTempFile(
      createTempDiskFile(PNG_BYTES, {
        originalname: 'fake.jpg',
        mimetype: 'image/jpeg',
      }),
    );

    expect(() => pipe.transform(mismatched)).toThrow(BadRequestException);
    expect(fs.existsSync(mismatched.path)).toBe(false);
  });

  it('rejects mismatched extension and removes disk temp file', () => {
    const pipe = new FileValidationPipe();
    const badExt = trackTempFile(
      createTempDiskFile(JPEG_BYTES, {
        originalname: 'image.png',
        mimetype: 'image/jpeg',
      }),
    );

    expect(() => pipe.transform(badExt)).toThrow(BadRequestException);
    expect(fs.existsSync(badExt.path)).toBe(false);
  });

  it('throws PayloadTooLargeException (413) and deletes disk temp file when size exceeds limit', () => {
    const pipe = new FileValidationPipe({ maxSizeMB: 2 });
    const oversized = trackTempFile(
      createTempDiskFile(PNG_BYTES, {
        originalname: 'huge.png',
        mimetype: 'image/png',
        size: 3 * 1024 * 1024,
      }),
    );

    expect(() => pipe.transform(oversized)).toThrow(PayloadTooLargeException);
    expect(fs.existsSync(oversized.path)).toBe(false);
  });

  it('deletes all temp files in a multi-file batch if any single file fails validation', () => {
    const pipe = new FileValidationPipe();
    const validFile = trackTempFile(
      createTempDiskFile(JPEG_BYTES, {
        originalname: 'ok.jpg',
        mimetype: 'image/jpeg',
      }),
    );
    const spoofedFile = trackTempFile(
      createTempDiskFile(TEXT_BYTES, {
        originalname: 'spoof.jpg',
        mimetype: 'image/jpeg',
      }),
    );

    expect(() => pipe.transform([validFile, spoofedFile])).toThrow(
      BadRequestException,
    );
    expect(fs.existsSync(validFile.path)).toBe(false);
    expect(fs.existsSync(spoofedFile.path)).toBe(false);
  });

  it('allows opting out of magic-byte verification when verifyMagicBytes is false', () => {
    const pipe = new FileValidationPipe({ verifyMagicBytes: false });
    const file = createMemoryFile(TEXT_BYTES, {
      originalname: 'raw.png',
      mimetype: 'image/png',
    });

    expect(pipe.transform(file)).toBe(file);
  });
});
