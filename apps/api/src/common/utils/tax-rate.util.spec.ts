import { Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { DEFAULT_TAX_RATE, getConfiguredTaxRate } from './tax-rate.util';

describe('getConfiguredTaxRate', () => {
  let prisma: {
    setting: {
      findUnique: jest.Mock;
    };
  };
  let warnSpy: jest.SpyInstance;

  beforeEach(() => {
    prisma = {
      setting: {
        findUnique: jest.fn(),
      },
    };
    warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => {
    warnSpy.mockRestore();
  });

  it('defaults DEFAULT_TAX_RATE to 20', () => {
    expect(DEFAULT_TAX_RATE).toBe(20);
  });

  it('returns taxRate when configured as a valid integer', async () => {
    prisma.setting.findUnique.mockResolvedValueOnce({ value: ' 10 ' });

    const rate = await getConfiguredTaxRate(
      prisma as unknown as Pick<PrismaService, 'setting'>,
    );

    expect(rate).toBe(10);
    expect(prisma.setting.findUnique).toHaveBeenCalledTimes(1);
    expect(prisma.setting.findUnique).toHaveBeenCalledWith({
      where: { key: 'taxRate' },
      select: { value: true },
    });
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('accepts boundary values 0 and 100', async () => {
    prisma.setting.findUnique.mockResolvedValueOnce({ value: '0' });
    await expect(
      getConfiguredTaxRate(prisma as unknown as Pick<PrismaService, 'setting'>),
    ).resolves.toBe(0);

    prisma.setting.findUnique.mockResolvedValueOnce({ value: '100' });
    await expect(
      getConfiguredTaxRate(prisma as unknown as Pick<PrismaService, 'setting'>),
    ).resolves.toBe(100);
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('falls back to receiptTaxRate when taxRate is missing', async () => {
    prisma.setting.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ value: '18' });

    const rate = await getConfiguredTaxRate(
      prisma as unknown as Pick<PrismaService, 'setting'>,
    );

    expect(rate).toBe(18);
    expect(prisma.setting.findUnique).toHaveBeenNthCalledWith(1, {
      where: { key: 'taxRate' },
      select: { value: true },
    });
    expect(prisma.setting.findUnique).toHaveBeenNthCalledWith(2, {
      where: { key: 'receiptTaxRate' },
      select: { value: true },
    });
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('treats empty or whitespace values as missing rather than 0', async () => {
    prisma.setting.findUnique
      .mockResolvedValueOnce({ value: '' })
      .mockResolvedValueOnce({ value: '   ' });

    const rate = await getConfiguredTaxRate(
      prisma as unknown as Pick<PrismaService, 'setting'>,
    );

    expect(rate).toBe(DEFAULT_TAX_RATE);
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('logs a warning and falls back when taxRate is non-integer, non-numeric, or out of range', async () => {
    for (const invalidValue of ['18.5', '-1', '101', 'abc', 'Infinity']) {
      warnSpy.mockClear();
      prisma.setting.findUnique
        .mockResolvedValueOnce({ value: invalidValue })
        .mockResolvedValueOnce({ value: '20' });

      const rate = await getConfiguredTaxRate(
        prisma as unknown as Pick<PrismaService, 'setting'>,
      );

      expect(rate).toBe(20);
      expect(warnSpy).toHaveBeenCalledTimes(1);
    }
  });

  it('falls back to custom defaultTaxRate when both settings are missing or invalid', async () => {
    prisma.setting.findUnique
      .mockResolvedValueOnce({ value: '18.5' })
      .mockResolvedValueOnce(null);

    const rate = await getConfiguredTaxRate(
      prisma as unknown as Pick<PrismaService, 'setting'>,
      18,
    );

    expect(rate).toBe(18);
    expect(warnSpy).toHaveBeenCalledTimes(1);
  });
});
