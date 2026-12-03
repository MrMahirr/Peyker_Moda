import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  DEFAULT_TAX_RATE,
  getConfiguredTaxRate,
  isValidTaxRate,
  LEGACY_RECEIPT_TAX_RATE_SETTING_KEY,
  MAX_TAX_RATE,
  MIN_TAX_RATE,
  TAX_RATE_SETTING_KEY,
} from '../../common/utils';

export const TAX_RATE_CACHE_TTL_MS = 30_000;

interface CachedTaxRate {
  value: number;
  expiresAt: number;
}

@Injectable()
export class TaxSettingsService {
  private cache: CachedTaxRate | null = null;

  constructor(private readonly prisma: PrismaService) {}

  async getTaxRate(): Promise<number> {
    if (this.cache && this.cache.expiresAt > Date.now()) {
      return this.cache.value;
    }

    const rate = await getConfiguredTaxRate(this.prisma, DEFAULT_TAX_RATE);
    this.cache = {
      value: rate,
      expiresAt: Date.now() + TAX_RATE_CACHE_TTL_MS,
    };

    return rate;
  }

  /**
   * Canonical key `taxRate` is persisted alongside legacy `receiptTaxRate` with
   * the exact same value so legacy rows can never diverge from the single source.
   */
  async setTaxRate(taxRate: number): Promise<number> {
    if (!isValidTaxRate(taxRate)) {
      throw new BadRequestException(
        `KDV oranı ${MIN_TAX_RATE} ile ${MAX_TAX_RATE} arasında bir tam sayı olmalıdır`,
      );
    }

    const serialized = String(taxRate);

    await this.prisma.$transaction([
      this.prisma.setting.upsert({
        where: { key: TAX_RATE_SETTING_KEY },
        create: { key: TAX_RATE_SETTING_KEY, value: serialized },
        update: { value: serialized },
      }),
      this.prisma.setting.upsert({
        where: { key: LEGACY_RECEIPT_TAX_RATE_SETTING_KEY },
        create: { key: LEGACY_RECEIPT_TAX_RATE_SETTING_KEY, value: serialized },
        update: { value: serialized },
      }),
    ]);

    this.invalidateCache();

    return taxRate;
  }

  invalidateCache(): void {
    this.cache = null;
  }
}
