import { NotFoundException } from '@nestjs/common';
import type { Response } from 'express';
import * as fs from 'fs';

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
  fs.createReadStream(filePath).pipe(res);
}
