import { BadRequestException, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { PaymentProvider } from '../payment/providers/payment.provider.interface';
import { PaymentProviderRegistry } from '../payment/providers/payment-provider.registry';
import {
  DEFAULT_PAYMENT_ACTIVE_PROVIDER,
  DEFAULT_PAYMENT_CARD_ENABLED,
  PAYMENT_ACTIVE_PROVIDER_SETTING_KEY,
  PAYMENT_CARD_ENABLED_SETTING_KEY,
  PAYMENT_SETTINGS_CACHE_TTL_MS,
  PaymentSettingsService,
} from './payment-settings.service';

describe('PaymentSettingsService', () => {
  let service: PaymentSettingsService;
  let prisma: {
    setting: {
      findMany: jest.Mock;
      upsert: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let provider: {
    key: string;
    isConfigured: jest.Mock;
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

    provider = {
      key: 'iyzico',
      isConfigured: jest.fn().mockReturnValue(true),
    };

    service = new PaymentSettingsService(
      prisma as unknown as PrismaService,
      new PaymentProviderRegistry([provider as unknown as PaymentProvider]),
    );
    warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => {
    warnSpy.mockRestore();
    jest.useRealTimers();
  });

  describe('defaults & cardPaymentAvailable computation', () => {
    it('defaults cardEnabled=true and activeProvider=iyzico and computes cardPaymentAvailable=true when configured', async () => {
      prisma.setting.findMany.mockResolvedValueOnce([]);
      provider.isConfigured.mockReturnValue(true);

      await expect(service.getSettings()).resolves.toEqual({
        cardEnabled: DEFAULT_PAYMENT_CARD_ENABLED,
        activeProvider: DEFAULT_PAYMENT_ACTIVE_PROVIDER,
        availableProviders: [
          { key: 'iyzico', label: 'iyzico', configured: true },
          { key: 'paytr', label: 'PayTR', configured: false },
        ],
        cardPaymentAvailable: true,
      });
    });

    it('returns cardPaymentAvailable=false when provider is not configured even if cardEnabled=true', async () => {
      prisma.setting.findMany.mockResolvedValueOnce([
        { key: PAYMENT_CARD_ENABLED_SETTING_KEY, value: 'true' },
      ]);
      provider.isConfigured.mockReturnValue(false);

      const settings = await service.getSettings();
      expect(settings.cardEnabled).toBe(true);
      expect(settings.availableProviders).toEqual([
        { key: 'iyzico', label: 'iyzico', configured: false },
        { key: 'paytr', label: 'PayTR', configured: false },
      ]);
      expect(settings.cardPaymentAvailable).toBe(false);
    });

    it('returns cardPaymentAvailable=false when cardEnabled=false even if provider is configured', async () => {
      prisma.setting.findMany.mockResolvedValueOnce([
        { key: PAYMENT_CARD_ENABLED_SETTING_KEY, value: 'false' },
      ]);
      provider.isConfigured.mockReturnValue(true);

      const settings = await service.getSettings();
      expect(settings.cardEnabled).toBe(false);
      expect(settings.cardPaymentAvailable).toBe(false);
    });

    it('falls back to defaults and logs warnings when stored values are invalid', async () => {
      prisma.setting.findMany.mockResolvedValueOnce([
        { key: PAYMENT_CARD_ENABLED_SETTING_KEY, value: 'maybe' },
        { key: PAYMENT_ACTIVE_PROVIDER_SETTING_KEY, value: 'stripe' },
      ]);

      const settings = await service.getSettings();
      expect(settings.cardEnabled).toBe(true);
      expect(settings.activeProvider).toBe('iyzico');
      expect(warnSpy).toHaveBeenCalledTimes(2);
    });
  });

  describe('updates, cache & validation', () => {
    it('allows saving cardEnabled=true with unconfigured provider while keeping cardPaymentAvailable=false', async () => {
      provider.isConfigured.mockReturnValue(false);
      prisma.setting.findMany.mockResolvedValueOnce([
        { key: PAYMENT_CARD_ENABLED_SETTING_KEY, value: 'true' },
      ]);

      const result = await service.updateSettings({ cardEnabled: true });

      expect(prisma.setting.upsert).toHaveBeenCalledWith({
        where: { key: PAYMENT_CARD_ENABLED_SETTING_KEY },
        create: { key: PAYMENT_CARD_ENABLED_SETTING_KEY, value: 'true' },
        update: { value: 'true' },
      });
      expect(result.cardEnabled).toBe(true);
      expect(result.cardPaymentAvailable).toBe(false);
    });

    it('caches stored settings for 60s and invalidates on updateSettings', async () => {
      prisma.setting.findMany
        .mockResolvedValueOnce([
          { key: PAYMENT_CARD_ENABLED_SETTING_KEY, value: 'true' },
        ])
        .mockResolvedValueOnce([
          { key: PAYMENT_CARD_ENABLED_SETTING_KEY, value: 'false' },
        ])
        .mockResolvedValueOnce([
          { key: PAYMENT_CARD_ENABLED_SETTING_KEY, value: 'true' },
        ]);

      await service.getSettings();
      await service.getSettings();
      expect(prisma.setting.findMany).toHaveBeenCalledTimes(1);

      const updated = await service.updateSettings({ cardEnabled: false });
      expect(updated.cardEnabled).toBe(false);
      expect(prisma.setting.findMany).toHaveBeenCalledTimes(2);

      jest.advanceTimersByTime(PAYMENT_SETTINGS_CACHE_TTL_MS + 1);
      const refreshed = await service.getSettings();
      expect(refreshed.cardEnabled).toBe(true);
      expect(prisma.setting.findMany).toHaveBeenCalledTimes(3);
    });

    it('rejects unsupported activeProvider and non-boolean cardEnabled', async () => {
      await expect(
        service.updateSettings({ activeProvider: 'stripe' }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.updateSettings({ cardEnabled: 'true' as unknown as boolean }),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('allows selecting PayTR and reports it configured when all merchant credentials exist', async () => {
      const configuredService = new PaymentSettingsService(
        prisma as unknown as PrismaService,
        new PaymentProviderRegistry([provider as unknown as PaymentProvider]),
        {
          get: jest.fn(
            (key: string) =>
              ({
                PAYTR_MERCHANT_ID: '123',
                PAYTR_MERCHANT_KEY: 'key',
                PAYTR_MERCHANT_SALT: 'salt',
              })[key],
          ),
        } as never,
      );
      prisma.setting.findMany.mockResolvedValueOnce([
        { key: PAYMENT_ACTIVE_PROVIDER_SETTING_KEY, value: 'paytr' },
      ]);
      await expect(
        configuredService.updateSettings({ activeProvider: 'paytr' }),
      ).resolves.toMatchObject({
        activeProvider: 'paytr',
        availableProviders: [
          { key: 'iyzico', configured: true },
          { key: 'paytr', label: 'PayTR', configured: true },
        ],
        cardPaymentAvailable: true,
      });
    });
  });
});
