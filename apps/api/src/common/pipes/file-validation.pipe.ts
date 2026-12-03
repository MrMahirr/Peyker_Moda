import {
  Injectable,
  PipeTransform,
  BadRequestException,
  PayloadTooLargeException,
} from '@nestjs/common';
import * as path from 'path';
import {
  detectImageMimeType,
  readFileHeader,
  removeTempFile,
  SNIFFABLE_IMAGE_MIME_TYPES,
} from '../utils/file-signature.util';

export interface FileValidationOptions {
  maxSizeMB?: number;
  allowedMimeTypes?: string[];
  verifyMagicBytes?: boolean;
}

const VALID_EXTENSIONS: Record<string, string[]> = {
  'image/jpeg': ['.jpeg', '.jpg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
  'image/gif': ['.gif'],
  'application/pdf': ['.pdf'],
};

@Injectable()
export class FileValidationPipe implements PipeTransform {
  private readonly defaultOptions: Required<FileValidationOptions> = {
    maxSizeMB: 5,
    allowedMimeTypes: [
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif',
      'application/pdf',
    ],
    verifyMagicBytes: true,
  };

  private readonly options: Required<FileValidationOptions>;

  constructor(options?: FileValidationOptions) {
    this.options = { ...this.defaultOptions, ...options };
  }

  transform(value: Express.Multer.File | Express.Multer.File[]) {
    if (!value) {
      throw new BadRequestException('Dosya bulunamadı');
    }

    const files = Array.isArray(value) ? value : [value];
    if (files.length === 0) {
      throw new BadRequestException('Dosya bulunamadı');
    }

    try {
      for (const file of files) {
        this.validateFile(file);
      }
    } catch (error) {
      this.cleanupTempFiles(files);
      throw error;
    }

    return value;
  }

  private validateFile(file: Express.Multer.File) {
    if (!file || !file.mimetype) {
      throw new BadRequestException('Bozuk dosya formatı');
    }

    // 1. MIME Tipi Doğrulama
    if (!this.options.allowedMimeTypes.includes(file.mimetype)) {
      throw new BadRequestException(
        `Geçersiz dosya tipi (${file.originalname}). İzin verilenler: ${this.options.allowedMimeTypes.join(', ')}`,
      );
    }

    // 2. Ext (Uzantı) Doğrulama (Basic File Spoofing Protection)
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedExts = VALID_EXTENSIONS[file.mimetype] || [];
    if (allowedExts.length > 0 && !allowedExts.includes(ext)) {
      throw new BadRequestException(
        `Dosya uzantısı, içeriği (MIME) ile uyuşmuyor: ${file.originalname}`,
      );
    }

    // 3. Boyut Doğrulama
    const maxBytes = this.options.maxSizeMB * 1024 * 1024;
    if (file.size > maxBytes) {
      throw new PayloadTooLargeException(
        `Dosya boyutu çok büyük (${file.originalname}). Maksimum sınır: ${this.options.maxSizeMB}MB`,
      );
    }

    // 4. Magic-Byte (Dosya İmzası) Doğrulama
    if (
      this.options.verifyMagicBytes &&
      SNIFFABLE_IMAGE_MIME_TYPES.has(file.mimetype)
    ) {
      const header = readFileHeader(file);
      const detectedMime = header ? detectImageMimeType(header) : null;
      if (!detectedMime || detectedMime !== file.mimetype) {
        throw new BadRequestException(
          `Dosya içeriği bildirilen görsel formatı ile uyuşmuyor: ${file.originalname}`,
        );
      }
    }
  }

  private cleanupTempFiles(files: Express.Multer.File[]) {
    for (const file of files) {
      removeTempFile(file?.path);
    }
  }
}
