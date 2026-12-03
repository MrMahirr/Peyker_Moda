import { BadRequestException, ValidationPipe } from '@nestjs/common';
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
    invoice: { create: jest.Mock };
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

  it('uses configured taxRate from settings when creating an order invoice', async () => {
    prisma.order.findUnique.mockResolvedValue({
      id: 'ord-1',
      totalAmount: 110,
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

  it('falls back to receiptTaxRate when taxRate setting is missing', async () => {
    prisma.order.findUnique.mockResolvedValue({
      id: 'ord-receipt',
      totalAmount: 118,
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

  it('falls back to DEFAULT_TAX_RATE (20) when taxRate and receiptTaxRate settings are missing', async () => {
    prisma.order.findUnique.mockResolvedValue({
      id: 'ord-2',
      totalAmount: 120,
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

  it('uses item taxRate on manual invoice without querying settings', async () => {
    const invoice = await service.create({
      customerName: 'Test Müşteri',
      total: 120,
      tax: 20,
      items: [
        { productName: 'Elbise', quantity: 1, unitPrice: 100, taxRate: 20 },
      ],
    });

    expect(invoice.taxRate).toBe(20);
    expect(prisma.setting.findUnique).not.toHaveBeenCalled();
  });

  it('preserves explicit zero taxRate on manual invoice items', async () => {
    const invoice = await service.create({
      customerName: 'İhracat Müşteri',
      total: 100,
      tax: 0,
      items: [
        { productName: 'Elbise', quantity: 1, unitPrice: 100, taxRate: 0 },
      ],
    });

    expect(invoice.taxRate).toBe(0);
    expect(prisma.setting.findUnique).not.toHaveBeenCalled();
  });

  it('rejects path traversal invoiceNumber on create and in DTO validation (L4)', async () => {
    await expect(
      service.create({
        invoiceNumber: '../../etc/passwd',
        customerName: 'Saldırgan',
        total: 100,
        tax: 20,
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
