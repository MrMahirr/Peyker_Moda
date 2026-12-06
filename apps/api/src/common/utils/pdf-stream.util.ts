import { Logger, NotFoundException } from '@nestjs/common';
import type { Response } from 'express';
import * as fs from 'fs';

const logger = new Logger('PdfStreamUtil');

export function sanitizePdfFilenameSegment(value: string): string {
  const sanitized = value.replace(/[^A-Za-z0-9_-]/g, '');
  return sanitized || 'belge';
}

export function streamPdfFile(
  res: Response,
  filePath: string,
  downloadFilename: string,
): void {
  if (!fs.existsSync(filePath)) {
    throw new NotFoundException('Fatura PDF dosyası bulunamadı');
  }

  const safeFilename = downloadFilename.replace(/["\r\n]/g, '');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${safeFilename}"`,
  );

  const stream = fs.createReadStream(filePath);
  stream.on('error', (err) => {
    logger.error(
      `PDF akışı sırasında hata oluştu (${filePath}): ${err.message}`,
      err.stack,
    );
    if (!res.headersSent) {
      if (typeof res.removeHeader === 'function') {
        res.removeHeader('Content-Disposition');
      }
      res.status(500).json({
        statusCode: 500,
        message: 'PDF dosyası okunamadı',
      });
    } else {
      res.destroy();
    }
  });
  stream.pipe(res);
}
