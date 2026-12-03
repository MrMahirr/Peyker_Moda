import { DEFAULT_TAX_RATE } from '../../common/utils';
import { PrismaService } from '../../prisma/prisma.service';
import { TaxSettingsService } from '../settings/tax-settings.service';
import { AccountingReportService } from './accounting-report.service';
import { AccountingStorageService } from './accounting-storage.service';

describe('AccountingReportService (single-source tax rate)', () => {
  let service: AccountingReportService;
  let taxSettingsService: TaxSettingsService;
  let prisma: {
    setting: { findUnique: jest.Mock };
    transaction: { findMany: jest.Mock; aggregate: jest.Mock };
    payment: { findMany: jest.Mock; aggregate: jest.Mock };
  };
  let storage: {
    getZReportSnapshots: jest.Mock;
    getClosedPeriods: jest.Mock;
  };

  beforeEach(() => {
    prisma = {
      setting: { findUnique: jest.fn() },
      transaction: {
        findMany: jest.fn().mockResolvedValue([]),
        aggregate: jest.fn().mockResolvedValue({ _sum: { amount: 0 } }),
      },
      payment: {
        findMany: jest.fn().mockResolvedValue([]),
        aggregate: jest.fn().mockResolvedValue({ _sum: { amount: 0 } }),
      },
    };
    storage = {
      getZReportSnapshots: jest.fn().mockResolvedValue([]),
      getClosedPeriods: jest.fn().mockResolvedValue([]),
    };

    taxSettingsService = new TaxSettingsService(
      prisma as unknown as PrismaService,
    );
    service = new AccountingReportService(
      prisma as unknown as PrismaService,
      storage as unknown as AccountingStorageService,
      taxSettingsService,
    );
  });

  it('uses DEFAULT_TAX_RATE (20) rather than legacy 18 when no tax setting exists', async () => {
    prisma.setting.findUnique.mockResolvedValue(null);
    prisma.payment.findMany.mockResolvedValue([
      { amount: 120, method: 'CASH', createdAt: new Date('2026-05-10T10:00:00Z') },
    ]);

    const zReport = await service.getZReport('daily');
    // 120 * (20 / 120) = 20 (would have been 18.31 with legacy 18%)
    expect(DEFAULT_TAX_RATE).toBe(20);
    expect(zReport.summary.totalTax).toBe(20);
  });

  it('uses configured taxRate from TaxSettingsService in VAT report', async () => {
    prisma.setting.findUnique.mockResolvedValueOnce({ value: '10' });
    prisma.payment.findMany.mockResolvedValue([
      { amount: 110, createdAt: new Date('2026-03-15T10:00:00Z') },
    ]);
    prisma.transaction.findMany.mockResolvedValue([
      { amount: 55, transactionDate: new Date('2026-03-16T10:00:00Z') },
    ]);

    const vatReport = await service.getVatReport(2026);
    const march = vatReport.lines[2];
    expect(march.period).toBe('2026-03');
    expect(march.salesVat).toBe(10);
    expect(march.purchaseVat).toBe(5);
    expect(march.netVat).toBe(5);
  });
});
