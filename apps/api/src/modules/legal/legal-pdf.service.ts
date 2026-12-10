import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import {
  PDF_FONT_BOLD,
  PDF_FONT_REGULAR,
  collectPdfBuffer,
  measurePdfTableRowHeight,
  registerTurkishPdfFonts,
} from '../../common/utils';
import type { LegalBlock, LegalDocument, LegalInline } from './legal.types';

const PAGE_MARGIN = 48;
const CONTENT_WIDTH = 595.28 - PAGE_MARGIN * 2; // A4 width ~ 595.28pt
const FOOTER_RESERVED_HEIGHT = 44;

const COLORS = {
  primary: '#1c1917',
  secondary: '#44403c',
  muted: '#78716c',
  placeholder: '#92400e',
  border: '#d6d3d1',
  subtleBg: '#f5f5f4',
  noteBg: '#fafaf9',
  noteAccent: '#d97706',
  headerBg: '#e7e5e4',
} as const;

function formatVersionDateTr(version: string): string {
  const trimmed = version.trim();
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    const [, year, month, day] = match;
    return `${day}.${month}.${year}`;
  }
  return trimmed;
}

function inlineToText(inline: LegalInline): string {
  switch (inline.type) {
    case 'text':
    case 'strong':
      return inline.value;
    case 'placeholder':
      return `[${inline.label}]`;
    case 'link':
      return inline.label;
  }
}

export function legalInlinesToPlainText(inlines: LegalInline[]): string {
  return inlines.map(inlineToText).join('');
}

@Injectable()
export class LegalPdfService {
  async render(document: LegalDocument): Promise<Buffer> {
    const doc = new PDFDocument({
      size: 'A4',
      margin: PAGE_MARGIN,
      bufferPages: true,
      info: {
        Title: document.title,
        Author: 'Peyker Moda',
        Subject: document.eyebrow || document.title,
      },
    });

    const bufferPromise = collectPdfBuffer(doc);
    registerTurkishPdfFonts(doc);

    this.renderHeader(doc, document);

    for (const section of document.sections) {
      this.ensureSpace(doc, 46);

      doc
        .font(PDF_FONT_BOLD)
        .fontSize(11.5)
        .fillColor(COLORS.primary)
        .text(section.title, PAGE_MARGIN, doc.y, {
          width: CONTENT_WIDTH,
        });
      doc.moveDown(0.35);

      for (const block of section.blocks) {
        this.renderBlock(doc, block);
      }

      doc.moveDown(0.45);
    }

    this.renderPageNumbers(doc, document);
    doc.end();

    return bufferPromise;
  }

  private getMaxY(doc: PDFKit.PDFDocument): number {
    return doc.page.height - PAGE_MARGIN - FOOTER_RESERVED_HEIGHT;
  }

  private ensureSpace(doc: PDFKit.PDFDocument, requiredHeight: number): void {
    if (doc.y + requiredHeight > this.getMaxY(doc)) {
      doc.addPage();
    }
  }

  private renderHeader(doc: PDFKit.PDFDocument, document: LegalDocument): void {
    if (document.eyebrow) {
      doc
        .font(PDF_FONT_BOLD)
        .fontSize(8.5)
        .fillColor(COLORS.muted)
        .text(document.eyebrow.toUpperCase(), PAGE_MARGIN, PAGE_MARGIN, {
          width: CONTENT_WIDTH,
        });
      doc.moveDown(0.25);
    }

    doc
      .font(PDF_FONT_BOLD)
      .fontSize(16)
      .fillColor(COLORS.primary)
      .text(
        document.title,
        PAGE_MARGIN,
        document.eyebrow ? doc.y : PAGE_MARGIN,
        {
          width: CONTENT_WIDTH,
        },
      );

    if (document.description) {
      doc.moveDown(0.25);
      doc
        .font(PDF_FONT_REGULAR)
        .fontSize(9.5)
        .fillColor(COLORS.secondary)
        .text(document.description, PAGE_MARGIN, doc.y, {
          width: CONTENT_WIDTH,
        });
    }

    doc.moveDown(0.3);
    doc
      .font(PDF_FONT_REGULAR)
      .fontSize(8.5)
      .fillColor(COLORS.muted)
      .text(
        `Yürürlük Tarihi / Sürüm: ${formatVersionDateTr(document.version)} (${document.version})`,
        PAGE_MARGIN,
        doc.y,
        { width: CONTENT_WIDTH },
      );

    doc.moveDown(0.5);
    const lineY = doc.y;
    doc
      .moveTo(PAGE_MARGIN, lineY)
      .lineTo(PAGE_MARGIN + CONTENT_WIDTH, lineY)
      .lineWidth(0.75)
      .strokeColor(COLORS.border)
      .stroke();
    doc.y = lineY + 12;
  }

