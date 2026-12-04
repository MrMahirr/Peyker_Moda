import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { InvoiceStatus } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import { PassThrough } from 'stream';
import { DEFAULT_TAX_RATE } from '../../common/utils';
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
});
