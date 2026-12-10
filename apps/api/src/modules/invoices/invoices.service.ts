import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { TaxSettingsService } from '../settings/tax-settings.service';
import { CreateInvoiceDto } from './dto';
import { InvoiceStatus } from '@prisma/client';
import {
  DEFAULT_BUSINESS_TIMEZONE,
  PDF_FONT_BOLD,
  PDF_FONT_REGULAR,
  allocateProportionally,
  computeInclusiveVat,
  extractIncludedVat,
  formatMoneyTr,
  fromCents,
  measurePdfTableRowHeight,
  registerTurkishPdfFonts,
  toBusinessDayRange,
  toCents,
} from '../../common/utils';
import PDFDocument from 'pdfkit';
import * as fs from 'fs';
import * as path from 'path';

const INVOICE_NUMBER_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const VALID_INVOICE_STATUSES = new Set<string>(Object.values(InvoiceStatus));

export interface InvoiceLineRecord {
  productName: string;
  quantity: number;
  unitPrice: number;
  total: number;
  taxRate: number;
  taxAmount: number;
}

export interface InvoicePdfLine {
  name: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

@Injectable()
export class InvoicesService {
  private readonly logger = new Logger(InvoicesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly taxSettingsService: TaxSettingsService,
    private readonly configService?: ConfigService,
  ) {}

  private get businessTimezone(): string {
    return (
      this.configService?.get<string>(
        'app.businessTimezone',
        DEFAULT_BUSINESS_TIMEZONE,
      ) ?? DEFAULT_BUSINESS_TIMEZONE
    );
  }

  async create(createInvoiceDto: CreateInvoiceDto) {
    const {
      orderId,
      items,
      customerName,
      invoiceNumber,
      status,
      taxId,
      taxOffice,
    } = createInvoiceDto;

    if (invoiceNumber !== undefined && invoiceNumber !== '') {
      this.assertValidInvoiceNumber(invoiceNumber);
    }

    if (status !== undefined && !VALID_INVOICE_STATUSES.has(status)) {
      throw new BadRequestException('Geçersiz fatura durumu');
    }

    const resolvedStatus: InvoiceStatus = status ?? InvoiceStatus.DRAFT;

    if (orderId) {
      // SİPARİŞ ÜZERİNDEN FATURA
      const order = await this.prisma.order.findUnique({
        where: { id: orderId },
        include: {
          items: { include: { variant: { include: { product: true } } } },
          customer: true,
          user: true,
          invoice: true,
        },
      });

      if (!order) {
        throw new NotFoundException('Sipariş bulunamadı');
      }

      if (order.invoice) {
        throw new BadRequestException(
          'Bu sipariş için zaten fatura oluşturulmuş',
        );
      }

      const invoiceNo = invoiceNumber || `INV-${Date.now()}`;
      const totalAmount = Number(order.totalAmount);
      const shippingCost = Number(order.shippingCost ?? 0);
      const shippingCostCents = Math.max(0, toCents(shippingCost));
      const goodsGrossCents = Math.max(
        0,
        toCents(totalAmount) - shippingCostCents,
      );
      const shippingTaxRate =
        order.shippingTaxRate !== null && order.shippingTaxRate !== undefined
          ? Number(order.shippingTaxRate)
          : null;
      const shippingTaxCents =
        shippingTaxRate !== null && shippingCostCents > 0
          ? order.shippingTaxAmount !== null &&
            order.shippingTaxAmount !== undefined
            ? Math.max(0, toCents(Number(order.shippingTaxAmount)))
            : computeInclusiveVat(shippingCostCents, shippingTaxRate)
          : 0;
      const shippingTaxAmount = fromCents(shippingTaxCents);

      // Siparişin kendi KDV anlık görüntüsünü kopyala; yalnızca legacy (taxRate == null) siparişlerde güncel ayara düş
      let taxRate: number;
      let taxAmount: number;
      if (order.taxRate !== null && order.taxRate !== undefined) {
        taxRate = order.taxRate;
        taxAmount =
          order.taxAmount !== null && order.taxAmount !== undefined
            ? Number(Number(order.taxAmount).toFixed(2))
            : fromCents(
                extractIncludedVat(goodsGrossCents, taxRate) + shippingTaxCents,
              );
      } else {
        taxRate = await this.taxSettingsService.getTaxRate();
        taxAmount = fromCents(
          extractIncludedVat(goodsGrossCents, taxRate) + shippingTaxCents,
        );
      }

      const goodsTaxCents = Math.max(0, toCents(taxAmount) - shippingTaxCents);

      const invoiceItems = this.buildOrderInvoiceItems(
        order,
        taxRate,
        goodsTaxCents,
        shippingTaxRate,
        shippingTaxAmount,
      );

      const invoice = await this.prisma.invoice.create({
        data: {
          invoiceNo,
          orderId,
          customerName: order.customer
            ? `${order.customer.firstName} ${order.customer.lastName}`
            : 'Misafir Müşteri',
          taxId: taxId || createInvoiceDto.taxId,
          taxOffice: taxOffice || createInvoiceDto.taxOffice,
          amount: totalAmount,
          taxRate,
          taxAmount,
          status: resolvedStatus,
          items: invoiceItems as any,
        },
      });

      this.generatePdf(invoice.id).catch((err) =>
        this.logger.error('PDF generation failed', err),
      );

      return invoice;
    } else {
      // MANUEL FATURA — tutar ve KDV her zaman satırlardan sunucu tarafında hesaplanır
      if (!items || items.length === 0) {
        throw new BadRequestException(
          'Fatura oluşturmak için sipariş numarası veya satır kalemleri (items) gereklidir.',
        );
      }

      const invoiceNo = invoiceNumber || `INV-${Date.now()}`;
      const { amount, taxAmount, taxRate } =
        this.computeManualInvoiceTotals(items);

      const invoice = await this.prisma.invoice.create({
        data: {
          invoiceNo,
          customerName: customerName || 'Bilinmeyen Müşteri',
          taxId,
          taxOffice,
          amount,
          taxRate,
          taxAmount,
          status: resolvedStatus,
          items: items as any,
        },
      });

      this.generatePdf(invoice.id).catch((err) =>
        this.logger.error('PDF generation failed', err),
      );

      return invoice;
    }
  }