  private renderBlock(doc: PDFKit.PDFDocument, block: LegalBlock): void {
    switch (block.type) {
      case 'paragraph':
        this.renderParagraph(doc, block.content);
        break;
      case 'list':
        this.renderList(doc, block.ordered, block.items);
        break;
      case 'table':
        this.renderKeyValueTable(doc, block.caption, block.rows);
        break;
      case 'itemsTable':
        this.renderItemsTable(doc, block.columns, block.rows, block.footer);
        break;
      case 'note':
        this.renderNote(doc, block.content);
        break;
      case 'faq':
        this.renderFaq(doc, block.items);
        break;
    }
  }

  private renderInlines(
    doc: PDFKit.PDFDocument,
    inlines: LegalInline[],
    options: {
      x: number;
      y?: number;
      width: number;
      fontSize?: number;
      baseColor?: string;
    },
  ): void {
    const nonEmpty = inlines
      .map((part) => ({ part, text: inlineToText(part) }))
      .filter((entry) => entry.text.length > 0);

    if (nonEmpty.length === 0) {
      return;
    }

    const fontSize = options.fontSize ?? 9.5;
    const baseColor = options.baseColor ?? COLORS.secondary;
    const startY = options.y ?? doc.y;

    nonEmpty.forEach((entry, idx) => {
      const isLast = idx === nonEmpty.length - 1;
      const fontName =
        entry.part.type === 'strong' ? PDF_FONT_BOLD : PDF_FONT_REGULAR;
      const fillColor =
        entry.part.type === 'placeholder'
          ? COLORS.placeholder
          : entry.part.type === 'strong'
            ? COLORS.primary
            : baseColor;

      doc.font(fontName).fontSize(fontSize).fillColor(fillColor);
      if (idx === 0) {
        doc.text(entry.text, options.x, startY, {
          width: options.width,
          lineGap: 2,
          continued: !isLast,
        });
      } else {
        doc.text(entry.text, {
          width: options.width,
          lineGap: 2,
          continued: !isLast,
        });
      }
    });
  }

  private renderParagraph(
    doc: PDFKit.PDFDocument,
    content: LegalInline[],
  ): void {
    const plain = legalInlinesToPlainText(content);
    if (!plain.trim()) {
      return;
    }

    const estimatedHeight = doc
      .font(PDF_FONT_REGULAR)
      .fontSize(9.5)
      .heightOfString(plain, { width: CONTENT_WIDTH, lineGap: 2 });
    this.ensureSpace(doc, Math.min(estimatedHeight + 8, 90));

    this.renderInlines(doc, content, {
      x: PAGE_MARGIN,
      width: CONTENT_WIDTH,
    });
    doc.moveDown(0.45);
  }

  private renderList(
    doc: PDFKit.PDFDocument,
    ordered: boolean,
    items: LegalInline[][],
  ): void {
    const bulletWidth = 18;
    const textX = PAGE_MARGIN + bulletWidth;
    const textWidth = CONTENT_WIDTH - bulletWidth;

    items.forEach((item, index) => {
      const plain = legalInlinesToPlainText(item);
      if (!plain.trim()) {
        return;
      }

      const estimatedHeight = doc
        .font(PDF_FONT_REGULAR)
        .fontSize(9.5)
        .heightOfString(plain, { width: textWidth, lineGap: 2 });
      this.ensureSpace(doc, Math.min(estimatedHeight + 6, 80));

      const rowY = doc.y;
      const prefix = ordered ? `${index + 1}.` : '•';
      doc
        .font(PDF_FONT_BOLD)
        .fontSize(9.5)
        .fillColor(COLORS.primary)
        .text(prefix, PAGE_MARGIN + 2, rowY, { width: bulletWidth - 4 });

      this.renderInlines(doc, item, {
        x: textX,
        y: rowY,
        width: textWidth,
      });
      doc.moveDown(0.3);
    });

    doc.moveDown(0.2);
  }

