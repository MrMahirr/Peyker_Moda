import { BadRequestException, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  DEFAULT_SHIPPING_FREE_THRESHOLD,
  DEFAULT_SHIPPING_STANDARD_COST,
  DEFAULT_SHIPPING_TAX_RATE,
  SHIPPING_FREE_THRESHOLD_SETTING_KEY,
  SHIPPING_SETTINGS_CACHE_TTL_MS,
  SHIPPING_STANDARD_COST_SETTING_KEY,
  SHIPPING_TAX_RATE_SETTING_KEY,
  ShippingSettingsService,
} from './shipping-settings.service';

describe('ShippingSettingsService', () => {
  let service: ShippingSettingsService;
  let prisma: {
    setting: {
      findMany: jest.Mock;
      upsert: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let warnSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-06T12:00:00.000Z'));

    prisma = {
      setting: {
        findMany: jest.fn().mockResolvedValue([]),
        upsert: jest.fn().mockImplementation((args) => Promise.resolve(args)),
      },
      $transaction: jest
        .fn()
        .mockImplementation((ops: Promise<unknown>[]) => Promise.all(ops)),
    };

    service = new ShippingSettingsService(prisma as unknown as PrismaService);
    warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => {
    warnSpy.mockRestore();
    jest.useRealTimers();
  });

  describe('defaults & fallback', () => {
    it('returns default values when no settings are stored', async () => {
      prisma.setting.findMany.mockResolvedValueOnce([]);

      await expect(service.getSettings()).resolves.toEqual({
        standardCost: DEFAULT_SHIPPING_STANDARD_COST,
        freeThreshold: DEFAULT_SHIPPING_FREE_THRESHOLD,
        taxRate: DEFAULT_SHIPPING_TAX_RATE,
      });
    });

    it('reads stored values from Setting table', async () => {
      prisma.setting.findMany.mockResolvedValueOnce([
        { key: SHIPPING_STANDARD_COST_SETTING_KEY, value: '49.9' },
        { key: SHIPPING_FREE_THRESHOLD_SETTING_KEY, value: '750' },
        { key: SHIPPING_TAX_RATE_SETTING_KEY, value: '10' },
      ]);

      await expect(service.getSettings()).resolves.toEqual({
        standardCost: 49.9,
        freeThreshold: 750,
        taxRate: 10,
      });
    });

    it('falls back to defaults and logs warnings when stored values are invalid', async () => {
      prisma.setting.findMany.mockResolvedValueOnce([
        { key: SHIPPING_STANDARD_COST_SETTING_KEY, value: '-5' },
        { key: SHIPPING_FREE_THRESHOLD_SETTING_KEY, value: 'abc' },
        { key: SHIPPING_TAX_RATE_SETTING_KEY, value: '18' },
      ]);

      await expect(service.getSettings()).resolves.toEqual({
        standardCost: 29.99,
        freeThreshold: 500,
        taxRate: 20,
      });
      expect(warnSpy).toHaveBeenCalledTimes(3);
    });
  });

  describe('cache & invalidation', () => {
    it('serves subsequent reads from 60s in-memory cache and reloads after TTL', async () => {
      prisma.setting.findMany
        .mockResolvedValueOnce([
          { key: SHIPPING_STANDARD_COST_SETTING_KEY, value: '39.99' },
        ])
        .mockResolvedValueOnce([
          { key: SHIPPING_STANDARD_COST_SETTING_KEY, value: '59.99' },
        ]);

      const first = await service.getSettings();
      const second = await service.getSettings();
      expect(first.standardCost).toBe(39.99);
      expect(second.standardCost).toBe(39.99);
      expect(prisma.setting.findMany).toHaveBeenCalledTimes(1);

      jest.advanceTimersByTime(SHIPPING_SETTINGS_CACHE_TTL_MS + 1);

      const third = await service.getSettings();
      expect(third.standardCost).toBe(59.99);
      expect(prisma.setting.findMany).toHaveBeenCalledTimes(2);
    });

    it('invalidates cache on updateSettings and persists updated keys in transaction', async () => {
      prisma.setting.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([
        { key: SHIPPING_STANDARD_COST_SETTING_KEY, value: '45' },
        { key: SHIPPING_FREE_THRESHOLD_SETTING_KEY, value: '1000' },
        { key: SHIPPING_TAX_RATE_SETTING_KEY, value: '10' },
      ]);

      await service.getSettings();
      expect(prisma.setting.findMany).toHaveBeenCalledTimes(1);

      const updated = await service.updateSettings({
        standardCost: 45,
        freeThreshold: 1000,
        taxRate: 10,
      });

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.setting.upsert).toHaveBeenCalledWith({
        where: { key: SHIPPING_STANDARD_COST_SETTING_KEY },
        create: { key: SHIPPING_STANDARD_COST_SETTING_KEY, value: '45' },
        update: { value: '45' },
      });
      expect(prisma.setting.upsert).toHaveBeenCalledWith({
        where: { key: SHIPPING_FREE_THRESHOLD_SETTING_KEY },
        create: { key: SHIPPING_FREE_THRESHOLD_SETTING_KEY, value: '1000' },
        update: { value: '1000' },
      });
      expect(prisma.setting.upsert).toHaveBeenCalledWith({
        where: { key: SHIPPING_TAX_RATE_SETTING_KEY },
        create: { key: SHIPPING_TAX_RATE_SETTING_KEY, value: '10' },
        update: { value: '10' },
      });
      expect(updated).toEqual({
        standardCost: 45,
        freeThreshold: 1000,
        taxRate: 10,
      });
      expect(prisma.setting.findMany).toHaveBeenCalledTimes(2);
    });
  });

  describe('validation', () => {
    it.each([
      { standardCost: -0.01 },
      { standardCost: 10_001 },
      { standardCost: Number.NaN },
      { freeThreshold: -1 },
      { freeThreshold: 1_000_001 },
      { taxRate: 18 },
      { taxRate: 8 },
      { taxRate: -1 },
      { taxRate: 10.5 },
    ])('rejects invalid payload %p without DB writes', async (payload) => {
      await expect(service.updateSettings(payload)).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.setting.upsert).not.toHaveBeenCalled();
    });

    it.each([0, 1, 10, 20])('accepts valid taxRate=%d', async (taxRate) => {
      prisma.setting.findMany.mockResolvedValueOnce([
        { key: SHIPPING_TAX_RATE_SETTING_KEY, value: String(taxRate) },
      ]);

      const result = await service.updateSettings({ taxRate });
      expect(result.taxRate).toBe(taxRate);
    });
  });
});