  private buildOrderInvoiceItems(
    order: {
      id?: string;
      orderNumber?: string | null;
      totalAmount?: unknown;
      discountAmount?: unknown;
      shippingCost?: unknown;
      taxRate?: number | null;
      items?: Array<{
        quantity: number;
        unitPrice: unknown;
        total: unknown;
        taxRate?: number | null;
        taxAmount?: unknown;
        variant?: { product?: { name?: string | null } | null } | null;
      }>;
    },
    goodsTaxRate: number,
    goodsTaxCents: number,
    shippingTaxRate: number | null,
    shippingTaxAmount: number,
  ): InvoiceLineRecord[] {
    const safeFromCents = (cents: number) =>
      cents === 0 ? 0 : fromCents(cents);
    // Şemada Order.taxRate Int? (legacy siparişlerde null), OrderItem.taxRate Int @default(0) (asla null değil).
    // Bu nedenle KDV snapshot'ı öncesi legacy siparişler order.taxRate == null ile ayırt edilir.
    const isLegacyOrder = order.taxRate === null || order.taxRate === undefined;

    const rawItems = order.items ?? [];
    const resolvedLines = rawItems.map((item) => {
      const lineTaxRate =
        !isLegacyOrder && item.taxRate !== null && item.taxRate !== undefined
          ? Number(item.taxRate)
          : goodsTaxRate;
      const totalCents = toCents(Number(item.total));
      const storedTaxAmountCents =
        !isLegacyOrder &&
        item.taxAmount !== null &&
        item.taxAmount !== undefined
          ? toCents(Number(item.taxAmount))
          : null;

      return {
        productName: item.variant?.product?.name || 'Ürün',
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice),
        totalCents,
        taxRate: lineTaxRate,
        storedTaxAmountCents,
      };
    });

    const shippingCost = Number(order.shippingCost ?? 0);
    const shippingCostCents = Math.max(0, toCents(shippingCost));
    const totalAmountCents = toCents(Number(order.totalAmount ?? 0));
    const itemsGrossSumCents = resolvedLines.reduce(
      (sum, line) => sum + line.totalCents,
      0,
    );

    // Sipariş seviyesi indirim (kupon / sepet indirimi): satır toplamları + kargo - fatura toplamı
    // Satır bazlı indirimler zaten item.total içine yansıtıldığı için burada tekrar düşülmez.
    const rawOrderDiscountCents =
      resolvedLines.length > 0
        ? itemsGrossSumCents + shippingCostCents - totalAmountCents
        : 0;
    if (resolvedLines.length > 0 && rawOrderDiscountCents < 0) {
      this.logger.warn(
        `Sipariş fatura kalemleri + kargo toplamı fatura tutarından küçük (sipariş=${order.orderNumber ?? order.id ?? 'bilinmiyor'}, kalemlerVeKargo=${fromCents(itemsGrossSumCents + shippingCostCents)}, faturaToplam=${fromCents(totalAmountCents)})`,
      );
    }
    const orderDiscountCents = Math.max(0, rawOrderDiscountCents);

    const lineItems: InvoiceLineRecord[] = [];