  private renderKeyValueTable(
    doc: PDFKit.PDFDocument,
    caption: string | undefined,
    rows: Array<{ label: string; value: LegalInline[] }>,
  ): void {
    if (caption) {
      this.ensureSpace(doc, 32);
      doc
        .font(PDF_FONT_BOLD)
        .fontSize(10)
        .fillColor(COLORS.primary)
        .text(caption, PAGE_MARGIN, doc.y, { width: CONTENT_WIDTH });
      doc.moveDown(0.3);
    }

    const labelWidth = 165;
    const valueX = PAGE_MARGIN + labelWidth + 10;
    const valueWidth = CONTENT_WIDTH - labelWidth - 16;

    rows.forEach((row, index) => {
      const valueText = legalInlinesToPlainText(row.value) || '-';
      const labelHeight = doc
        .font(PDF_FONT_BOLD)
        .fontSize(9)
        .heightOfString(row.label, { width: labelWidth - 8, lineGap: 1.5 });
      const valueHeight = doc
        .font(PDF_FONT_REGULAR)
        .fontSize(9)
        .heightOfString(valueText, { width: valueWidth, lineGap: 1.5 });

      const rowHeight = Math.max(labelHeight, valueHeight) + 10;
      this.ensureSpace(doc, rowHeight + 2);

      const rowY = doc.y;
      if (index % 2 === 0) {
        doc
          .rect(PAGE_MARGIN, rowY, CONTENT_WIDTH, rowHeight)
          .fill(COLORS.subtleBg);
      }

      doc
        .font(PDF_FONT_BOLD)
        .fontSize(9)
        .fillColor(COLORS.primary)
        .text(row.label, PAGE_MARGIN + 6, rowY + 5, {
          width: labelWidth - 8,
          lineGap: 1.5,
        });

      this.renderInlines(doc, row.value, {
        x: valueX,
        y: rowY + 5,
        width: valueWidth,
        fontSize: 9,
      });

      const bottomY = rowY + rowHeight;
      doc
        .moveTo(PAGE_MARGIN, bottomY)
        .lineTo(PAGE_MARGIN + CONTENT_WIDTH, bottomY)
        .lineWidth(0.4)
        .strokeColor(COLORS.border)
        .stroke();

      doc.y = bottomY;
    });

    doc.moveDown(0.6);
  }

  private computeColumnWidths(columns: string[]): number[] {
    if (columns.length === 5) {
      return [175, 95, 45, 90, 94.28];
    }
    if (columns.length === 4) {
      return [120, 175, 100, 104.28];
    }
    const equal = CONTENT_WIDTH / Math.max(columns.length, 1);
    return columns.map(() => equal);
  }

  private renderItemsTable(
    doc: PDFKit.PDFDocument,
    columns: string[],
    rows: string[][],
    footer: Array<{ label: string; value: string }>,
  ): void {
    if (columns.length === 0) {
      return;
    }

    const colWidths = this.computeColumnWidths(columns);
    const headerFontSize = 8.5;
    const headerLineGap = 1.5;
    const headerVerticalPadding = 12;
    const rowFontSize = 8.5;
    const rowLineGap = 1.5;
    const rowVerticalPadding = 10;

    const headerMetrics = measurePdfTableRowHeight(
      doc,
      columns.map((col, colIdx) => ({
        text: col,
        width: Math.max(colWidths[colIdx] - 8, 10),
      })),
      {
        font: PDF_FONT_BOLD,
        fontSize: headerFontSize,
        lineGap: headerLineGap,
        verticalPadding: headerVerticalPadding,
        minHeight: 22,
      },
    );

    const drawHeader = (minFollowingRowHeight = 24) => {
      const headerHeight = headerMetrics.rowHeight;
      this.ensureSpace(doc, headerHeight + minFollowingRowHeight);
      const headerY = doc.y;
      doc
        .rect(PAGE_MARGIN, headerY, CONTENT_WIDTH, headerHeight)
        .fill(COLORS.headerBg);

      let cursorX = PAGE_MARGIN;
      doc
        .font(PDF_FONT_BOLD)
        .fontSize(headerFontSize)
        .fillColor(COLORS.primary);
      columns.forEach((col, colIdx) => {
        const w = colWidths[colIdx];
        const align = columns.length === 5 && colIdx >= 2 ? 'right' : 'left';
        const cellHeight = headerMetrics.cellHeights[colIdx] ?? 0;
        const textY = headerY + Math.max(0, (headerHeight - cellHeight) / 2);
        doc.text(col, cursorX + 4, textY, {
          width: Math.max(w - 8, 10),
          align,
          lineGap: headerLineGap,
        });
        cursorX += w;
      });
      doc.y = headerY + headerHeight;
    };

    const measureRow = (row: string[]) =>
      measurePdfTableRowHeight(
        doc,
        columns.map((_, colIdx) => ({
          text: row[colIdx] ?? '-',
          width: Math.max((colWidths[colIdx] ?? 60) - 8, 10),
        })),
        {
          font: PDF_FONT_REGULAR,
          fontSize: rowFontSize,
          lineGap: rowLineGap,
          verticalPadding: rowVerticalPadding,
          minHeight: 24,
        },
      );

    const firstRowHeight = rows.length > 0 ? measureRow(rows[0]).rowHeight : 24;
    drawHeader(firstRowHeight);

    rows.forEach((row, rowIdx) => {
      const rowMetrics = measureRow(row);
      const rowHeight = rowMetrics.rowHeight;
      if (doc.y + rowHeight > this.getMaxY(doc)) {
        doc.addPage();
        drawHeader(rowHeight);
      }

      const rowY = doc.y;
      if (rowIdx % 2 === 1) {
        doc
          .rect(PAGE_MARGIN, rowY, CONTENT_WIDTH, rowHeight)
          .fill(COLORS.subtleBg);
      }

      let cursorX = PAGE_MARGIN;
      doc
        .font(PDF_FONT_REGULAR)
        .fontSize(rowFontSize)
        .fillColor(COLORS.secondary);
      columns.forEach((_, colIdx) => {
        const w = colWidths[colIdx];
        const align = columns.length === 5 && colIdx >= 2 ? 'right' : 'left';
        doc.text(
          row[colIdx] ?? '-',
          cursorX + 4,
          rowY + rowVerticalPadding / 2,
          {
            width: Math.max(w - 8, 10),
            align,
            lineGap: rowLineGap,
          },
        );
        cursorX += w;
      });

      const bottomY = rowY + rowHeight;
      doc
        .moveTo(PAGE_MARGIN, bottomY)
        .lineTo(PAGE_MARGIN + CONTENT_WIDTH, bottomY)
        .lineWidth(0.4)
        .strokeColor(COLORS.border)
        .stroke();
      doc.y = bottomY;
    });

    if (footer.length > 0) {
      doc.moveDown(0.35);
      footer.forEach((item, idx) => {
        const isLast = idx === footer.length - 1;
        this.ensureSpace(doc, 18);
        const rowY = doc.y;
        doc
          .font(isLast ? PDF_FONT_BOLD : PDF_FONT_REGULAR)
          .fontSize(isLast ? 9.5 : 8.5)
          .fillColor(isLast ? COLORS.primary : COLORS.secondary)
          .text(item.label, PAGE_MARGIN + 180, rowY, {
            width: 210,
            align: 'right',
          });
        doc
          .font(PDF_FONT_BOLD)
          .fontSize(isLast ? 9.5 : 8.5)
          .fillColor(COLORS.primary)
          .text(item.value, PAGE_MARGIN + 395, rowY, {
            width: CONTENT_WIDTH - 395,
            align: 'right',
          });
        doc.y = rowY + 16;
      });
    }

    doc.moveDown(0.5);
  }

