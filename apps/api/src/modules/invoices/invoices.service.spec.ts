import { DEFAULT_TAX_RATE } from '../../common/utils';
import { PrismaService } from '../../prisma/prisma.service';
import { TaxSettingsService } from '../settings/tax-settings.service';
import { InvoicesService } from './invoices.service';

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
});
