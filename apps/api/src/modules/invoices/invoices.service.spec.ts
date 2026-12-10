import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { InvoiceStatus } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import { PassThrough } from 'stream';
import PDFDocument from 'pdfkit';
import { DEFAULT_TAX_RATE, toCents } from '../../common/utils';
import { PrismaService } from '../../prisma/prisma.service';
import { TaxSettingsService } from '../settings/tax-settings.service';
import { CreateInvoiceDto } from './dto';
import { InvoicesService } from './invoices.service';

jest.mock('fs', () => {
  const actual = jest.requireActual<typeof import('fs')>('fs');
  return {
    ...actual,
    createWriteStream: jest.fn(actual.createWriteStream),
    mkdirSync: jest.fn(actual.mkdirSync),
  };
});

describe('InvoicesService', () => {
  let service: InvoicesService;
  let taxSettingsService: TaxSettingsService;
  let prisma: {
    order: { findUnique: jest.Mock };
    invoice: { create: jest.Mock; findUnique: jest.Mock; update: jest.Mock };
    setting: { findUnique: jest.Mock };
  };

  beforeEach(() => {
    prisma = {
      order: { findUnique: jest.fn() },
      invoice: {
        create: jest
          .fn()
          .mockImplementation(({ data }) =>
            Promise.resolve({ id: 'inv-1', ...data }),
          ),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      setting: { findUnique: jest.fn() },
    };

    taxSettingsService = new TaxSettingsService(
      prisma as unknown as PrismaService,
    );
    service = new InvoicesService(
      prisma as unknown as PrismaService,
      taxSettingsService,
    );
    jest.spyOn(service, 'generatePdf').mockResolvedValue(undefined);
  });

  it('uses app.businessTimezone for invoice date filters', async () => {
    const invoiceModel = prisma.invoice as unknown as {
      findMany: jest.Mock;
      count: jest.Mock;
    };
    invoiceModel.findMany = jest.fn().mockResolvedValue([]);
    invoiceModel.count = jest.fn().mockResolvedValue(0);
    const configuredService = new InvoicesService(
      prisma as unknown as PrismaService,
      taxSettingsService,
      { get: jest.fn(() => 'UTC') } as never,
    );

    await configuredService.findAll({ startDate: '2026-01-01' });

    expect(invoiceModel.findMany.mock.calls[0][0].where.createdAt.gte).toEqual(
      new Date('2026-01-01T00:00:00.000Z'),
    );
  });

  it('copies stored order taxRate and taxAmount without querying current tax setting', async () => {
    prisma.order.findUnique.mockResolvedValue({
      id: 'ord-snap-1',
      totalAmount: 139.99,
      shippingCost: 29.99,
      taxRate: 10,
      taxAmount: 10,
      invoice: null,
      customer: { firstName: 'Ayşe', lastName: 'Yılmaz' },
      items: [],
    });
    prisma.setting.findUnique.mockResolvedValue({ value: '20' });

    const invoice = await service.create({ orderId: 'ord-snap-1' });

    expect(prisma.setting.findUnique).not.toHaveBeenCalled();
    expect(invoice.taxRate).toBe(10);
    expect(invoice.taxAmount).toBe(10);
    expect(invoice.amount).toBe(139.99);
  });

  it('falls back to configured taxRate from settings for legacy orders with taxRate null', async () => {
    prisma.order.findUnique.mockResolvedValue({
      id: 'ord-1',
      totalAmount: 110,
      taxRate: null,
      taxAmount: null,
      invoice: null,
      customer: { firstName: 'Ayşe', lastName: 'Yılmaz' },
      items: [],
    });
    prisma.setting.findUnique.mockResolvedValueOnce({ value: '10' });

    const invoice = await service.create({ orderId: 'ord-1' });

    expect(prisma.setting.findUnique).toHaveBeenCalledWith({
      where: { key: 'taxRate' },
      select: { value: true },
    });
    expect(invoice.taxRate).toBe(10);
    expect(invoice.taxAmount).toBe(10);
  });

  it('falls back to receiptTaxRate when taxRate setting is missing on legacy order', async () => {
    prisma.order.findUnique.mockResolvedValue({
      id: 'ord-receipt',
      totalAmount: 118,
      taxRate: null,
      invoice: null,
      customer: null,
      items: [],
    });
    prisma.setting.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ value: '18' });

    const invoice = await service.create({ orderId: 'ord-receipt' });

    expect(invoice.taxRate).toBe(18);
    expect(invoice.taxAmount).toBe(18);
  });

  it('falls back to DEFAULT_TAX_RATE (20) when settings are missing on legacy order', async () => {
    prisma.order.findUnique.mockResolvedValue({
      id: 'ord-2',
      totalAmount: 120,
      taxRate: null,
      invoice: null,
      customer: null,
      items: [],
    });
    prisma.setting.findUnique.mockResolvedValue(null);

    const invoice = await service.create({ orderId: 'ord-2' });

    expect(invoice.taxRate).toBe(DEFAULT_TAX_RATE);
    expect(invoice.taxRate).toBe(20);
    expect(invoice.taxAmount).toBe(20);
  });

  it('computes manual invoice amount and taxAmount server-side from items (ignoring any client totals)', async () => {
    const invoice = await service.create({
      customerName: 'Test Müşteri',
      items: [
        { productName: 'Elbise', quantity: 2, unitPrice: 100, taxRate: 10 }, // net 200, tax 20, gross 220
        { productName: 'Kemer', quantity: 1, unitPrice: 50, taxRate: 20 }, // net 50, tax 10, gross 60
      ],
    });

    expect(invoice.amount).toBe(280);
    expect(invoice.taxAmount).toBe(30);
    // 10% dominates by gross (220 vs 60)
    expect(invoice.taxRate).toBe(10);
    expect(prisma.setting.findUnique).not.toHaveBeenCalled();
  });

  it('preserves explicit zero taxRate on manual invoice items', async () => {
    const invoice = await service.create({
      customerName: 'İhracat Müşteri',
      items: [
        { productName: 'Elbise', quantity: 1, unitPrice: 100, taxRate: 0 },
      ],
    });

    expect(invoice.taxRate).toBe(0);
    expect(invoice.taxAmount).toBe(0);
    expect(invoice.amount).toBe(100);
    expect(prisma.setting.findUnique).not.toHaveBeenCalled();
  });

  it('rejects client-supplied total/tax/subtotal and invalid InvoiceStatus in CreateInvoiceDto', async () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    });

    await expect(
      pipe.transform(
        {
          customerName: 'Test',
          total: 1,
          tax: 0,
          items: [
            { productName: 'Elbise', quantity: 1, unitPrice: 100, taxRate: 20 },
          ],
        },
        { type: 'body', metatype: CreateInvoiceDto },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      pipe.transform(
        {
          customerName: 'Test',
          status: 'INVALID_STATUS',
          items: [
            { productName: 'Elbise', quantity: 1, unitPrice: 100, taxRate: 20 },
          ],
        },
        { type: 'body', metatype: CreateInvoiceDto },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      pipe.transform(
        {
          customerName: 'Test',
          status: InvoiceStatus.ISSUED,
          items: [
            { productName: 'Elbise', quantity: 1, unitPrice: 100, taxRate: 20 },
          ],
        },
        { type: 'body', metatype: CreateInvoiceDto },
      ),
    ).resolves.toMatchObject({ status: InvoiceStatus.ISSUED });
  });

  it('rejects invalid InvoiceStatus in updateStatus', async () => {
    await expect(
      service.updateStatus('inv-1', 'NOT_A_STATUS' as InvoiceStatus),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects path traversal invoiceNumber on create and in DTO validation (L4)', async () => {
    await expect(
      service.create({
        invoiceNumber: '../../etc/passwd',
        customerName: 'Saldırgan',
        items: [
          { productName: 'Ürün', quantity: 1, unitPrice: 100, taxRate: 20 },
        ],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    });

    await expect(
      pipe.transform(
        { invoiceNumber: '../evil' },
        { type: 'body', metatype: CreateInvoiceDto },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      pipe.transform(
        { invoiceNumber: 'INV-2026_001' },
        { type: 'body', metatype: CreateInvoiceDto },
      ),
    ).resolves.toMatchObject({ invoiceNumber: 'INV-2026_001' });
  });

  it('blocks stored pdfUrl path traversal in getPdfPath (L4)', async () => {
    const localPrisma = {
      ...prisma,
      invoice: {
        ...prisma.invoice,
        findUnique: jest.fn().mockResolvedValue({
          id: 'inv-bad',
          invoiceNo: 'INV-1',
          pdfUrl: '/uploads/invoices/../../.env',
          order: null,
        }),
      },
    };
    const localService = new InvoicesService(
      localPrisma as unknown as PrismaService,
      taxSettingsService,
    );

    await expect(localService.getPdfPath('inv-bad')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('sanitizes invoiceNo and verifies path stays inside uploads/invoices during generatePdf (L4)', async () => {
    const localPrisma = {
      ...prisma,
      invoice: {
        ...prisma.invoice,
        findUnique: jest.fn().mockResolvedValue({
          id: 'inv-safe',
          invoiceNo: '../../INV_2026-01',
          customerName: 'Test',
          amount: 120,
          taxRate: 20,
          taxAmount: 20,
          createdAt: new Date('2026-05-01T10:00:00Z'),
          orderId: null,
          items: [
            { productName: 'Elbise', quantity: 1, unitPrice: 100, taxRate: 20 },
          ],
          order: null,
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      setting: {
        ...prisma.setting,
        findMany: jest.fn().mockResolvedValue([]),
      },
    };

    const writeStreamMock = fs.createWriteStream as unknown as jest.Mock;
    const mkdirMock = fs.mkdirSync as unknown as jest.Mock;
    writeStreamMock.mockReset();
    mkdirMock.mockReset();
    writeStreamMock.mockReturnValue(
      new PassThrough() as unknown as fs.WriteStream,
    );
    mkdirMock.mockReturnValue(undefined);

    const localService = new InvoicesService(
      localPrisma as unknown as PrismaService,
      taxSettingsService,
    );
    await localService.generatePdf('inv-safe');

    const expectedDir = path.resolve(process.cwd(), 'uploads', 'invoices');
    const writtenPath = writeStreamMock.mock.calls[0][0] as string;
    expect(writtenPath).toBe(path.join(expectedDir, 'invoice-INV_2026-01.pdf'));
    expect(localPrisma.invoice.update).toHaveBeenCalledWith({
      where: { id: 'inv-safe' },
      data: {
        pdfUrl: '/uploads/invoices/invoice-INV_2026-01.pdf',
        status: 'ISSUED',
      },
    });
  });

  it('includes Kargo Bedeli as a separate invoice item with its own shippingTaxRate and keeps totals consistent with order.totalAmount', async () => {
    prisma.order.findUnique.mockResolvedValue({
      id: 'ord-ship-vat-1',
      totalAmount: 139.99,
      shippingCost: 29.99,
      shippingTaxRate: 20,
      shippingTaxAmount: 5,
      taxRate: 10,
      taxAmount: 15, // 10 goods + 5 shipping
      invoice: null,
      customer: { firstName: 'Fatma', lastName: 'Demir' },
      items: [
        {
          quantity: 1,
          unitPrice: 110,
          total: 110,
          taxRate: 10,
          taxAmount: 10,
          variant: { product: { name: 'Elbise' } },
        },
      ],
    });

    const invoice = await service.create({ orderId: 'ord-ship-vat-1' });

    expect(invoice.amount).toBe(139.99);
    expect(invoice.taxRate).toBe(10);
    expect(invoice.taxAmount).toBe(15);
    expect(invoice.items).toEqual([
      {
        productName: 'Elbise',
        quantity: 1,
        unitPrice: 110,
        total: 110,
        taxRate: 10,
        taxAmount: 10,
      },
      {
        productName: 'Kargo Bedeli',
        quantity: 1,
        unitPrice: 29.99,
        total: 29.99,
        taxRate: 20,
        taxAmount: 5,
      },
    ]);
  });

  it('treats legacy order shipping (shippingTaxRate=null) as 0% VAT while keeping Kargo Bedeli item and existing taxAmount', async () => {
    prisma.order.findUnique.mockResolvedValue({
      id: 'ord-legacy-ship',
      totalAmount: 139.99,
      shippingCost: 29.99,
      shippingTaxRate: null,
      shippingTaxAmount: 0,
      taxRate: 10,
      taxAmount: 10,
      invoice: null,
      customer: { firstName: 'Zeynep', lastName: 'Kaya' },
      items: [
        {
          quantity: 1,
          unitPrice: 110,
          total: 110,
          taxRate: 10,
          taxAmount: 10,
          variant: { product: { name: 'Şal' } },
        },
      ],
    });

    const invoice = await service.create({ orderId: 'ord-legacy-ship' });

    expect(invoice.amount).toBe(139.99);
    expect(invoice.taxAmount).toBe(10);
    expect(invoice.items).toEqual([
      expect.objectContaining({
        productName: 'Şal',
        taxRate: 10,
        taxAmount: 10,
      }),
      {
        productName: 'Kargo Bedeli',
        quantity: 1,
        unitPrice: 29.99,
        total: 29.99,
        taxRate: 0,
        taxAmount: 0,
      },
    ]);
  });

  it('generates PDF for order with mixed goods/shipping VAT rates without errors', async () => {
    const localPrisma = {
      ...prisma,
      invoice: {
        ...prisma.invoice,
        findUnique: jest.fn().mockResolvedValue({
          id: 'inv-ship-pdf',
          invoiceNo: 'INV-SHIP-01',
          customerName: 'Fatma Demir',
          amount: 139.99,
          taxRate: 10,
          taxAmount: 15,
          createdAt: new Date('2026-12-06T10:00:00Z'),
          orderId: 'ord-ship-vat-1',
          items: null,
          order: {
            shippingCost: 29.99,
            shippingTaxRate: 20,
            shippingTaxAmount: 5,
            customer: { phone: '05551112233' },
            items: [
              {
                quantity: 1,
                unitPrice: 110,
                total: 110,
                variant: { product: { name: 'Elbise' } },
              },
            ],
          },
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      setting: {
        ...prisma.setting,
        findMany: jest.fn().mockResolvedValue([]),
      },
    };

    const writeStreamMock = fs.createWriteStream as unknown as jest.Mock;
    const mkdirMock = fs.mkdirSync as unknown as jest.Mock;
    writeStreamMock.mockReset();
    mkdirMock.mockReset();
    writeStreamMock.mockReturnValue(
      new PassThrough() as unknown as fs.WriteStream,
    );
    mkdirMock.mockReturnValue(undefined);

    const localService = new InvoicesService(
      localPrisma as unknown as PrismaService,
      taxSettingsService,
    );
    await localService.generatePdf('inv-ship-pdf');

    expect(localPrisma.invoice.update).toHaveBeenCalledWith({
      where: { id: 'inv-ship-pdf' },
      data: {
        pdfUrl: '/uploads/invoices/invoice-INV-SHIP-01.pdf',
        status: 'ISSUED',
      },
    });
  });

  describe('buildOrderInvoiceItems invariants & legacy handling (ORTA-1, ORTA-3)', () => {
    const expectInvoiceItemInvariants = (invoice: {
      amount: unknown;
      taxAmount: unknown;
      items: Array<{ total: number; taxAmount: number }>;
    }) => {
      const sumTotalCents = invoice.items.reduce(
        (sum, item) => sum + toCents(item.total),
        0,
      );
      const sumTaxCents = invoice.items.reduce(
        (sum, item) => sum + toCents(item.taxAmount),
        0,
      );
      expect(sumTotalCents).toBe(toCents(Number(invoice.amount)));
      expect(sumTaxCents).toBe(toCents(Number(invoice.taxAmount)));
    };

    it('adds negative İndirim item for order-level coupon with shipping and preserves exact kuruş invariants', async () => {
      // Ara toplam 400 TL @ %20 (indirim öncesi KDV 66.67 TL), kupon -40 TL -> net ürün 360 TL (KDV 60.00 TL)
      // Kargo 29.99 TL @ %20 (KDV 5.00 TL) -> fatura toplam 389.99 TL, toplam KDV 65.00 TL
      prisma.order.findUnique.mockResolvedValue({
        id: 'ord-coupon-1',
        subtotal: 400,
        discountAmount: 40,
        shippingCost: 29.99,
        shippingTaxRate: 20,
        shippingTaxAmount: 5,
        totalAmount: 389.99,
        taxRate: 20,
        taxAmount: 65,
        invoice: null,
        customer: { firstName: 'Ayşe', lastName: 'Yılmaz' },
        items: [
          {
            quantity: 2,
            unitPrice: 200,
            discount: 0,
            total: 400,
            taxRate: 20,
            taxAmount: 60, // DB'de indirim sonrası saklanan KDV
            variant: { product: { name: 'Kaban' } },
          },
        ],
      });

      const invoice = await service.create({ orderId: 'ord-coupon-1' });
      const items = invoice.items as Array<{
        productName: string;
        quantity: number;
        unitPrice: number;
        total: number;
        taxRate: number;
        taxAmount: number;
      }>;

      expect(items).toEqual([
        {
          productName: 'Kaban',
          quantity: 2,
          unitPrice: 200,
          total: 400,
          taxRate: 20,
          taxAmount: 66.67,
        },
        {
          productName: 'İndirim',
          quantity: 1,
          unitPrice: -40,
          total: -40,
          taxRate: 20,
          taxAmount: -6.67,
        },
        {
          productName: 'Kargo Bedeli',
          quantity: 1,
          unitPrice: 29.99,
          total: 29.99,
          taxRate: 20,
          taxAmount: 5,
        },
      ]);
      expectInvoiceItemInvariants({
        amount: invoice.amount,
        taxAmount: invoice.taxAmount,
        items,
      });
    });

    it('handles line-level discount without extra İndirim row, and combines line + order discount accurately', async () => {
      // Yalnız satır indirimi: 2x100 = 200, satır indirimi 20 -> item.total = 180, order.discountAmount = 0
      prisma.order.findUnique.mockResolvedValueOnce({
        id: 'ord-line-disc-only',
        subtotal: 180,
        discountAmount: 0,
        shippingCost: 0,
        shippingTaxRate: 20,
        shippingTaxAmount: 0,
        totalAmount: 180,
        taxRate: 20,
        taxAmount: 30,
        invoice: null,
        customer: { firstName: 'Elif', lastName: 'Ak' },
        items: [
          {
            quantity: 2,
            unitPrice: 100,
            discount: 20,
            total: 180,
            taxRate: 20,
            taxAmount: 30,
            variant: { product: { name: 'Bluz' } },
          },
        ],
      });

      const invLineOnly = await service.create({
        orderId: 'ord-line-disc-only',
      });
      const itemsLineOnly = invLineOnly.items as Array<{
        productName: string;
        total: number;
        taxAmount: number;
      }>;
      expect(itemsLineOnly).toHaveLength(1);
      expect(itemsLineOnly[0]).toMatchObject({
        productName: 'Bluz',
        total: 180,
        taxAmount: 30,
      });
      expectInvoiceItemInvariants({
        amount: invLineOnly.amount,
        taxAmount: invLineOnly.taxAmount,
        items: itemsLineOnly,
      });

      // Satır indirimi (total=180) + kupon (-30) + ücretsiz kargo -> totalAmount=150, taxAmount=25
      prisma.order.findUnique.mockResolvedValueOnce({
        id: 'ord-line-and-coupon',
        subtotal: 180,
        discountAmount: 30,
        shippingCost: 0,
        shippingTaxRate: 20,
        shippingTaxAmount: 0,
        totalAmount: 150,
        taxRate: 20,
        taxAmount: 25,
        invoice: null,
        customer: { firstName: 'Elif', lastName: 'Ak' },
        items: [
          {
            quantity: 2,
            unitPrice: 100,
            discount: 20,
            total: 180,
            taxRate: 20,
            taxAmount: 25,
            variant: { product: { name: 'Bluz' } },
          },
        ],
      });

      const invCombined = await service.create({
        orderId: 'ord-line-and-coupon',
      });
      const itemsCombined = invCombined.items as Array<{
        productName: string;
        total: number;
        taxRate: number;
        taxAmount: number;
      }>;
      expect(itemsCombined).toEqual([
        expect.objectContaining({
          productName: 'Bluz',
          total: 180,
          taxRate: 20,
          taxAmount: 30,
        }),
        {
          productName: 'İndirim',
          quantity: 1,
          unitPrice: -30,
          total: -30,
          taxRate: 20,
          taxAmount: -5,
        },
      ]);
      expectInvoiceItemInvariants({
        amount: invCombined.amount,
        taxAmount: invCombined.taxAmount,
        items: itemsCombined,
      });
    });

    it('uses goodsTaxRate (not DB default 0) for legacy orders where order.taxRate is null (ORTA-3)', async () => {
      // KDV snapshot'ı öncesi eski sipariş: order.taxRate=null, shippingTaxRate=null,
      // OrderItem.taxRate=0 (Prisma @default(0)), OrderItem.taxAmount=0 (Prisma @default(0))
      prisma.order.findUnique.mockResolvedValue({
        id: 'ord-legacy-items',
        subtotal: 220,
        discountAmount: 0,
        shippingCost: 29.99,
        shippingTaxRate: null,
        shippingTaxAmount: 0,
        totalAmount: 249.99,
        taxRate: null,
        taxAmount: 0,
        invoice: null,
        customer: { firstName: 'Merve', lastName: 'Can' },
        items: [
          {
            quantity: 1,
            unitPrice: 110,
            total: 110,
            taxRate: 0,
            taxAmount: 0,
            variant: { product: { name: 'Tunik' } },
          },
          {
            quantity: 1,
            unitPrice: 110,
            total: 110,
            taxRate: 0,
            taxAmount: 0,
            variant: { product: { name: 'Etek' } },
          },
        ],
      });
      prisma.setting.findUnique.mockResolvedValueOnce({ value: '10' });

      const invoice = await service.create({ orderId: 'ord-legacy-items' });
      const items = invoice.items as Array<{
        productName: string;
        total: number;
        taxRate: number;
        taxAmount: number;
      }>;

      expect(invoice.taxRate).toBe(10);
      expect(invoice.taxAmount).toBe(20);
      expect(items).toEqual([
        {
          productName: 'Tunik',
          quantity: 1,
          unitPrice: 110,
          total: 110,
          taxRate: 10,
          taxAmount: 10,
        },
        {
          productName: 'Etek',
          quantity: 1,
          unitPrice: 110,
          total: 110,
          taxRate: 10,
          taxAmount: 10,
        },
        {
          productName: 'Kargo Bedeli',
          quantity: 1,
          unitPrice: 29.99,
          total: 29.99,
          taxRate: 0,
          taxAmount: 0,
        },
      ]);
      expectInvoiceItemInvariants({
        amount: invoice.amount,
        taxAmount: invoice.taxAmount,
        items,
      });
    });

    it('splits order discount into per-rate negative İndirim rows when items have mixed VAT rates', async () => {
      // Ürün 1: 220 TL @ %10 (brüt KDV 20 TL), Ürün 2: 120 TL @ %20 (brüt KDV 20 TL)
      // Sipariş indirimi: 34 TL (%10 gruba 22 TL -> KDV -2 TL, %20 gruba 12 TL -> KDV -2 TL)
      // Net mal KDV = 36 TL; Kargo 29.99 TL @ %20 (KDV 5 TL) -> toplam 335.99 TL, toplam KDV 41 TL
      prisma.order.findUnique.mockResolvedValue({
        id: 'ord-mixed-vat',
        subtotal: 340,
        discountAmount: 34,
        shippingCost: 29.99,
        shippingTaxRate: 20,
        shippingTaxAmount: 5,
        totalAmount: 335.99,
        taxRate: 10,
        taxAmount: 41,
        invoice: null,
        customer: { firstName: 'Seda', lastName: 'Yıldız' },
        items: [
          {
            quantity: 1,
            unitPrice: 220,
            total: 220,
            taxRate: 10,
            taxAmount: 18,
            variant: { product: { name: 'Elbise' } },
          },
          {
            quantity: 1,
            unitPrice: 120,
            total: 120,
            taxRate: 20,
            taxAmount: 18,
            variant: { product: { name: 'Çanta' } },
          },
        ],
      });

      const invoice = await service.create({ orderId: 'ord-mixed-vat' });
      const items = invoice.items as Array<{
        productName: string;
        quantity: number;
        unitPrice: number;
        total: number;
        taxRate: number;
        taxAmount: number;
      }>;

      expect(items).toEqual([
        {
          productName: 'Elbise',
          quantity: 1,
          unitPrice: 220,
          total: 220,
          taxRate: 10,
          taxAmount: 20,
        },
        {
          productName: 'Çanta',
          quantity: 1,
          unitPrice: 120,
          total: 120,
          taxRate: 20,
          taxAmount: 20,
        },
        {
          productName: 'İndirim (KDV %10)',
          quantity: 1,
          unitPrice: -22,
          total: -22,
          taxRate: 10,
          taxAmount: -2,
        },
        {
          productName: 'İndirim (KDV %20)',
          quantity: 1,
          unitPrice: -12,
          total: -12,
          taxRate: 20,
          taxAmount: -2,
        },
        {
          productName: 'Kargo Bedeli',
          quantity: 1,
          unitPrice: 29.99,
          total: 29.99,
          taxRate: 20,
          taxAmount: 5,
        },
      ]);
      expectInvoiceItemInvariants({
        amount: invoice.amount,
        taxAmount: invoice.taxAmount,
        items,
      });
    });
  });

  it('omits VAT rate from PDF shipping label when shippingTaxRate is null on legacy order (DÜŞÜK-6)', async () => {
    const localPrisma = {
      ...prisma,
      invoice: {
        ...prisma.invoice,
        findUnique: jest.fn().mockResolvedValue({
          id: 'inv-legacy-ship-pdf',
          invoiceNo: 'INV-LEGACY-01',
          customerName: 'Zeynep Kaya',
          amount: 139.99,
          taxRate: 10,
          taxAmount: 10,
          createdAt: new Date('2026-12-06T10:00:00Z'),
          orderId: 'ord-legacy-ship',
          items: null,
          order: {
            shippingCost: 29.99,
            shippingTaxRate: null,
            shippingTaxAmount: 0,
            customer: { phone: '05551112233' },
            items: [
              {
                quantity: 1,
                unitPrice: 110,
                total: 110,
                variant: { product: { name: 'Şal' } },
              },
            ],
          },
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      setting: {
        ...prisma.setting,
        findMany: jest.fn().mockResolvedValue([]),
      },
    };

    const writeStreamMock = fs.createWriteStream as unknown as jest.Mock;
    const mkdirMock = fs.mkdirSync as unknown as jest.Mock;
    writeStreamMock.mockReset();
    mkdirMock.mockReset();
    writeStreamMock.mockReturnValue(
      new PassThrough() as unknown as fs.WriteStream,
    );
    mkdirMock.mockReturnValue(undefined);

    const textSpy = jest.spyOn(PDFDocument.prototype, 'text');
    try {
      const localService = new InvoicesService(
        localPrisma as unknown as PrismaService,
        taxSettingsService,
      );
      await localService.generatePdf('inv-legacy-ship-pdf');

      const renderedTexts = textSpy.mock.calls.map((call) => String(call[0]));
      expect(renderedTexts).toContain('Kargo Bedeli');
      expect(renderedTexts).not.toContain('Kargo Bedeli (KDV %0)');
    } finally {
      textSpy.mockRestore();
    }
  });

  describe('PDF line items consistency & invariant warning (F1d-fix2)', () => {
    it('renders negative İndirim rows from invoice.items in PDF so PDF line totals equal invoice.amount (coupon + shipping)', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'ord-pdf-coupon',
        orderNumber: 'ORD-2026-0100',
        subtotal: 400,
        discountAmount: 40,
        shippingCost: 29.99,
        shippingTaxRate: 20,
        shippingTaxAmount: 5,
        totalAmount: 389.99,
        taxRate: 20,
        taxAmount: 65,
        invoice: null,
        customer: { firstName: 'Ayşe', lastName: 'Yılmaz' },
        items: [
          {
            quantity: 2,
            unitPrice: 200,
            discount: 0,
            total: 400,
            taxRate: 20,
            taxAmount: 60,
            variant: { product: { name: 'Kaban' } },
          },
        ],
      });

      const created = await service.create({ orderId: 'ord-pdf-coupon' });

      const invoiceRecord = {
        id: 'inv-pdf-coupon',
        invoiceNo: 'INV-COUPON-01',
        customerName: 'Ayşe Yılmaz',
        amount: created.amount,
        taxRate: created.taxRate,
        taxAmount: created.taxAmount,
        createdAt: new Date('2026-12-06T10:00:00Z'),
        orderId: 'ord-pdf-coupon',
        items: created.items,
        order: {
          shippingCost: 29.99,
          shippingTaxRate: 20,
          shippingTaxAmount: 5,
          customer: { phone: '05551112233' },
          items: [
            {
              quantity: 2,
              unitPrice: 200,
              total: 400,
              variant: { product: { name: 'Kaban' } },
            },
          ],
        },
      };

      const pdfLines = service.resolvePdfInvoiceLines(invoiceRecord);
      const pdfSumCents = pdfLines.reduce(
        (sum, line) => sum + toCents(line.total),
        0,
      );
      expect(pdfSumCents).toBe(toCents(Number(invoiceRecord.amount)));
      expect(pdfLines).toEqual([
        { name: 'Kaban', quantity: 2, unitPrice: 200, total: 400 },
        { name: 'İndirim', quantity: 1, unitPrice: -40, total: -40 },
        {
          name: 'Kargo Bedeli (KDV %20)',
          quantity: 1,
          unitPrice: 29.99,
          total: 29.99,
        },
      ]);

      const localPrisma = {
        ...prisma,
        invoice: {
          ...prisma.invoice,
          findUnique: jest.fn().mockResolvedValue(invoiceRecord),
          update: jest.fn().mockResolvedValue({}),
        },
        setting: {
          ...prisma.setting,
          findMany: jest.fn().mockResolvedValue([]),
        },
      };

      const writeStreamMock = fs.createWriteStream as unknown as jest.Mock;
      const mkdirMock = fs.mkdirSync as unknown as jest.Mock;
      writeStreamMock.mockReset();
      mkdirMock.mockReset();
      writeStreamMock.mockReturnValue(
        new PassThrough() as unknown as fs.WriteStream,
      );
      mkdirMock.mockReturnValue(undefined);

      const textSpy = jest.spyOn(PDFDocument.prototype, 'text');
      try {
        const localService = new InvoicesService(
          localPrisma as unknown as PrismaService,
          taxSettingsService,
        );
        await localService.generatePdf('inv-pdf-coupon');

        const renderedTexts = textSpy.mock.calls.map((call) => String(call[0]));
        expect(renderedTexts).toContain('Kaban');
        expect(renderedTexts).toContain('İndirim');
        expect(renderedTexts).toContain('Kargo Bedeli (KDV %20)');
      } finally {
        textSpy.mockRestore();
      }
    });

    it('keeps PDF line total sum equal to invoice.amount for mixed VAT rate order with coupon and shipping', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'ord-pdf-mixed',
        orderNumber: 'ORD-2026-0101',
        subtotal: 340,
        discountAmount: 34,
        shippingCost: 29.99,
        shippingTaxRate: 20,
        shippingTaxAmount: 5,
        totalAmount: 335.99,
        taxRate: 10,
        taxAmount: 41,
        invoice: null,
        customer: { firstName: 'Seda', lastName: 'Yıldız' },
        items: [
          {
            quantity: 1,
            unitPrice: 220,
            total: 220,
            taxRate: 10,
            taxAmount: 18,
            variant: { product: { name: 'Elbise' } },
          },
          {
            quantity: 1,
            unitPrice: 120,
            total: 120,
            taxRate: 20,
            taxAmount: 18,
            variant: { product: { name: 'Çanta' } },
          },
        ],
      });

      const created = await service.create({ orderId: 'ord-pdf-mixed' });
      const pdfLines = service.resolvePdfInvoiceLines({
        orderId: 'ord-pdf-mixed',
        items: created.items,
        order: {
          shippingCost: 29.99,
          shippingTaxRate: 20,
          items: [
            {
              quantity: 1,
              unitPrice: 220,
              total: 220,
              variant: { product: { name: 'Elbise' } },
            },
            {
              quantity: 1,
              unitPrice: 120,
              total: 120,
              variant: { product: { name: 'Çanta' } },
            },
          ],
        },
      });

      const pdfSumCents = pdfLines.reduce(
        (sum, line) => sum + toCents(line.total),
        0,
      );
      expect(pdfSumCents).toBe(toCents(Number(created.amount)));
      expect(pdfLines.map((l) => l.name)).toEqual([
        'Elbise',
        'Çanta',
        'İndirim (KDV %10)',
        'İndirim (KDV %20)',
        'Kargo Bedeli (KDV %20)',
      ]);
    });

    it('logs a warning with orderNumber when items + shipping is less than order.totalAmount', async () => {
      const warnSpy = jest
        .spyOn(
          (service as unknown as { logger: { warn: jest.Mock } }).logger,
          'warn',
        )
        .mockImplementation(() => undefined);

      try {
        prisma.order.findUnique.mockResolvedValue({
          id: 'ord-anomaly-1',
          orderNumber: 'ORD-ANOMALY-99',
          subtotal: 100,
          discountAmount: 0,
          shippingCost: 20,
          shippingTaxRate: 20,
          shippingTaxAmount: 3.33,
          totalAmount: 150, // satırlar (100) + kargo (20) = 120 < 150
          taxRate: 20,
          taxAmount: 25,
          invoice: null,
          customer: { firstName: 'Ali', lastName: 'Veli' },
          items: [
            {
              quantity: 1,
              unitPrice: 100,
              total: 100,
              taxRate: 20,
              taxAmount: 16.67,
              variant: { product: { name: 'Gömlek' } },
            },
          ],
        });

        await service.create({ orderId: 'ord-anomaly-1' });

        expect(warnSpy).toHaveBeenCalledTimes(1);
        expect(warnSpy.mock.calls[0][0]).toContain('ORD-ANOMALY-99');
      } finally {
        warnSpy.mockRestore();
      }
    });
  });
});