  private renderNote(doc: PDFKit.PDFDocument, content: LegalInline[]): void {
    const plain = legalInlinesToPlainText(content);
    if (!plain.trim()) {
      return;
    }

    const innerWidth = CONTENT_WIDTH - 22;
    const textHeight = doc
      .font(PDF_FONT_REGULAR)
      .fontSize(9)
      .heightOfString(plain, { width: innerWidth, lineGap: 2 });
    const boxHeight = textHeight + 16;

    this.ensureSpace(doc, Math.min(boxHeight + 6, 120));

    const boxY = doc.y;
    doc.rect(PAGE_MARGIN, boxY, CONTENT_WIDTH, boxHeight).fill(COLORS.noteBg);
    doc.rect(PAGE_MARGIN, boxY, 3, boxHeight).fill(COLORS.noteAccent);

    this.renderInlines(doc, content, {
      x: PAGE_MARGIN + 12,
      y: boxY + 8,
      width: innerWidth,
      fontSize: 9,
      baseColor: COLORS.secondary,
    });

    doc.y = Math.max(doc.y, boxY + boxHeight) + 8;
  }

  private renderFaq(
    doc: PDFKit.PDFDocument,
    items: Array<{ question: string; answer: LegalInline[] }>,
  ): void {
    items.forEach((item) => {
      this.ensureSpace(doc, 40);
      doc
        .font(PDF_FONT_BOLD)
        .fontSize(9.5)
        .fillColor(COLORS.primary)
        .text(item.question, PAGE_MARGIN, doc.y, { width: CONTENT_WIDTH });
      doc.moveDown(0.2);
      this.renderInlines(doc, item.answer, {
        x: PAGE_MARGIN,
        width: CONTENT_WIDTH,
        fontSize: 9,
      });
      doc.moveDown(0.5);
    });
  }

  private renderPageNumbers(
    doc: PDFKit.PDFDocument,
    document: LegalDocument,
  ): void {
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const footerY = doc.page.height - PAGE_MARGIN - 18;
      doc
        .moveTo(PAGE_MARGIN, footerY - 6)
        .lineTo(PAGE_MARGIN + CONTENT_WIDTH, footerY - 6)
        .lineWidth(0.5)
        .strokeColor(COLORS.border)
        .stroke();

      doc
        .font(PDF_FONT_REGULAR)
        .fontSize(8)
        .fillColor(COLORS.muted)
        .text(
          `${document.title} — Sayfa ${i - range.start + 1} / ${range.count}`,
          PAGE_MARGIN,
          footerY,
          { width: CONTENT_WIDTH, align: 'center' },
        );
    }
  }
}