    if (orderDiscountCents > 0) {
      // Sipariş seviyesi indirim varsa her ürün satırı indirim öncesi tutar + indirim öncesi KDV taşır;
      // negatif "İndirim" kalemi (birden çok KDV oranı varsa oran başına ayrı satır) hem tutarı hem KDV farkını dengeler.
      const productLineTaxCents = resolvedLines.map((line) =>
        extractIncludedVat(line.totalCents, line.taxRate),
      );
      const preDiscountTotalTaxCents = productLineTaxCents.reduce(
        (sum, c) => sum + c,
        0,
      );

      resolvedLines.forEach((line, idx) => {
        lineItems.push({
          productName: line.productName,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          total: safeFromCents(line.totalCents),
          taxRate: line.taxRate,
          taxAmount: safeFromCents(productLineTaxCents[idx]),
        });
      });

      const grossByRate = new Map<number, number>();
      resolvedLines.forEach((line) => {
        grossByRate.set(
          line.taxRate,
          (grossByRate.get(line.taxRate) ?? 0) + line.totalCents,
        );
      });
      const rateGroups = Array.from(grossByRate.entries());
      const totalDiscountTaxCents = preDiscountTotalTaxCents - goodsTaxCents;

      if (rateGroups.length === 1) {
        const [rate] = rateGroups[0];
        lineItems.push({
          productName: 'İndirim',
          quantity: 1,
          unitPrice: safeFromCents(-orderDiscountCents),
          total: safeFromCents(-orderDiscountCents),
          taxRate: rate,
          taxAmount: safeFromCents(-totalDiscountTaxCents),
        });
      } else {
        const discountByGroup = allocateProportionally(
          rateGroups.map(([, gross]) => gross),
          orderDiscountCents,
        );
        const rawGroupDiscountVats = rateGroups.map(([rate], idx) =>
          extractIncludedVat(discountByGroup[idx], rate),
        );
        const rawDiscountVatSum = rawGroupDiscountVats.reduce(
          (sum, v) => sum + v,
          0,
        );
        const vatWeights =
          rawDiscountVatSum > 0 ? rawGroupDiscountVats : discountByGroup;
        const discountVatByGroup =
          totalDiscountTaxCents >= 0
            ? allocateProportionally(vatWeights, totalDiscountTaxCents)
            : allocateProportionally(
                vatWeights,
                Math.abs(totalDiscountTaxCents),
              ).map((v) => -v);

        rateGroups.forEach(([rate], idx) => {
          const groupDiscountCents = discountByGroup[idx];
          const groupDiscountVatCents = discountVatByGroup[idx];
          if (groupDiscountCents === 0 && groupDiscountVatCents === 0) {
            return;
          }
          lineItems.push({
            productName: `İndirim (KDV %${rate})`,
            quantity: 1,
            unitPrice: safeFromCents(-groupDiscountCents),
            total: safeFromCents(-groupDiscountCents),
            taxRate: rate,
            taxAmount: safeFromCents(-groupDiscountVatCents),
          });
        });
      }
    } else if (resolvedLines.length > 0) {
      const allHaveStoredTax = resolvedLines.every(
        (line) => line.storedTaxAmountCents !== null,
      );
      const storedTaxSumCents = allHaveStoredTax
        ? resolvedLines.reduce(
            (sum, line) => sum + (line.storedTaxAmountCents ?? 0),
            0,
          )
        : -1;

      let lineTaxCentsList: number[];
      if (allHaveStoredTax && storedTaxSumCents === goodsTaxCents) {
        lineTaxCentsList = resolvedLines.map(
          (line) => line.storedTaxAmountCents as number,
        );
      } else {
        const rawVats = resolvedLines.map((line) =>
          extractIncludedVat(line.totalCents, line.taxRate),
        );
        const rawVatSum = rawVats.reduce((sum, v) => sum + v, 0);
        const weights =
          rawVatSum > 0
            ? rawVats
            : resolvedLines.map((line) => line.totalCents);
        lineTaxCentsList = allocateProportionally(weights, goodsTaxCents);
      }

      resolvedLines.forEach((line, idx) => {
        lineItems.push({
          productName: line.productName,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          total: safeFromCents(line.totalCents),
          taxRate: line.taxRate,
          taxAmount: safeFromCents(lineTaxCentsList[idx]),
        });
      });
    }

    if (shippingCost > 0) {
      // Eski siparişte shippingTaxRate null ise 0 KDV ile mevcut davranış korunur
      const effectiveShippingTaxRate = shippingTaxRate ?? 0;
      const effectiveShippingTaxAmount =
        shippingTaxRate !== null ? shippingTaxAmount : 0;
      lineItems.push({
        productName: 'Kargo Bedeli',
        quantity: 1,
        unitPrice: shippingCost,
        total: shippingCost,
        taxRate: effectiveShippingTaxRate,
        taxAmount: effectiveShippingTaxAmount,
      });
    }

    return lineItems;
  }

