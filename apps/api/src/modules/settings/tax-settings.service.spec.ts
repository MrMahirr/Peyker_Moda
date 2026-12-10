import { BadRequestException, Logger } from '@nestjs/common';
import { DEFAULT_TAX_RATE } from '../../common/utils';
import { PrismaService } from '../../prisma/prisma.service';
import {
  TAX_RATE_CACHE_TTL_MS,
  TaxSettingsService,
} from './tax-settings.service';

describe('TaxSettingsService', () => {
  let service: TaxSettingsService;
  let prisma: {
    setting: {
      findUnique: jest.Mock;
      upsert: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let warnSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-03T12:00:00.000Z'));

    prisma = {
      setting: {
        findUnique: jest.fn(),
        upsert: jest.fn().mockImplementation((args) => Promise.resolve(args)),
      },
      $transaction: jest
        .fn()
        .mockImplementation((ops: Promise<unknown>[]) => Promise.all(ops)),
    };

    service = new TaxSettingsService(prisma as unknown as PrismaService);
    warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => {
    warnSpy.mockRestore();
    jest.useRealTimers();
  });

  describe('fallback chain', () => {
    it('returns canonical taxRate when configured', async () => {
      prisma.setting.findUnique.mockResolvedValueOnce({ value: '10' });

      await expect(service.getTaxRate()).resolves.toBe(10);
      expect(prisma.setting.findUnique).toHaveBeenCalledTimes(1);
      expect(prisma.setting.findUnique).toHaveBeenCalledWith({
        where: { key: 'taxRate' },
        select: { value: true },
      });
    });

    it('falls back to legacy receiptTaxRate when taxRate is missing', async () => {
      prisma.setting.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ value: '18' });

      await expect(service.getTaxRate()).resolves.toBe(18);
      expect(prisma.setting.findUnique).toHaveBeenNthCalledWith(1, {
        where: { key: 'taxRate' },
        select: { value: true },
      });
      expect(prisma.setting.findUnique).toHaveBeenNthCalledWith(2, {
        where: { key: 'receiptTaxRate' },
        select: { value: true },
      });
    });

    it('falls back to DEFAULT_TAX_RATE (20) when both taxRate and receiptTaxRate are missing', async () => {
      prisma.setting.findUnique.mockResolvedValue(null);

      await expect(service.getTaxRate()).resolves.toBe(DEFAULT_TAX_RATE);
      await expect(service.getTaxRate()).resolves.toBe(20);
    });

    it('falls back when stored taxRate is invalid', async () => {
      prisma.setting.findUnique
        .mockResolvedValueOnce({ value: '12.5' })
        .mockResolvedValueOnce({ value: '8' });

      await expect(service.getTaxRate()).resolves.toBe(8);
      expect(warnSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('cache and invalidation', () => {
    it('serves subsequent reads from in-memory cache within TTL', async () => {
      prisma.setting.findUnique.mockResolvedValueOnce({ value: '10' });

      await expect(service.getTaxRate()).resolves.toBe(10);
      await expect(service.getTaxRate()).resolves.toBe(10);

      expect(prisma.setting.findUnique).toHaveBeenCalledTimes(1);
    });

    it('re-queries the database after cache TTL expires', async () => {
      prisma.setting.findUnique
        .mockResolvedValueOnce({ value: '10' })
        .mockResolvedValueOnce({ value: '20' });

      await expect(service.getTaxRate()).resolves.toBe(10);
      jest.advanceTimersByTime(TAX_RATE_CACHE_TTL_MS + 1);
      await expect(service.getTaxRate()).resolves.toBe(20);

      expect(prisma.setting.findUnique).toHaveBeenCalledTimes(2);
    });

    it('invalidates cache on setTaxRate and syncs both taxRate and receiptTaxRate', async () => {
      prisma.setting.findUnique
        .mockResolvedValueOnce({ value: '20' })
        .mockResolvedValueOnce({ value: '10' });

      await expect(service.getTaxRate()).resolves.toBe(20);
      expect(prisma.setting.findUnique).toHaveBeenCalledTimes(1);

      await expect(service.setTaxRate(10)).resolves.toBe(10);

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.setting.upsert).toHaveBeenCalledWith({
        where: { key: 'taxRate' },
        create: { key: 'taxRate', value: '10' },
        update: { value: '10' },
      });
      expect(prisma.setting.upsert).toHaveBeenCalledWith({
        where: { key: 'receiptTaxRate' },
        create: { key: 'receiptTaxRate', value: '10' },
        update: { value: '10' },
      });

      // Cache must be invalidated so the next read hits the DB
      await expect(service.getTaxRate()).resolves.toBe(10);
      expect(prisma.setting.findUnique).toHaveBeenCalledTimes(2);
    });

    it('re-queries after explicit invalidateCache()', async () => {
      prisma.setting.findUnique
        .mockResolvedValueOnce({ value: '20' })
        .mockResolvedValueOnce({ value: '1' });

      await expect(service.getTaxRate()).resolves.toBe(20);
      service.invalidateCache();
      await expect(service.getTaxRate()).resolves.toBe(1);

      expect(prisma.setting.findUnique).toHaveBeenCalledTimes(2);
    });
  });

  describe('validation', () => {
    it('accepts boundary values 0 and 100', async () => {
      await expect(service.setTaxRate(0)).resolves.toBe(0);
      await expect(service.setTaxRate(100)).resolves.toBe(100);
      expect(prisma.$transaction).toHaveBeenCalledTimes(2);
    });

    it.each([
      -1,
      101,
      18.5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      '20' as unknown as number,
    ])(
      'rejects invalid taxRate %p with BadRequestException without writing to DB',
      async (invalidRate) => {
        await expect(service.setTaxRate(invalidRate)).rejects.toThrow(
          BadRequestException,
        );
        expect(prisma.$transaction).not.toHaveBeenCalled();
        expect(prisma.setting.upsert).not.toHaveBeenCalled();
      },
    );
  });
});
