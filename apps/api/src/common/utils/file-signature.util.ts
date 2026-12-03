import * as fs from 'fs';

export const MAGIC_HEADER_LENGTH = 12;

export const SNIFFABLE_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export const SNIFFABLE_MIME_TYPES = new Set([
  ...SNIFFABLE_IMAGE_MIME_TYPES,
  'application/pdf',
]);

/**
 * Detects an image MIME type from its leading magic bytes.
 * Supports JPEG, PNG, WEBP, and GIF.
 */
export function detectImageMimeType(header: Buffer): string | null {
  if (!header || header.length === 0) {
    return null;
  }

  // JPEG: FF D8 FF
  if (
    header.length >= 3 &&
    header[0] === 0xff &&
    header[1] === 0xd8 &&
    header[2] === 0xff
  ) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    header.length >= 8 &&
    header[0] === 0x89 &&
    header[1] === 0x50 &&
    header[2] === 0x4e &&
    header[3] === 0x47 &&
    header[4] === 0x0d &&
    header[5] === 0x0a &&
    header[6] === 0x1a &&
    header[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WEBP: 'RIFF' .... 'WEBP'
  if (
    header.length >= 12 &&
    header.toString('ascii', 0, 4) === 'RIFF' &&
    header.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }

  // GIF: 'GIF87a' or 'GIF89a'
  if (header.length >= 6) {
    const gifHeader = header.toString('ascii', 0, 6);
    if (gifHeader === 'GIF87a' || gifHeader === 'GIF89a') {
      return 'image/gif';
    }
  }

  return null;
}

/**
 * Detects a supported file MIME type (images + PDF) from its leading magic bytes.
 */
export function detectFileMimeType(header: Buffer): string | null {
  if (!header || header.length === 0) {
    return null;
  }

  // PDF: '%PDF-' (25 50 44 46 2D)
  if (header.length >= 5 && header.toString('ascii', 0, 5) === '%PDF-') {
    return 'application/pdf';
  }

  return detectImageMimeType(header);
}

/**
 * Reads the first `length` bytes from an uploaded Multer file (memory or disk).
 */
export function readFileHeader(
  file: Pick<Express.Multer.File, 'buffer' | 'path'>,
  length: number = MAGIC_HEADER_LENGTH,
): Buffer | null {
  if (Buffer.isBuffer(file.buffer)) {
    return file.buffer.subarray(0, length);
  }

  if (typeof file.path === 'string' && file.path.length > 0) {
    let fd: number | undefined;
    try {
      fd = fs.openSync(file.path, 'r');
      const buffer = Buffer.alloc(length);
      const bytesRead = fs.readSync(fd, buffer, 0, length, 0);
      return buffer.subarray(0, bytesRead);
    } catch {
      return null;
    } finally {
      if (fd !== undefined) {
        try {
          fs.closeSync(fd);
        } catch {
          // Ignore close errors on already-failed descriptors
        }
      }
    }
  }

  return null;
}

/**
 * Safely deletes a temporary diskStorage file if it exists.
 */
export function removeTempFile(filePath?: string): void {
  if (!filePath) {
    return;
  }

  try {
    fs.unlinkSync(filePath);
  } catch {
    // Ignore ENOENT or already-removed temp files
  }
}
