import {
  BadRequestException,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { PaymentProviderRegistry } from '../payment/providers/payment-provider.registry';

export const PAYMENT_CARD_ENABLED_SETTING_KEY = 'payment.cardEnabled';
export const PAYMENT_ACTIVE_PROVIDER_SETTING_KEY = 'payment.activeProvider';

export const DEFAULT_PAYMENT_CARD_ENABLED = true;
export const DEFAULT_PAYMENT_ACTIVE_PROVIDER = 'iyzico' as const;

export const SUPPORTED_PAYMENT_PROVIDERS = [
  { key: 'iyzico', label: 'iyzico' },
  { key: 'paytr', label: 'PayTR' },
] as const;

export type PaymentProviderKey =
  (typeof SUPPORTED_PAYMENT_PROVIDERS)[number]['key'];

export const PAYMENT_SETTINGS_CACHE_TTL_MS = 60_000;

const PAYMENT_SETTING_KEYS = [
  PAYMENT_CARD_ENABLED_SETTING_KEY,
  PAYMENT_ACTIVE_PROVIDER_SETTING_KEY,
] as const;

export interface AvailablePaymentProvider {
  key: PaymentProviderKey;
  label: string;
  configured: boolean;
}

export interface PaymentSettings {
  cardEnabled: boolean;
  activeProvider: PaymentProviderKey;
  availableProviders: AvailablePaymentProvider[];
  cardPaymentAvailable: boolean;
}

export interface UpdatePaymentSettingsInput {
  cardEnabled?: boolean;
  activeProvider?: string;
}

interface StoredPaymentSettings {
  cardEnabled: boolean;
  activeProvider: PaymentProviderKey;
}

interface CachedPaymentSettings {
  value: StoredPaymentSettings;
  expiresAt: number;
}

export function isSupportedPaymentProviderKey(
  value: unknown,
): value is PaymentProviderKey {
  return (
    typeof value === 'string' &&
    SUPPORTED_PAYMENT_PROVIDERS.some((provider) => provider.key === value)
  );
}

@Injectable()
export class PaymentSettingsService {
  private readonly logger = new Logger(PaymentSettingsService.name);
  private cache: CachedPaymentSettings | null = null;

  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    private readonly providerRegistry?: PaymentProviderRegistry,
    @Optional()
    private readonly configService?: ConfigService,
  ) {}

  getAvailableProviders(): AvailablePaymentProvider[] {
    return SUPPORTED_PAYMENT_PROVIDERS.map((entry) => ({
      key: entry.key,
      label: entry.label,
      configured: this.isProviderConfigured(entry.key),
    }));
  }

  async getSettings(): Promise<PaymentSettings> {
    const stored = await this.getStoredSettings();
    const availableProviders = this.getAvailableProviders();
    const activeProviderEntry = availableProviders.find(
      (provider) => provider.key === stored.activeProvider,
    );
    const cardPaymentAvailable = Boolean(
      stored.cardEnabled && activeProviderEntry?.configured,
    );

    return {
      cardEnabled: stored.cardEnabled,
      activeProvider: stored.activeProvider,
      availableProviders,
      cardPaymentAvailable,
    };
  }

  async updateSettings(
    input: UpdatePaymentSettingsInput,
  ): Promise<PaymentSettings> {
    const entries: Array<[string, string]> = [];

    if (input.cardEnabled !== undefined) {
      if (typeof input.cardEnabled !== 'boolean') {
        throw new BadRequestException(
          'Kartla ödeme durumu geçerli bir boolean değer olmalıdır',
        );
      }
      entries.push([
        PAYMENT_CARD_ENABLED_SETTING_KEY,
        String(input.cardEnabled),
      ]);
    }

    if (input.activeProvider !== undefined) {
      const availableKeys = this.getAvailableProviders().map((p) => p.key);
      if (
        typeof input.activeProvider !== 'string' ||
        !(availableKeys as readonly string[]).includes(input.activeProvider)
      ) {
        throw new BadRequestException(
          `Geçersiz ödeme sağlayıcısı. Desteklenenler: ${availableKeys.join(', ')}`,
        );
      }
      entries.push([PAYMENT_ACTIVE_PROVIDER_SETTING_KEY, input.activeProvider]);
    }

    if (entries.length > 0) {
      await this.prisma.$transaction(
        entries.map(([key, value]) =>
          this.prisma.setting.upsert({
            where: { key },
            create: { key, value },
            update: { value },
          }),
        ),
      );
      this.invalidateCache();
    }

    return this.getSettings();
  }

  invalidateCache(): void {
    this.cache = null;
  }

  private async getStoredSettings(): Promise<StoredPaymentSettings> {
    if (this.cache && this.cache.expiresAt > Date.now()) {
      return { ...this.cache.value };
    }

    const rows = await this.prisma.setting.findMany({
      where: {
        key: { in: [...PAYMENT_SETTING_KEYS] },
      },
      select: { key: true, value: true },
    });

    const rowMap = new Map(rows.map((row) => [row.key, row.value]));

    const stored: StoredPaymentSettings = {
      cardEnabled: this.parseCardEnabled(
        rowMap.get(PAYMENT_CARD_ENABLED_SETTING_KEY),
      ),
      activeProvider: this.parseActiveProvider(
        rowMap.get(PAYMENT_ACTIVE_PROVIDER_SETTING_KEY),
      ),
    };

    this.cache = {
      value: stored,
      expiresAt: Date.now() + PAYMENT_SETTINGS_CACHE_TTL_MS,
    };

    return { ...stored };
  }

  private isProviderConfigured(providerKey: PaymentProviderKey): boolean {
    if (this.providerRegistry?.has(providerKey)) {
      return this.providerRegistry.isConfigured(providerKey);
    }

    if (providerKey === 'iyzico') {
      const apiKey = (
        this.configService?.get<string>('IYZICO_API_KEY') ??
        process.env.IYZICO_API_KEY ??
        ''
      ).trim();
      const secretKey = (
        this.configService?.get<string>('IYZICO_SECRET_KEY') ??
        process.env.IYZICO_SECRET_KEY ??
        ''
      ).trim();
      return Boolean(apiKey && secretKey);
    }

    if (providerKey === 'paytr') {
      const merchantId = (
        this.configService?.get<string>('PAYTR_MERCHANT_ID') ??
        process.env.PAYTR_MERCHANT_ID ??
        ''
      ).trim();
      const merchantKey = (
        this.configService?.get<string>('PAYTR_MERCHANT_KEY') ??
        process.env.PAYTR_MERCHANT_KEY ??
        ''
      ).trim();
      const merchantSalt = (
        this.configService?.get<string>('PAYTR_MERCHANT_SALT') ??
        process.env.PAYTR_MERCHANT_SALT ??
        ''
      ).trim();
      return Boolean(merchantId && merchantKey && merchantSalt);
    }

    return false;
  }

  private parseCardEnabled(raw: string | undefined): boolean {
    if (raw === undefined) {
      return DEFAULT_PAYMENT_CARD_ENABLED;
    }

    const normalized = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
    if (normalized === '') {
      return DEFAULT_PAYMENT_CARD_ENABLED;
    }
    if (normalized === 'true' || normalized === '1') {
      return true;
    }
    if (normalized === 'false' || normalized === '0') {
      return false;
    }

    this.logger.warn(
      `Geçersiz ${PAYMENT_CARD_ENABLED_SETTING_KEY} ayar değeri "${raw}"; varsayılan değer (${DEFAULT_PAYMENT_CARD_ENABLED}) kullanılıyor.`,
    );
    return DEFAULT_PAYMENT_CARD_ENABLED;
  }

  private parseActiveProvider(raw: string | undefined): PaymentProviderKey {
    if (raw === undefined) {
      return DEFAULT_PAYMENT_ACTIVE_PROVIDER;
    }

    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if (trimmed === '') {
      return DEFAULT_PAYMENT_ACTIVE_PROVIDER;
    }
    if (isSupportedPaymentProviderKey(trimmed)) {
      return trimmed;
    }

    this.logger.warn(
      `Geçersiz ${PAYMENT_ACTIVE_PROVIDER_SETTING_KEY} ayar değeri "${raw}"; varsayılan değer (${DEFAULT_PAYMENT_ACTIVE_PROVIDER}) kullanılıyor.`,
    );
    return DEFAULT_PAYMENT_ACTIVE_PROVIDER;
  }
}
