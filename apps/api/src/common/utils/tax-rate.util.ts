import { Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

export const DEFAULT_TAX_RATE = 20;

const TAX_RATE_SETTING_KEYS = ['taxRate', 'receiptTaxRate'] as const;
const logger = new Logger('TaxRateUtil');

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
    if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 100) {
      return parsed;
    }

    logger.warn(
      `Invalid ${key} setting value "${row.value}"; expected an integer between 0 and 100. Falling back.`,
    );
  }

  return defaultTaxRate;
}
