import { Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

export const DEFAULT_TAX_RATE = 20;
export const MIN_TAX_RATE = 0;
export const MAX_TAX_RATE = 100;
export const TAX_RATE_SETTING_KEY = 'taxRate';
export const LEGACY_RECEIPT_TAX_RATE_SETTING_KEY = 'receiptTaxRate';

const TAX_RATE_SETTING_KEYS = [
  TAX_RATE_SETTING_KEY,
  LEGACY_RECEIPT_TAX_RATE_SETTING_KEY,
] as const;
const logger = new Logger('TaxRateUtil');

export function isValidTaxRate(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= MIN_TAX_RATE &&
    value <= MAX_TAX_RATE
  );
}

export async function getConfiguredTaxRate(
  prisma: Pick<PrismaService, 'setting'>,
  defaultTaxRate: number = DEFAULT_TAX_RATE,
): Promise<number> {
  for (const key of TAX_RATE_SETTING_KEYS) {
    const row = await prisma.setting.findUnique({
      where: { key },
      select: { value: true },
    });

    if (!row) {
      continue;
    }

    const trimmed = typeof row.value === 'string' ? row.value.trim() : '';
    if (trimmed === '') {
      continue;
    }

    const parsed = Number(trimmed);
    if (isValidTaxRate(parsed)) {
      return parsed;
    }

    logger.warn(
      `Invalid ${key} setting value "${row.value}"; expected an integer between ${MIN_TAX_RATE} and ${MAX_TAX_RATE}. Falling back.`,
    );
  }

  return defaultTaxRate;
}