  resolvePdfInvoiceLines(invoice: {
    orderId?: string | null;
    items?: unknown;
    order?: {
      shippingCost?: unknown;
      shippingTaxRate?: unknown;
      items?: Array<{
        quantity: number;
        unitPrice: unknown;
        total: unknown;
        variant?: {
          color?: string | null;
          size?: string | null;
          product?: { name?: string | null } | null;
        } | null;
      }>;
    } | null;
  }): InvoicePdfLine[] {
    const rawStoredItems = Array.isArray(invoice.items)
      ? (invoice.items as Array<Record<string, unknown>>)
      : [];

    if (rawStoredItems.length > 0) {
      const orderItems = invoice.order?.items ?? [];
      const matchedOrderIndices = new Set<number>();
      const hasOrderShippingTaxRate =
        invoice.order?.shippingTaxRate !== null &&
        invoice.order?.shippingTaxRate !== undefined;

      return rawStoredItems.map((item) => {
        const parsedQty = Number(item.quantity);
        const quantity =
          Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 1;
        const parsedUnitPrice = Number(item.unitPrice);
        const unitPrice = Number.isFinite(parsedUnitPrice)
          ? parsedUnitPrice
          : 0;
        const hasExplicitTotal =
          item.total !== undefined &&
          item.total !== null &&
          Number.isFinite(Number(item.total));
        const total = hasExplicitTotal
          ? Number(item.total)
          : quantity * unitPrice;

        let name =
          typeof item.productName === 'string' && item.productName.trim()
            ? item.productName.trim()
            : '';
        const normalizedName = name.toLocaleLowerCase('tr-TR');

        if (normalizedName === 'kargo bedeli') {
          name = hasOrderShippingTaxRate
            ? `Kargo Bedeli (KDV %${Number(invoice.order!.shippingTaxRate)})`
            : 'Kargo Bedeli';
        } else if (
          orderItems.length > 0 &&
          total >= 0 &&
          unitPrice >= 0 &&
          normalizedName !== 'indirim' &&
          !normalizedName.startsWith('indirim ') &&
          (!name || name === 'Ürün')
        ) {
          const matchIdx = orderItems.findIndex(
            (orderItem, idx) =>
              !matchedOrderIndices.has(idx) &&
              Number(orderItem.quantity) === quantity &&
              toCents(Number(orderItem.unitPrice)) === toCents(unitPrice) &&
              toCents(Number(orderItem.total)) === toCents(total),
          );
          if (matchIdx !== -1) {
            matchedOrderIndices.add(matchIdx);
            name = orderItems[matchIdx].variant?.product?.name || name;
          }
        }

        return {
          name: name || 'Ürün',
          quantity,
          unitPrice,
          total,
        };
      });
    }

    // Eski faturalar (invoice.items null/boş): mevcut davranış korunur
    const lines: InvoicePdfLine[] = [];
    if (invoice.order?.items) {
      invoice.order.items.forEach((item) => {
        lines.push({
          name: item.variant?.product?.name || 'Ürün',
          quantity: Number(item.quantity),
          unitPrice: Number(item.unitPrice),
          total: Number(item.total),
        });
      });

      const orderShippingCost = Number(invoice.order.shippingCost ?? 0);
      if (orderShippingCost > 0) {
        const hasShippingTaxRate =
          invoice.order.shippingTaxRate !== null &&
          invoice.order.shippingTaxRate !== undefined;
        const shippingLabel = hasShippingTaxRate
          ? `Kargo Bedeli (KDV %${Number(invoice.order.shippingTaxRate)})`
          : 'Kargo Bedeli';
        lines.push({
          name: shippingLabel,
          quantity: 1,
          unitPrice: orderShippingCost,
          total: orderShippingCost,
        });
      }
    }

    return lines;
  }

  private computeManualInvoiceTotals(
    items: NonNullable<CreateInvoiceDto['items']>,
  ): { amount: number; taxAmount: number; taxRate: number } {
    let totalSubtotalCents = 0;
    let totalTaxCents = 0;
    const grossByRate = new Map<number, number>();
    const uniqueRates = new Set<number>();

    for (const item of items) {
      const quantity = Number(item.quantity);
      const unitPrice = Number(item.unitPrice);
      const itemTaxRate = Number(item.taxRate);

      if (!Number.isFinite(quantity) || quantity <= 0) {
        throw new BadRequestException(
          'Fatura kalemi miktarı 0’dan büyük olmalıdır',
        );
      }
      if (!Number.isFinite(unitPrice) || unitPrice < 0) {
        throw new BadRequestException(
          'Fatura kalemi birim fiyatı negatif olamaz',
        );
      }
      if (
        !Number.isFinite(itemTaxRate) ||
        itemTaxRate < 0 ||
        itemTaxRate > 100
      ) {
        throw new BadRequestException('KDV oranı 0 ile 100 arasında olmalıdır');
      }

      const lineSubtotalCents = Math.round(
        Number((toCents(unitPrice) * quantity).toFixed(6)),
      );
      const lineTaxCents = Math.round(
        Number(((lineSubtotalCents * itemTaxRate) / 100).toFixed(6)),
      );
      const lineTotalCents = lineSubtotalCents + lineTaxCents;

      totalSubtotalCents += lineSubtotalCents;
      totalTaxCents += lineTaxCents;

      const normalizedRate = Math.round(itemTaxRate);
      uniqueRates.add(normalizedRate);
      grossByRate.set(
        normalizedRate,
        (grossByRate.get(normalizedRate) ?? 0) + lineTotalCents,
      );
    }

    let dominantRate = Math.round(Number(items[0].taxRate));
    if (uniqueRates.size === 1) {
      dominantRate = Array.from(uniqueRates)[0];
    } else {
      let maxGross = -1;
      for (const [rate, gross] of grossByRate.entries()) {
        if (gross > maxGross) {
          maxGross = gross;
          dominantRate = rate;
        }
      }
    }

    return {
      amount: fromCents(totalSubtotalCents + totalTaxCents),
      taxAmount: fromCents(totalTaxCents),
      taxRate: dominantRate,
    };
  }

