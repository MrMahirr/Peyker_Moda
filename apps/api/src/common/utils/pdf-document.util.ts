import * as fs from 'fs';
import * as path from 'path';

export const PDF_FONT_REGULAR = 'Roboto';
export const PDF_FONT_BOLD = 'Roboto-Bold';

export function resolvePdfFontsDir(): string {
  const cwdFonts = path.join(process.cwd(), 'fonts');
  if (fs.existsSync(cwdFonts)) {
    return cwdFonts;
  }

  const relativeFonts = path.resolve(__dirname, '../../../fonts');
  if (fs.existsSync(relativeFonts)) {
    return relativeFonts;
  }

  return cwdFonts;
}

/**
 * Türkçe karakter destekli Roboto fontlarını PDFKit belgesine kaydeder.
 * Font dosyaları bulunamazsa Helvetica'ya düşer.
 */
export function registerTurkishPdfFonts(doc: PDFKit.PDFDocument): void {
  const fontsDir = resolvePdfFontsDir();
  const regularFontPath = path.join(fontsDir, 'Roboto-Regular.ttf');
  const boldFontPath = path.join(fontsDir, 'Roboto-Bold.ttf');

  if (fs.existsSync(regularFontPath)) {
    doc.registerFont(PDF_FONT_REGULAR, regularFontPath);
  } else {
    doc.registerFont(PDF_FONT_REGULAR, 'Helvetica');
  }

  if (fs.existsSync(boldFontPath)) {
    doc.registerFont(PDF_FONT_BOLD, boldFontPath);
  } else {
    doc.registerFont(PDF_FONT_BOLD, 'Helvetica-Bold');
  }
}

/**
 * PDFKit belge akışını bellek içinde Buffer olarak toplar.
 */
export function collectPdfBuffer(doc: PDFKit.PDFDocument): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer | Uint8Array) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (error: Error) => reject(error));
  });
}

export function formatMoneyTr(value: number): string {
  return new Intl.NumberFormat('tr-TR', {
    style: 'currency',
    currency: 'TRY',
  }).format(value);
}

export interface PdfTableCellMeasurement {
  text: string;
  width: number;
  font?: string;
  fontSize?: number;
  lineGap?: number;
}

export interface PdfTableRowHeightResult {
  rowHeight: number;
  cellHeights: number[];
  maxTextHeight: number;
}

export interface MeasurePdfTableRowOptions {
  font?: string;
  fontSize?: number;
  lineGap?: number;
  verticalPadding?: number;
  minHeight?: number;
}

/**
 * Tablo başlığı veya veri satırı için her hücrenin metin yüksekliğini
 * `doc.heightOfString` ile ölçer; en yüksek hücre + dikey padding döner.
 */
export function measurePdfTableRowHeight(
  doc: PDFKit.PDFDocument,
  cells: PdfTableCellMeasurement[],
  options: MeasurePdfTableRowOptions = {},
): PdfTableRowHeightResult {
  const defaultFont = options.font ?? PDF_FONT_REGULAR;
  const defaultFontSize = options.fontSize ?? 8.5;
  const defaultLineGap = options.lineGap ?? 0;
  const verticalPadding = options.verticalPadding ?? 10;
  const minHeight = options.minHeight ?? 0;

  let maxTextHeight = 0;
  const cellHeights = cells.map((cell) => {
    const font = cell.font ?? defaultFont;
    const fontSize = cell.fontSize ?? defaultFontSize;
    const lineGap = cell.lineGap ?? defaultLineGap;
    const measured = doc
      .font(font)
      .fontSize(fontSize)
      .heightOfString(cell.text || '-', {
        width: Math.max(cell.width, 10),
        ...(lineGap > 0 ? { lineGap } : {}),
      });
    if (measured > maxTextHeight) {
      maxTextHeight = measured;
    }
    return measured;
  });

  const rowHeight = Math.max(maxTextHeight + verticalPadding, minHeight);

  return {
    rowHeight,
    cellHeights,
    maxTextHeight,
  };
}
