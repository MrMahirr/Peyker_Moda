import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

export const SHIPPING_STANDARD_COST_SETTING_KEY = 'shipping.standardCost';
export const SHIPPING_FREE_THRESHOLD_SETTING_KEY = 'shipping.freeThreshold';
export const SHIPPING_TAX_RATE_SETTING_KEY = 'shipping.taxRate';

export const DEFAULT_SHIPPING_STANDARD_COST = 29.99;
export const DEFAULT_SHIPPING_FREE_THRESHOLD = 500;
export const DEFAULT_SHIPPING_TAX_RATE = 20;

export const MIN_SHIPPING_STANDARD_COST = 0;
export const MAX_SHIPPING_STANDARD_COST = 10_000;
export const MIN_SHIPPING_FREE_THRESHOLD = 0;
export const MAX_SHIPPING_FREE_THRESHOLD = 1_000_000;
export const ALLOWED_SHIPPING_TAX_RATES = [0, 1, 10, 20] as const;

export const SHIPPING_SETTINGS_CACHE_TTL_MS = 60_000;

const SHIPPING_SETTING_KEYS = [
  SHIPPING_STANDARD_COST_SETTING_KEY,
  SHIPPING_FREE_THRESHOLD_SETTING_KEY,
  SHIPPING_TAX_RATE_SETTING_KEY,
] as const;

export type AllowedShippingTaxRate =
  (typeof ALLOWED_SHIPPING_TAX_RATES)[number];

export interface ShippingSettings {
  standardCost: number;
  freeThreshold: number;
  taxRate: number;
}

export interface UpdateShippingSettingsInput {
  standardCost?: number;
  freeThreshold?: number;
  taxRate?: number;
}

interface CachedShippingSettings {
  value: ShippingSettings;
  expiresAt: number;
}

export function isValidShippingStandardCost(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= MIN_SHIPPING_STANDARD_COST &&
    value <= MAX_SHIPPING_STANDARD_COST
  );
}

export function isValidShippingFreeThreshold(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= MIN_SHIPPING_FREE_THRESHOLD &&
    value <= MAX_SHIPPING_FREE_THRESHOLD
  );
}

export function isValidShippingTaxRate(
  value: unknown,
): value is AllowedShippingTaxRate {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    (ALLOWED_SHIPPING_TAX_RATES as readonly number[]).includes(value)
  );
}

@Injectable()
export class ShippingSettingsService {
  private readonly logger = new Logger(ShippingSettingsService.name);
  private cache: CachedShippingSettings | null = null;

  constructor(private readonly prisma: PrismaService) {}

  async getSettings(): Promise<ShippingSettings> {
    if (this.cache && this.cache.expiresAt > Date.now()) {
      return { ...this.cache.value };
    }

    const rows = await this.prisma.setting.findMany({
      where: {
        key: { in: [...SHIPPING_SETTING_KEYS] },
      },
      select: { key: true, value: true },
    });

    const rowMap = new Map(rows.map((row) => [row.key, row.value]));

    const settings: ShippingSettings = {
      standardCost: this.parseNumericSetting(
        rowMap.get(SHIPPING_STANDARD_COST_SETTING_KEY),
        SHIPPING_STANDARD_COST_SETTING_KEY,
        DEFAULT_SHIPPING_STANDARD_COST,
        isValidShippingStandardCost,
      ),
      freeThreshold: this.parseNumericSetting(
        rowMap.get(SHIPPING_FREE_THRESHOLD_SETTING_KEY),
        SHIPPING_FREE_THRESHOLD_SETTING_KEY,
        DEFAULT_SHIPPING_FREE_THRESHOLD,
        isValidShippingFreeThreshold,
      ),
      taxRate: this.parseTaxRateSetting(
        rowMap.get(SHIPPING_TAX_RATE_SETTING_KEY),
      ),
    };

    this.cache = {
      value: settings,
      expiresAt: Date.now() + SHIPPING_SETTINGS_CACHE_TTL_MS,
    };

    return { ...settings };
  }

  async updateSettings(
    input: UpdateShippingSettingsInput,
  ): Promise<ShippingSettings> {
    const entries: Array<[string, string]> = [];

    if (input.standardCost !== undefined) {
      if (!isValidShippingStandardCost(input.standardCost)) {
        throw new BadRequestException(
          `Standart kargo ücreti ${MIN_SHIPPING_STANDARD_COST} ile ${MAX_SHIPPING_STANDARD_COST} arasında olmalıdır`,
        );
      }
      const rounded = Number(input.standardCost.toFixed(2));
      entries.push([SHIPPING_STANDARD_COST_SETTING_KEY, String(rounded)]);
    }

    if (input.freeThreshold !== undefined) {
      if (!isValidShippingFreeThreshold(input.freeThreshold)) {
        throw new BadRequestException(
          `Ücretsiz kargo eşiği ${MIN_SHIPPING_FREE_THRESHOLD} ile ${MAX_SHIPPING_FREE_THRESHOLD} arasında olmalıdır`,
        );
      }
      const rounded = Number(input.freeThreshold.toFixed(2));
      entries.push([SHIPPING_FREE_THRESHOLD_SETTING_KEY, String(rounded)]);
    }

    if (input.taxRate !== undefined) {
      if (!isValidShippingTaxRate(input.taxRate)) {
        throw new BadRequestException(
          `Kargo KDV oranı ${ALLOWED_SHIPPING_TAX_RATES.join(', ')} değerlerinden biri olmalıdır`,
        );
      }
      entries.push([SHIPPING_TAX_RATE_SETTING_KEY, String(input.taxRate)]);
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

  private parseNumericSetting(
    raw: string | undefined,
    key: string,
    fallback: number,
    validator: (value: unknown) => value is number,
  ): number {
    if (raw === undefined) {
      return fallback;
    }

    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if (trimmed === '') {
      return fallback;
    }

    const parsed = Number(trimmed);
    if (validator(parsed)) {
      return Number(parsed.toFixed(2));
    }

    this.logger.warn(
      `Geçersiz ${key} ayar değeri "${raw}"; varsayılan değer (${fallback}) kullanılıyor.`,
    );
    return fallback;
  }

  private parseTaxRateSetting(raw: string | undefined): number {
    if (raw === undefined) {
      return DEFAULT_SHIPPING_TAX_RATE;
    }

    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if (trimmed === '') {
      return DEFAULT_SHIPPING_TAX_RATE;
    }

    const parsed = Number(trimmed);
    if (isValidShippingTaxRate(parsed)) {
      return parsed;
    }

    this.logger.warn(
      `Geçersiz ${SHIPPING_TAX_RATE_SETTING_KEY} ayar değeri "${raw}"; varsayılan değer (${DEFAULT_SHIPPING_TAX_RATE}) kullanılıyor.`,
    );
    return DEFAULT_SHIPPING_TAX_RATE;
  }
}
