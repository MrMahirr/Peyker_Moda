import {
  BadRequestException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  COMPANY_INFO_ADDRESS_MAX_LENGTH,
  COMPANY_INFO_ANGLE_BRACKET_ERROR,
  COMPANY_INFO_CACHE_TTL_MS,
  COMPANY_INFO_FIELD_MAX_LENGTH,
  COMPANY_INFO_INCOMPLETE_LOG_INTERVAL_MS,
  COMPANY_INFO_RETURN_SHIPPING_POLICY_MAX_LENGTH,
  COMPANY_INFO_SETTING_KEYS,
  CompanyInfoService,
  DEFAULT_COMPANY_INFO_FIELDS,
  REQUIRED_COMPANY_INFO_FIELDS,
  STORE_LEGAL_INFO_INCOMPLETE_CODE,
  STORE_LEGAL_INFO_INCOMPLETE_MESSAGE,
  buildCompanyInfo,
  toCompanyInfoSellerSnapshot,
} from './company-info.service';

describe('CompanyInfoService', () => {
  let service: CompanyInfoService;
  let prisma: {
    setting: {
      findMany: jest.Mock;
      upsert: jest.Mock;
    };
    $transaction: jest.Mock;
  };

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

    service = new CompanyInfoService(prisma as unknown as PrismaService);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('defaults & completeness', () => {
    it('returns default values and marks isComplete=false when no settings are stored', async () => {
      prisma.setting.findMany.mockResolvedValueOnce([]);

      const result = await service.getCompanyInfo();

      expect(result).toEqual({
        ...DEFAULT_COMPANY_INFO_FIELDS,
        tradeName: 'Peyker Moda',
        websiteUrl: 'https://peykermoda.com',
        customerServiceHours: 'Hafta içi 09:00–18:00',
        isComplete: false,
        missingFields: [...REQUIRED_COMPANY_INFO_FIELDS],
      });
    });

    it('includes cargoCompany and returnShippingPolicy in REQUIRED_COMPANY_INFO_FIELDS and missingFields', async () => {
      expect(REQUIRED_COMPANY_INFO_FIELDS).toContain('cargoCompany');
      expect(REQUIRED_COMPANY_INFO_FIELDS).toContain('returnShippingPolicy');

      prisma.setting.findMany.mockResolvedValueOnce([
        {
          key: COMPANY_INFO_SETTING_KEYS.legalName,
          value: 'Peyker Moda Tekstil Ltd. Şti.',
        },
        {
          key: COMPANY_INFO_SETTING_KEYS.taxOffice,
          value: 'Kadıköy Vergi Dairesi',
        },
        { key: COMPANY_INFO_SETTING_KEYS.taxNumber, value: '1234567890' },
        {
          key: COMPANY_INFO_SETTING_KEYS.address,
          value: 'Bağdat Cad. No:123',
        },
        { key: COMPANY_INFO_SETTING_KEYS.city, value: 'İstanbul' },
        { key: COMPANY_INFO_SETTING_KEYS.phone, value: '+90 216 555 00 00' },
        {
          key: COMPANY_INFO_SETTING_KEYS.email,
          value: 'info@peykermoda.com',
        },
      ]);

      const result = await service.getCompanyInfo();

      expect(result.isComplete).toBe(false);
      expect(result.missingFields).toEqual([
        'cargoCompany',
        'returnShippingPolicy',
      ]);
    });

    it('marks isComplete=true when all required fields including cargoCompany and returnShippingPolicy are filled even without mersisNo', async () => {
      prisma.setting.findMany.mockResolvedValueOnce([
        {
          key: COMPANY_INFO_SETTING_KEYS.legalName,
          value: 'Peyker Moda Tekstil Ltd. Şti.',
        },
        {
          key: COMPANY_INFO_SETTING_KEYS.taxOffice,
          value: 'Kadıköy Vergi Dairesi',
        },
        { key: COMPANY_INFO_SETTING_KEYS.taxNumber, value: '1234567890' },
        {
          key: COMPANY_INFO_SETTING_KEYS.address,
          value: 'Bağdat Cad. No:123',
        },
        { key: COMPANY_INFO_SETTING_KEYS.city, value: 'İstanbul' },
        { key: COMPANY_INFO_SETTING_KEYS.phone, value: '+90 216 555 00 00' },
        {
          key: COMPANY_INFO_SETTING_KEYS.email,
          value: 'info@peykermoda.com',
        },
        {
          key: COMPANY_INFO_SETTING_KEYS.cargoCompany,
          value: 'Yurtiçi Kargo',
        },
        {
          key: COMPANY_INFO_SETTING_KEYS.returnShippingPolicy,
          value: 'Anlaşmalı kargo firmamız ile iade ücretsizdir.',
        },
      ]);

      const result = await service.getCompanyInfo();

      expect(result.isComplete).toBe(true);
      expect(result.missingFields).toEqual([]);
      expect(result.mersisNo).toBe('');
      expect(result.tradeName).toBe('Peyker Moda');
    });

    it('assertCompleteForOrders throws 503 without internal details and rate-limits error logs to once per minute per missing set', () => {
      const errorSpy = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);

      try {
        const completeInfo = buildCompanyInfo({
          ...DEFAULT_COMPANY_INFO_FIELDS,
          legalName: 'Peyker Moda Tekstil Ltd. Şti.',
          taxOffice: 'Kadıköy Vergi Dairesi',
          taxNumber: '1234567890',
          address: 'Bağdat Cad. No:123',
          city: 'İstanbul',
          phone: '+90 216 555 00 00',
          email: 'info@peykermoda.com',
          cargoCompany: 'Yurtiçi Kargo',
          returnShippingPolicy: 'Ücretsiz iade',
        });

        expect(() =>
          service.assertCompleteForOrders(completeInfo),
        ).not.toThrow();
        expect(errorSpy).not.toHaveBeenCalled();

        const incompleteA = buildCompanyInfo({
          ...completeInfo,
          cargoCompany: '',
          returnShippingPolicy: '',
        });

        let caught: unknown;
        try {
          service.assertCompleteForOrders(incompleteA);
        } catch (err) {
          caught = err;
        }

        expect(caught).toBeInstanceOf(ServiceUnavailableException);
        const response = (caught as ServiceUnavailableException).getResponse();
        expect(response).toEqual({
          code: STORE_LEGAL_INFO_INCOMPLETE_CODE,
          message: STORE_LEGAL_INFO_INCOMPLETE_MESSAGE,
        });
        expect(JSON.stringify(response)).not.toContain('cargoCompany');
        expect(errorSpy).toHaveBeenCalledTimes(1);
        expect(errorSpy.mock.calls[0][0]).toContain('cargoCompany');
        expect(errorSpy.mock.calls[0][0]).toContain('returnShippingPolicy');

        // Same missing set within 1 minute -> still throws 503, no duplicate log
        expect(() => service.assertCompleteForOrders(incompleteA)).toThrow(
          ServiceUnavailableException,
        );
        expect(errorSpy).toHaveBeenCalledTimes(1);

        // Different missing set -> logs immediately
        const incompleteB = buildCompanyInfo({
          ...completeInfo,
          cargoCompany: '',
        });
        expect(() => service.assertCompleteForOrders(incompleteB)).toThrow(
          ServiceUnavailableException,
        );
        expect(errorSpy).toHaveBeenCalledTimes(2);

        // After 1 minute -> same set logs again
        jest.advanceTimersByTime(COMPANY_INFO_INCOMPLETE_LOG_INTERVAL_MS + 1);
        expect(() => service.assertCompleteForOrders(incompleteA)).toThrow(
          ServiceUnavailableException,
        );
        expect(errorSpy).toHaveBeenCalledTimes(3);
      } finally {
        errorSpy.mockRestore();
      }
    });

    it('strips isComplete and missingFields via toCompanyInfoSellerSnapshot', async () => {
      const info = await service.getCompanyInfo();
      const snapshot = toCompanyInfoSellerSnapshot(info);

      expect('isComplete' in snapshot).toBe(false);
      expect('missingFields' in snapshot).toBe(false);
      expect(snapshot.tradeName).toBe('Peyker Moda');
    });
  });

  describe('cache & invalidation', () => {
    it('serves subsequent reads from 60s in-memory cache and reloads after TTL', async () => {
      prisma.setting.findMany
        .mockResolvedValueOnce([
          { key: COMPANY_INFO_SETTING_KEYS.legalName, value: 'İlk Ünvan' },
        ])
        .mockResolvedValueOnce([
          { key: COMPANY_INFO_SETTING_KEYS.legalName, value: 'İkinci Ünvan' },
        ]);

      const first = await service.getCompanyInfo();
      const second = await service.getCompanyInfo();
      expect(first.legalName).toBe('İlk Ünvan');
      expect(second.legalName).toBe('İlk Ünvan');
      expect(prisma.setting.findMany).toHaveBeenCalledTimes(1);

      jest.advanceTimersByTime(COMPANY_INFO_CACHE_TTL_MS + 1);

      const third = await service.getCompanyInfo();
      expect(third.legalName).toBe('İkinci Ünvan');
      expect(prisma.setting.findMany).toHaveBeenCalledTimes(2);
    });

    it('trims values, upserts in transaction, and invalidates cache on updateCompanyInfo', async () => {
      prisma.setting.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([
        {
          key: COMPANY_INFO_SETTING_KEYS.legalName,
          value: 'Peyker Moda A.Ş.',
        },
        { key: COMPANY_INFO_SETTING_KEYS.taxNumber, value: '1234567890' },
        { key: COMPANY_INFO_SETTING_KEYS.email, value: '' },
      ]);

      await service.getCompanyInfo();

      const updated = await service.updateCompanyInfo({
        legalName: '  Peyker Moda A.Ş.  ',
        taxNumber: ' 1234567890 ',
        email: '   ',
      });

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.setting.upsert).toHaveBeenCalledWith({
        where: { key: COMPANY_INFO_SETTING_KEYS.legalName },
        create: {
          key: COMPANY_INFO_SETTING_KEYS.legalName,
          value: 'Peyker Moda A.Ş.',
        },
        update: { value: 'Peyker Moda A.Ş.' },
      });
      expect(prisma.setting.upsert).toHaveBeenCalledWith({
        where: { key: COMPANY_INFO_SETTING_KEYS.taxNumber },
        create: {
          key: COMPANY_INFO_SETTING_KEYS.taxNumber,
          value: '1234567890',
        },
        update: { value: '1234567890' },
      });
      expect(prisma.setting.upsert).toHaveBeenCalledWith({
        where: { key: COMPANY_INFO_SETTING_KEYS.email },
        create: { key: COMPANY_INFO_SETTING_KEYS.email, value: '' },
        update: { value: '' },
      });
      expect(updated.legalName).toBe('Peyker Moda A.Ş.');
      expect(prisma.setting.findMany).toHaveBeenCalledTimes(2);
    });
  });

  describe('validation', () => {
    it.each([
      ['invalid email', { email: 'not-an-email' }],
      ['invalid kepAddress', { kepAddress: 'kep-hatali' }],
      ['short taxNumber', { taxNumber: '12345' }],
      ['non-digit taxNumber', { taxNumber: '123456789a' }],
      ['short mersisNo', { mersisNo: '123456789012345' }],
      ['non-digit mersisNo', { mersisNo: '123456789012345x' }],
      [
        'too long legalName',
        { legalName: 'a'.repeat(COMPANY_INFO_FIELD_MAX_LENGTH + 1) },
      ],
      [
        'too long address',
        { address: 'a'.repeat(COMPANY_INFO_ADDRESS_MAX_LENGTH + 1) },
      ],
      [
        'too long returnAddress',
        { returnAddress: 'a'.repeat(COMPANY_INFO_ADDRESS_MAX_LENGTH + 1) },
      ],
      [
        'too long cargoCompany',
        { cargoCompany: 'a'.repeat(COMPANY_INFO_FIELD_MAX_LENGTH + 1) },
      ],
      [
        'too long returnShippingPolicy',
        {
          returnShippingPolicy: 'a'.repeat(
            COMPANY_INFO_RETURN_SHIPPING_POLICY_MAX_LENGTH + 1,
          ),
        },
      ],
      [
        'angle bracket < in legalName',
        { legalName: '<script>alert(1)</script>' },
      ],
      ['angle bracket > in address', { address: 'Cadde > Sokak' }],
      ['angle bracket in cargoCompany', { cargoCompany: 'Kargo <Test>' }],
      [
        'angle bracket in returnShippingPolicy',
        { returnShippingPolicy: 'Ücretsiz <b>iade</b>' },
      ],
      ['non-string value', { legalName: 123 as unknown as string }],
    ])('rejects %s without DB writes', async (_label, payload) => {
      await expect(service.updateCompanyInfo(payload)).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.setting.upsert).not.toHaveBeenCalled();
    });

    it('rejects angle brackets with exact Turkish error message', async () => {
      await expect(
        service.updateCompanyInfo({ tradeName: 'Peyker <Moda>' }),
      ).rejects.toThrow(COMPANY_INFO_ANGLE_BRACKET_ERROR);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('accepts cargoCompany and returnShippingPolicy up to 300 chars', async () => {
      const policy = 'a'.repeat(COMPANY_INFO_RETURN_SHIPPING_POLICY_MAX_LENGTH);
      prisma.setting.findMany.mockResolvedValueOnce([
        { key: COMPANY_INFO_SETTING_KEYS.cargoCompany, value: 'Yurtiçi Kargo' },
        { key: COMPANY_INFO_SETTING_KEYS.returnShippingPolicy, value: policy },
      ]);

      const updated = await service.updateCompanyInfo({
        cargoCompany: '  Yurtiçi Kargo  ',
        returnShippingPolicy: ` ${policy} `,
      });

      expect(updated.cargoCompany).toBe('Yurtiçi Kargo');
      expect(updated.returnShippingPolicy).toBe(policy);
    });

    it('accepts empty strings for optional formatted fields and free phone format', async () => {
      prisma.setting.findMany.mockResolvedValueOnce([]);

      await expect(
        service.updateCompanyInfo({
          email: '',
          kepAddress: '',
          taxNumber: '',
          mersisNo: '',
          phone: '+90 (216) 555-00-00 dahili 10',
          address: 'a'.repeat(COMPANY_INFO_ADDRESS_MAX_LENGTH),
        }),
      ).resolves.toBeDefined();
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    });
  });
});