  async findAll(query: {
    page?: number;
    limit?: number;
    status?: InvoiceStatus;
    startDate?: string;
    endDate?: string;
  }) {
    const page = query.page || 1;
    const limit = query.limit || 50;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (query.status) where.status = query.status;
    if (query.startDate || query.endDate) {
      where.createdAt = toBusinessDayRange(
        query.startDate,
        query.endDate,
        this.businessTimezone,
      );
    }

    const [invoices, total] = await Promise.all([
      this.prisma.invoice.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          order: {
            include: { customer: true },
          },
        },
      }),
      this.prisma.invoice.count({ where }),
    ]);

    const data = invoices.map((invoice) => ({
      id: invoice.id,
      invoiceNumber: invoice.invoiceNo,
      type: 'SALES',
      customerId: invoice.order?.customerId,
      customer: invoice.order?.customer
        ? {
            firstName: invoice.order.customer.firstName,
            lastName: invoice.order.customer.lastName,
            phone: invoice.order.customer.phone,
          }
        : null,
      orderId: invoice.orderId,
      subtotal: fromCents(
        toCents(Number(invoice.amount)) - toCents(Number(invoice.taxAmount)),
      ),
      tax: Number(invoice.taxAmount),
      total: Number(invoice.amount),
      status: invoice.status,
      createdAt: invoice.createdAt,
      updatedAt: invoice.updatedAt,
    }));

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id },
      include: {
        order: {
          include: {
            customer: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                phone: true,
                email: true,
              },
            },
            items: {
              include: {
                variant: {
                  include: {
                    product: {
                      select: { id: true, name: true, sku: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!invoice) throw new NotFoundException('Fatura bulunamadı');
    return invoice;
  }

  async updateStatus(id: string, status: InvoiceStatus) {
    if (!status || !VALID_INVOICE_STATUSES.has(status)) {
      throw new BadRequestException('Geçersiz fatura durumu');
    }
    await this.findOne(id);
    return this.prisma.invoice.update({
      where: { id },
      data: { status },
    });
  }

  async generatePdf(invoiceId: string) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id: invoiceId },
      include: {
        order: {
          include: {
            customer: true,
            items: { include: { variant: { include: { product: true } } } },
          },
        },
      },
    });

    if (!invoice) return;

    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    const safeInvoiceNo = this.sanitizePathSegment(invoice.invoiceNo);
    const fileName = `invoice-${safeInvoiceNo}.pdf`;
    const { uploadDir, filePath } = this.resolveSafeInvoicePdfPath(fileName);

    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    // --- Sistem Mağaza Bilgilerini Çek ---
    const settingsRaw = await this.prisma.setting.findMany({
      where: {
        key: { in: ['storeName', 'storeAddress', 'storeEmail', 'storePhone'] },
      },
    });
    const settingsMap = Object.fromEntries(
      settingsRaw.map((s) => [s.key, s.value]),
    );

    const sName = settingsMap['storeName']?.toUpperCase() || 'PEYKER MODA';
    const sAddress = settingsMap['storeAddress'] || 'İstanbul, Türkiye';
    const sEmail = settingsMap['storeEmail'] || 'iletisim@peykermoda.com';
    const sPhone = settingsMap['storePhone'] || '+90 (555) 123 45 67';

    // Font Kayıtları (Türkçe Karakter Desteği İçin)
    registerTurkishPdfFonts(doc);

    const stream = fs.createWriteStream(filePath);

    doc.pipe(stream);

    // --- Renk Paleti ---
    const primaryColor = '#111827';
    const secondaryColor = '#4b5563';
    const lightGray = '#f9fafb'; // Daha yumuşak açık gri
    const headerBgColor = '#f3f4f6';
    const borderColor = '#e5e7eb';
    const accentColor = '#3b82f6'; // Mavi hafif vurgu (Gerekirse)

    // --- ÜST KISIM (HEADER) ---
    // Logo / Marka İsim
    doc
      .fillColor(primaryColor)
      .font('Roboto-Bold')
      .fontSize(28)
      .text(sName, 50, 50, { characterSpacing: 1 });

    // Şirket Bilgileri
    doc
      .fillColor(secondaryColor)
      .font('Roboto')
      .fontSize(10)
      .text(sAddress, 50, 85)
      .text(sEmail, 50, 100)
      .text(sPhone, 50, 115);

    // Fatura Etiketi
    doc
      .fillColor(primaryColor)
      .font('Roboto-Bold')
      .fontSize(22)
      .text('FATURA', 50, 50, { align: 'right', characterSpacing: 2 });

    // Fatura Numarası ve Tarih Kutusu (Sağa dayalı ve hizalı)
    doc
      .fillColor(secondaryColor)
      .font('Roboto-Bold')
      .fontSize(10)
      .text('Fatura No:', 380, 85, { width: 80, align: 'right' })
      .font('Roboto')
      .text(invoice.invoiceNo, 470, 85, { width: 75, align: 'right' });

    doc
      .font('Roboto-Bold')
      .text('Tarih:', 380, 100, { width: 80, align: 'right' })
      .font('Roboto')
      .text(
        invoice.createdAt.toLocaleDateString('tr-TR', {
          timeZone: this.businessTimezone,
        }),
        470,
        100,
        {
          width: 75,
          align: 'right',
        },
      );

    // Çizgi Ayırıcı
    doc
      .moveTo(50, 145)
      .lineTo(545, 145)
      .lineWidth(1)
      .strokeColor(borderColor)
      .stroke();

    // --- MÜŞTERİ BİLGİLERİ ---
    // Sol blok Müşteri
    doc
      .fillColor(secondaryColor)
      .font('Roboto-Bold')
      .fontSize(10)
      .text('Fatura Edilen:', 50, 165);

    doc
      .fillColor(primaryColor)
      .font('Roboto-Bold')
      .fontSize(14)
      .text(invoice.customerName || 'Bilinmeyen Müşteri', 50, 180);

    if (invoice.taxId) {
      doc
        .fillColor(secondaryColor)
        .font('Roboto')
        .fontSize(10)
        .text(`Vergi / TC No: ${invoice.taxId}`, 50, 200);
    }
    if (invoice.order?.customer?.phone) {
      doc
        .fillColor(secondaryColor)
        .font('Roboto')
        .fontSize(10)
        .text(
          `Telefon: ${invoice.order.customer.phone}`,
          50,
          invoice.taxId ? 215 : 200,
        );
    }

    // --- TABLO BAŞLIĞI (HEADER) ---
    let currentY = 260;
    const invoiceMaxY = 700;
    const invoiceHeaderColumns = [
      { label: 'Ürün Açıklaması', x: 65, width: 250, align: 'left' as const },
      { label: 'Miktar', x: 320, width: 40, align: 'center' as const },
      { label: 'Birim Fiyat', x: 380, width: 70, align: 'right' as const },
      { label: 'Toplam', x: 460, width: 70, align: 'right' as const },
    ];
    const headerFontSize = 10;
    const headerLineGap = 1.5;
    const headerMetrics = measurePdfTableRowHeight(
      doc,
      invoiceHeaderColumns.map((col) => ({
        text: col.label,
        width: col.width,
      })),
      {
        font: PDF_FONT_BOLD,
        fontSize: headerFontSize,
        lineGap: headerLineGap,
        verticalPadding: 14,
        minHeight: 30,
      },
    );

    const drawTableHeader = () => {
      const headerHeight = headerMetrics.rowHeight;
      doc.roundedRect(50, currentY, 495, headerHeight, 4).fill(headerBgColor);

      doc.fillColor(primaryColor).font(PDF_FONT_BOLD).fontSize(headerFontSize);
      invoiceHeaderColumns.forEach((col, colIdx) => {
        const cellHeight = headerMetrics.cellHeights[colIdx] ?? 0;
        const textY = currentY + Math.max(0, (headerHeight - cellHeight) / 2);
        doc.text(col.label, col.x, textY, {
          width: col.width,
          align: col.align,
          lineGap: headerLineGap,
        });
      });

      currentY += headerHeight + 5; // Tablo gövdesine geçiş
    };

    drawTableHeader();

    // --- KALEMLER (ITEMS) ---
    const formatMoney = formatMoneyTr;
    const rowFontSize = 10;
    const rowLineGap = 1.5;
    const rowVerticalPadding = 10;

    const drawRow = (
      name: string,
      qty: number,
      price: number,
      total: number,
      index: number,
    ) => {
      const qtyText = qty.toString();
      const priceText = formatMoney(price);
      const totalText = formatMoney(total);

      const rowMetrics = measurePdfTableRowHeight(
        doc,
        [
          { text: name, width: 250, font: PDF_FONT_REGULAR },
          { text: qtyText, width: 40, font: PDF_FONT_BOLD },
          { text: priceText, width: 70, font: PDF_FONT_REGULAR },
          { text: totalText, width: 70, font: PDF_FONT_BOLD },
        ],
        {
          font: PDF_FONT_REGULAR,
          fontSize: rowFontSize,
          lineGap: rowLineGap,
          verticalPadding: rowVerticalPadding,
          minHeight: 24,
        },
      );

      // Eğer sayfa sonuna geldiyse yeni sayfa ekle ve başlığı yeniden çiz
      if (currentY + rowMetrics.rowHeight > invoiceMaxY) {
        doc.addPage();
        currentY = 50;
        drawTableHeader();
      }

      // Şeritli arkaplan (Zebra striping)
      if (index % 2 === 0) {
        doc.rect(50, currentY, 495, rowMetrics.rowHeight).fill(lightGray);
      }

      const textY = currentY + rowVerticalPadding / 2;
      doc
        .font(PDF_FONT_REGULAR)
        .fontSize(rowFontSize)
        .fillColor(secondaryColor);
      doc.text(name, 65, textY, { width: 250, lineGap: rowLineGap });
      doc.font(PDF_FONT_BOLD).fillColor(primaryColor);
      doc.text(qtyText, 320, textY, {
        width: 40,
        align: 'center',
        lineGap: rowLineGap,
      });
      doc.font(PDF_FONT_REGULAR).fillColor(secondaryColor);
      doc.text(priceText, 380, textY, {
        width: 70,
        align: 'right',
        lineGap: rowLineGap,
      });
      doc.font(PDF_FONT_BOLD).fillColor(primaryColor);
      doc.text(totalText, 460, textY, {
        width: 70,
        align: 'right',
        lineGap: rowLineGap,
      });

      currentY += rowMetrics.rowHeight;
    };

    const pdfLines = this.resolvePdfInvoiceLines(invoice);
    pdfLines.forEach((line, idx) => {
      drawRow(line.name, line.quantity, line.unitPrice, line.total, idx);
    });

    // --- HESAP ÖZETİ (TOPLAMLAR) ---
    // Tablo altı ayırıcı
    currentY += 10;
    doc
      .moveTo(340, currentY)
      .lineTo(545, currentY)
      .lineWidth(1)
      .strokeColor(borderColor)
      .stroke();
    currentY += 15;

    const totalAmount = Number(invoice.amount);
    const tax = Number(invoice.taxAmount);
    const subtotal = fromCents(toCents(totalAmount) - toCents(tax));

    doc.font('Roboto').fontSize(10).fillColor(secondaryColor);
    doc.text('Ara Toplam:', 330, currentY, { width: 100, align: 'right' });
    doc
      .font('Roboto-Bold')
      .fillColor(primaryColor)
      .text(formatMoney(subtotal), 440, currentY, {
        width: 90,
        align: 'right',
      });

    const pdfShippingCost = Number(invoice.order?.shippingCost ?? 0);
    const pdfShippingTaxRate =
      invoice.order?.shippingTaxRate !== null &&
      invoice.order?.shippingTaxRate !== undefined
        ? Number(invoice.order.shippingTaxRate)
        : null;
    const pdfShippingTaxAmount =
      pdfShippingTaxRate !== null && pdfShippingCost > 0
        ? Number(Number(invoice.order?.shippingTaxAmount ?? 0).toFixed(2))
        : 0;

    if (
      pdfShippingTaxRate !== null &&
      pdfShippingCost > 0 &&
      pdfShippingTaxRate !== invoice.taxRate
    ) {
      const goodsTax = fromCents(
        Math.max(0, toCents(tax) - toCents(pdfShippingTaxAmount)),
      );
      currentY += 20;
      doc
        .font('Roboto')
        .fillColor(secondaryColor)
        .text(`Ürün KDV (%${invoice.taxRate}):`, 330, currentY, {
          width: 100,
          align: 'right',
        });
      doc
        .font('Roboto-Bold')
        .fillColor(primaryColor)
        .text(formatMoney(goodsTax), 440, currentY, {
          width: 90,
          align: 'right',
        });

      currentY += 20;
      doc
        .font('Roboto')
        .fillColor(secondaryColor)
        .text(`Kargo KDV (%${pdfShippingTaxRate}):`, 330, currentY, {
          width: 100,
          align: 'right',
        });
      doc
        .font('Roboto-Bold')
        .fillColor(primaryColor)
        .text(formatMoney(pdfShippingTaxAmount), 440, currentY, {
          width: 90,
          align: 'right',
        });
    } else {
      currentY += 20;
      doc
        .font('Roboto')
        .fillColor(secondaryColor)
        .text(`KDV (%${invoice.taxRate}):`, 330, currentY, {
          width: 100,
          align: 'right',
        });
      doc
        .font('Roboto-Bold')
        .fillColor(primaryColor)
        .text(formatMoney(tax), 440, currentY, { width: 90, align: 'right' });
    }

    currentY += 25;
    // GENEL TOPLAM KUTUSU
    doc.roundedRect(320, currentY - 10, 225, 40, 6).fill(primaryColor);
    doc.fillColor('#ffffff').font('Roboto-Bold').fontSize(14);
    // Yazıları kutu içine tam ortalama
    doc.text('GENEL TOPLAM:', 330, currentY + 3, { width: 110, align: 'left' });
    doc.text(formatMoney(totalAmount), 440, currentY + 3, {
      width: 90,
      align: 'right',
    });

    // --- ALT BİLGİ (FOOTER) ---
    const pageHeight = doc.page.height;
    doc
      .moveTo(50, pageHeight - 70)
      .lineTo(545, pageHeight - 70)
      .lineWidth(0.5)
      .strokeColor(borderColor)
      .stroke();
    doc.fillColor(secondaryColor).font('Roboto').fontSize(9);
    doc.text(
      `${sName}'yı tercih ettiğiniz için teşekkür ederiz.`,
      50,
      pageHeight - 55,
      { align: 'center', width: 495 },
    );
    doc.text(
      'Mali değeri yoktur, bilgilendirme amaçlıdır.',
      50,
      pageHeight - 40,
      { align: 'center', width: 495 },
    );

    doc.end();

    // Update Invoice with PDF URL (Local path for now, usually would be S3 url)
    await this.prisma.invoice.update({
      where: { id: invoiceId },
      data: {
        pdfUrl: `/uploads/invoices/${fileName}`,
        status: 'ISSUED',
      },
    });
    this.logger.log(`Fatura PDF oluşturuldu: ${fileName}`);
  }
  async getPdfPath(id: string) {
    const invoice = await this.findOne(id);
    if (!invoice.pdfUrl) {
      // Eğer PDF yoksa oluştur
      await this.generatePdf(id);
      // Tekrar çek
      const updated = await this.findOne(id);
      if (!updated.pdfUrl) throw new NotFoundException('PDF oluşturulamadı');
      return this.resolveSafeStoredPdfUrl(updated.pdfUrl);
    }
    return this.resolveSafeStoredPdfUrl(invoice.pdfUrl);
  }

  private assertValidInvoiceNumber(invoiceNumber: string): void {
    if (!INVOICE_NUMBER_PATTERN.test(invoiceNumber)) {
      throw new BadRequestException(
        'Fatura numarası yalnızca harf, rakam, tire (-) ve alt çizgi (_) içerebilir',
      );
    }
  }

  private sanitizePathSegment(value: string): string {
    const sanitized = value.replace(/[^A-Za-z0-9_-]/g, '');
    if (!sanitized) {
      throw new BadRequestException('Geçersiz fatura numarası');
    }
    return sanitized;
  }

  private getInvoicesUploadDir(): string {
    return path.resolve(process.cwd(), 'uploads', 'invoices');
  }

  private resolveSafeInvoicePdfPath(fileName: string): {
    uploadDir: string;
    filePath: string;
  } {
    const uploadDir = this.getInvoicesUploadDir();
    const filePath = path.resolve(uploadDir, fileName);
    const relative = path.relative(uploadDir, filePath);

    if (
      !relative ||
      relative.startsWith('..') ||
      path.isAbsolute(relative) ||
      relative.includes(path.sep)
    ) {
      throw new BadRequestException('Geçersiz fatura dosya yolu');
    }

    return { uploadDir, filePath };
  }

  private resolveSafeStoredPdfUrl(pdfUrl: string): string {
    const uploadDir = this.getInvoicesUploadDir();
    const normalized = pdfUrl.replace(/^[/\\]+/, '');
    const resolved = path.resolve(process.cwd(), normalized);
    const relative = path.relative(uploadDir, resolved);

    if (
      !relative ||
      relative.startsWith('..') ||
      path.isAbsolute(relative) ||
      relative.includes(path.sep)
    ) {
      throw new BadRequestException('Geçersiz fatura dosya yolu');
    }

    return resolved;
  }

  async createReturnInvoice(orderNumber: string, reason: string) {
    const order = await this.prisma.order.findUnique({
      where: { orderNumber },
      include: {
        items: { include: { variant: { include: { product: true } } } },
        customer: true,
      },
    });

    if (!order) {
      throw new NotFoundException(
        'Belirtilen sipariş numarasına ait sipariş bulunamadı.',
      );
    }

    // Create a Return record
    const returnRecord = await this.prisma.return.create({
      data: {
        orderId: order.id,
        reason,
        refundAmount: order.totalAmount,
        status: 'APPROVED',
      },
    });

    // Generate a PDF for the Return Invoice
    const doc = new PDFDocument({ margin: 50 });
    const safeOrderNumber = this.sanitizePathSegment(orderNumber);
    const fileName = `return-invoice-${safeOrderNumber}-${Date.now()}.pdf`;
    const { uploadDir, filePath } = this.resolveSafeInvoicePdfPath(fileName);

    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    // Font Kayıtları (Türkçe Karakter Desteği İçin)
    registerTurkishPdfFonts(doc);

    const stream = fs.createWriteStream(filePath);

    doc.pipe(stream);

    doc
      .font(PDF_FONT_BOLD)
      .fontSize(20)
      .text('Peyker Moda', { align: 'center' });
    doc
      .font(PDF_FONT_REGULAR)
      .fontSize(12)
      .text('İade Faturası', { align: 'center' });
    doc.moveDown();

    doc.fontSize(10).text(`İade Fatura No: IADE-${orderNumber}`);
    doc.text(
      `Tarih: ${new Date().toLocaleDateString('tr-TR', {
        timeZone: this.businessTimezone,
      })}`,
    );
    doc.text(
      `Müşteri: ${order.customer ? `${order.customer.firstName} ${order.customer.lastName}` : 'Bilinmeyen Müşteri'}`,
    );
    doc.text(`İade Nedeni: ${reason}`);
    doc.moveDown();

    doc.text('İade Edilen Ürünler:', { underline: true });
    order.items.forEach((item, index) => {
      const productName = item.variant?.product?.name || 'Ürün';
      doc.text(
        `${index + 1}. ${productName} x ${item.quantity} = ${item.total} TL`,
      );
    });
    doc.moveDown();

    doc
      .font(PDF_FONT_BOLD)
      .fontSize(12)
      .text(
        `İade Edilecek Toplam Tutar: ${Number(order.totalAmount).toFixed(2)} TL`,
        { align: 'right' },
      );

    doc.end();

    return {
      success: true,
      message: 'İade faturası başarıyla oluşturuldu.',
      returnId: returnRecord.id,
      pdfUrl: `/uploads/invoices/${fileName}`,
    };
  }
}
