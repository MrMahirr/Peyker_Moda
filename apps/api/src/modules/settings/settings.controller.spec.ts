import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard, RolesGuard } from '../../common/guards';
import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';
import { TaxSettingsService } from './tax-settings.service';
import { ShippingSettingsService } from './shipping-settings.service';
import { PaymentSettingsService } from './payment-settings.service';
import { CompanyInfoService } from './company-info.service';
import { UpdateSettingsDto, UpdateTaxRateDto } from './dto';

class HeaderRoleJwtAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const role = req.headers['x-test-role'];
    if (!role) {
      return false;
    }
    req.user = {
      id: 'user-1',
      email: `${role}@peyker.com`,
      role: { name: String(role) },
    };
    return true;
  }
}

describe('SettingsController (tax endpoints, DTO validation & role guard)', () => {
  let app: INestApplication;
  let rolesGuard: RolesGuard;
  const mockSettingsService = {
    getSettings: jest.fn(),
    updateSettings: jest.fn(),
  };
  const mockTaxSettingsService = {
    getTaxRate: jest.fn(),
    setTaxRate: jest.fn(),
  };
  const mockShippingSettingsService = {
    getSettings: jest.fn(),
    updateSettings: jest.fn(),
  };
  const mockPaymentSettingsService = {
    getSettings: jest.fn(),
    updateSettings: jest.fn(),
  };
  const mockCompanyInfoService = {
    getCompanyInfo: jest.fn(),
    updateCompanyInfo: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [SettingsController],
      providers: [
        { provide: SettingsService, useValue: mockSettingsService },
        { provide: TaxSettingsService, useValue: mockTaxSettingsService },
        {
          provide: ShippingSettingsService,
          useValue: mockShippingSettingsService,
        },
        {
          provide: PaymentSettingsService,
          useValue: mockPaymentSettingsService,
        },
        {
          provide: CompanyInfoService,
          useValue: mockCompanyInfoService,
        },
        RolesGuard,
        Reflector,
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useClass(HeaderRoleJwtAuthGuard)
      .compile();

    rolesGuard = module.get(RolesGuard);
    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: {
          enableImplicitConversion: true,
        },
      }),
    );
    await app.init();

    jest.clearAllMocks();
    mockTaxSettingsService.getTaxRate.mockResolvedValue(20);
    mockTaxSettingsService.setTaxRate.mockImplementation((rate: number) =>
      Promise.resolve(rate),
    );
    mockSettingsService.updateSettings.mockResolvedValue({ id: 'default' });
    mockShippingSettingsService.getSettings.mockResolvedValue({
      standardCost: 29.99,
      freeThreshold: 500,
      taxRate: 20,
    });
    mockShippingSettingsService.updateSettings.mockImplementation((dto) =>
      Promise.resolve({
        standardCost: dto.standardCost ?? 29.99,
        freeThreshold: dto.freeThreshold ?? 500,
        taxRate: dto.taxRate ?? 20,
      }),
    );
    mockPaymentSettingsService.getSettings.mockResolvedValue({
      cardEnabled: true,
      activeProvider: 'iyzico',
      availableProviders: [
        { key: 'iyzico', label: 'iyzico', configured: true },
      ],
      cardPaymentAvailable: true,
    });
    mockPaymentSettingsService.updateSettings.mockImplementation((dto) =>
      Promise.resolve({
        cardEnabled: dto.cardEnabled ?? true,
        activeProvider: dto.activeProvider ?? 'iyzico',
        availableProviders: [
          { key: 'iyzico', label: 'iyzico', configured: true },
        ],
        cardPaymentAvailable: dto.cardEnabled ?? true,
      }),
    );
    mockCompanyInfoService.getCompanyInfo.mockResolvedValue({
      legalName: 'Peyker Moda Tekstil Ltd. Şti.',
      tradeName: 'Peyker Moda',
      mersisNo: '0123456789012345',
      taxOffice: 'Kadıköy Vergi Dairesi',
      taxNumber: '1234567890',
      tradeRegistryNo: '123456-5',
      address: 'Bağdat Cad. No:123',
      city: 'İstanbul',
      district: 'Kadıköy',
      postalCode: '34710',
      phone: '+90 216 555 00 00',
      email: 'info@peykermoda.com',
      kepAddress: 'peykermoda@hs01.kep.tr',
      returnAddress: '',
      customerServiceHours: 'Hafta içi 09:00–18:00',
      websiteUrl: 'https://peykermoda.com',
      cargoCompany: 'Yurtiçi Kargo',
      returnShippingPolicy:
        'Cayma hakkı kapsamındaki iadelerde anlaşmalı kargo firmamız ile gönderim ücretsizdir.',
      isComplete: true,
      missingFields: [],
    });
    mockCompanyInfoService.updateCompanyInfo.mockImplementation((dto) =>
      Promise.resolve({
        legalName: dto.legalName ?? 'Peyker Moda Tekstil Ltd. Şti.',
        tradeName: dto.tradeName ?? 'Peyker Moda',
        mersisNo: dto.mersisNo ?? '0123456789012345',
        taxOffice: dto.taxOffice ?? 'Kadıköy Vergi Dairesi',
        taxNumber: dto.taxNumber ?? '1234567890',
        tradeRegistryNo: dto.tradeRegistryNo ?? '123456-5',
        address: dto.address ?? 'Bağdat Cad. No:123',
        city: dto.city ?? 'İstanbul',
        district: dto.district ?? 'Kadıköy',
        postalCode: dto.postalCode ?? '34710',
        phone: dto.phone ?? '+90 216 555 00 00',
        email: dto.email ?? 'info@peykermoda.com',
        kepAddress: dto.kepAddress ?? 'peykermoda@hs01.kep.tr',
        returnAddress: dto.returnAddress ?? '',
        customerServiceHours:
          dto.customerServiceHours ?? 'Hafta içi 09:00–18:00',
        websiteUrl: dto.websiteUrl ?? 'https://peykermoda.com',
        cargoCompany: dto.cargoCompany ?? 'Yurtiçi Kargo',
        returnShippingPolicy: dto.returnShippingPolicy ?? '',
        isComplete: true,
        missingFields: [],
      }),
    );
  });

  afterEach(async () => {
    await app.close();
  });

  describe('GET /settings/tax', () => {
    it.each(['admin', 'manager', 'staff', 'cashier'])(
      'allows %s role and returns { taxRate }',
      async (role) => {
        const res = await request(app.getHttpServer())
          .get('/settings/tax')
          .set('x-test-role', role)
          .expect(200);

        expect(res.body).toEqual({ taxRate: 20 });
        expect(mockTaxSettingsService.getTaxRate).toHaveBeenCalledTimes(1);
      },
    );

    it('returns 403 for roles not permitted to read tax settings', async () => {
      await request(app.getHttpServer())
        .get('/settings/tax')
        .set('x-test-role', 'customer')
        .expect(403);

      expect(mockTaxSettingsService.getTaxRate).not.toHaveBeenCalled();
    });
  });

  describe('PATCH /settings/tax — role guard', () => {
    it('allows admin to update taxRate', async () => {
      const res = await request(app.getHttpServer())
        .patch('/settings/tax')
        .set('x-test-role', 'admin')
        .send({ taxRate: 10 })
        .expect(200);

      expect(res.body).toEqual({ taxRate: 10 });
      expect(mockTaxSettingsService.setTaxRate).toHaveBeenCalledWith(10);
    });

    it.each(['manager', 'staff', 'cashier'])(
      'returns 403 Forbidden for non-admin role %s',
      async (role) => {
        await request(app.getHttpServer())
          .patch('/settings/tax')
          .set('x-test-role', role)
          .send({ taxRate: 10 })
          .expect(403);

        expect(mockTaxSettingsService.setTaxRate).not.toHaveBeenCalled();
      },
    );

    it('RolesGuard directly denies manager on updateTaxRate handler', () => {
      const handler = Object.getOwnPropertyDescriptor(
        SettingsController.prototype,
        'updateTaxRate',
      )?.value;
      const context = {
        getHandler: () => handler,
        getClass: () => SettingsController,
        switchToHttp: () => ({
          getRequest: () => ({
            user: {
              id: 'u2',
              email: 'manager@peyker.com',
              role: { name: 'manager' },
            },
          }),
        }),
      } as unknown as ExecutionContext;

      expect(rolesGuard.canActivate(context)).toBe(false);
    });
  });

  describe('PATCH /settings/tax — DTO validation', () => {
    it.each([0, 1, 10, 20, 100])(
      'accepts valid integer taxRate=%d',
      async (rate) => {
        const res = await request(app.getHttpServer())
          .patch('/settings/tax')
          .set('x-test-role', 'admin')
          .send({ taxRate: rate })
          .expect(200);

        expect(res.body).toEqual({ taxRate: rate });
      },
    );

    it.each([
      ['negative value', { taxRate: -1 }],
      ['above 100', { taxRate: 101 }],
      ['decimal value', { taxRate: 18.5 }],
      ['non-numeric string', { taxRate: 'abc' }],
      ['missing taxRate', {}],
      ['extra non-whitelisted property', { taxRate: 20, receiptTaxRate: 20 }],
    ])('rejects %s with 400 Bad Request', async (_label, payload) => {
      await request(app.getHttpServer())
        .patch('/settings/tax')
        .set('x-test-role', 'admin')
        .send(payload)
        .expect(400);

      expect(mockTaxSettingsService.setTaxRate).not.toHaveBeenCalled();
    });

    it('rejects non-integer directly through ValidationPipe on UpdateTaxRateDto', async () => {
      const pipe = new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      });

      await expect(
        pipe.transform(
          { taxRate: 18.5 },
          { type: 'body', metatype: UpdateTaxRateDto },
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('PATCH /settings — blocks legacy taxRate & receiptTaxRate writes', () => {
    it.each([{ taxRate: 18 }, { receiptTaxRate: 18 }])(
      'rejects %p on generic PATCH /settings endpoint',
      async (payload) => {
        await request(app.getHttpServer())
          .patch('/settings')
          .set('x-test-role', 'admin')
          .send(payload)
          .expect(400);

        expect(mockSettingsService.updateSettings).not.toHaveBeenCalled();
      },
    );

    it('still allows non-tax store settings updates on PATCH /settings', async () => {
      await request(app.getHttpServer())
        .patch('/settings')
        .set('x-test-role', 'admin')
        .send({ storeName: 'Peyker Moda' })
        .expect(200);

      expect(mockSettingsService.updateSettings).toHaveBeenCalledWith(
        expect.objectContaining({ storeName: 'Peyker Moda' }),
      );
    });

    it('rejects taxRate directly through ValidationPipe on UpdateSettingsDto', async () => {
      const pipe = new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      });

      await expect(
        pipe.transform(
          { storeName: 'Peyker', taxRate: 10 },
          { type: 'body', metatype: UpdateSettingsDto },
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('GET/PATCH /settings/shipping — role guard & validation', () => {
    it.each(['admin', 'manager', 'staff'])(
      'allows %s to read shipping settings',
      async (role) => {
        const res = await request(app.getHttpServer())
          .get('/settings/shipping')
          .set('x-test-role', role)
          .expect(200);

        expect(res.body).toEqual({
          standardCost: 29.99,
          freeThreshold: 500,
          taxRate: 20,
        });
        expect(mockShippingSettingsService.getSettings).toHaveBeenCalledTimes(
          1,
        );
      },
    );

    it.each(['cashier', 'customer'])(
      'denies %s from reading shipping settings with 403',
      async (role) => {
        await request(app.getHttpServer())
          .get('/settings/shipping')
          .set('x-test-role', role)
          .expect(403);
      },
    );

    it('allows admin to update shipping settings with valid values', async () => {
      const res = await request(app.getHttpServer())
        .patch('/settings/shipping')
        .set('x-test-role', 'admin')
        .send({ standardCost: 49.9, freeThreshold: 750, taxRate: 10 })
        .expect(200);

      expect(res.body).toEqual({
        standardCost: 49.9,
        freeThreshold: 750,
        taxRate: 10,
      });
      expect(mockShippingSettingsService.updateSettings).toHaveBeenCalledWith({
        standardCost: 49.9,
        freeThreshold: 750,
        taxRate: 10,
      });
    });

    it.each(['manager', 'staff', 'cashier'])(
      'denies non-admin role %s from PATCH /settings/shipping',
      async (role) => {
        await request(app.getHttpServer())
          .patch('/settings/shipping')
          .set('x-test-role', role)
          .send({ standardCost: 40 })
          .expect(403);
        expect(
          mockShippingSettingsService.updateSettings,
        ).not.toHaveBeenCalled();
      },
    );

    it.each([
      ['negative standardCost', { standardCost: -1 }],
      ['standardCost > 10000', { standardCost: 10001 }],
      ['negative freeThreshold', { freeThreshold: -10 }],
      ['freeThreshold > 1000000', { freeThreshold: 1000001 }],
      ['unsupported taxRate 18', { taxRate: 18 }],
      ['unsupported taxRate 8', { taxRate: 8 }],
      ['non-numeric standardCost', { standardCost: 'abc' }],
      ['unknown property', { standardCost: 30, extra: 1 }],
    ])(
      'rejects invalid PATCH /settings/shipping (%s) with 400',
      async (_label, payload) => {
        await request(app.getHttpServer())
          .patch('/settings/shipping')
          .set('x-test-role', 'admin')
          .send(payload)
          .expect(400);
        expect(
          mockShippingSettingsService.updateSettings,
        ).not.toHaveBeenCalled();
      },
    );
  });

  describe('GET/PATCH /settings/payment — role guard & validation', () => {
    it.each(['admin', 'manager'])(
      'allows %s to read payment settings',
      async (role) => {
        const res = await request(app.getHttpServer())
          .get('/settings/payment')
          .set('x-test-role', role)
          .expect(200);

        expect(res.body).toEqual({
          cardEnabled: true,
          activeProvider: 'iyzico',
          availableProviders: [
            { key: 'iyzico', label: 'iyzico', configured: true },
          ],
          cardPaymentAvailable: true,
        });
      },
    );

    it.each(['staff', 'cashier', 'customer'])(
      'denies %s from reading payment settings with 403',
      async (role) => {
        await request(app.getHttpServer())
          .get('/settings/payment')
          .set('x-test-role', role)
          .expect(403);
      },
    );

    it('allows admin to update payment settings', async () => {
      const res = await request(app.getHttpServer())
        .patch('/settings/payment')
        .set('x-test-role', 'admin')
        .send({ cardEnabled: false, activeProvider: 'iyzico' })
        .expect(200);

      expect(res.body.cardEnabled).toBe(false);
      expect(res.body.cardPaymentAvailable).toBe(false);
      expect(mockPaymentSettingsService.updateSettings).toHaveBeenCalledWith({
        cardEnabled: false,
        activeProvider: 'iyzico',
      });
    });

    it.each(['manager', 'staff'])(
      'denies non-admin role %s from PATCH /settings/payment',
      async (role) => {
        await request(app.getHttpServer())
          .patch('/settings/payment')
          .set('x-test-role', role)
          .send({ cardEnabled: false })
          .expect(403);
        expect(
          mockPaymentSettingsService.updateSettings,
        ).not.toHaveBeenCalled();
      },
    );

    it.each([
      ['string false for cardEnabled', { cardEnabled: 'false' }],
      ['number for cardEnabled', { cardEnabled: 1 }],
      ['unsupported provider', { activeProvider: 'stripe' }],
      ['unknown field', { cardEnabled: true, apiKey: 'secret' }],
    ])(
      'rejects invalid PATCH /settings/payment (%s) with 400',
      async (_label, payload) => {
        await request(app.getHttpServer())
          .patch('/settings/payment')
          .set('x-test-role', 'admin')
          .send(payload)
          .expect(400);
        expect(
          mockPaymentSettingsService.updateSettings,
        ).not.toHaveBeenCalled();
      },
    );
  });

  describe('GET/PATCH /settings/company — role guard & validation', () => {
    it.each(['admin', 'manager'])(
      'allows %s to read company info',
      async (role) => {
        const res = await request(app.getHttpServer())
          .get('/settings/company')
          .set('x-test-role', role)
          .expect(200);

        expect(res.body.tradeName).toBe('Peyker Moda');
        expect(res.body.isComplete).toBe(true);
        expect(mockCompanyInfoService.getCompanyInfo).toHaveBeenCalledTimes(1);
      },
    );

    it.each(['staff', 'cashier', 'customer'])(
      'denies %s from reading company info with 403',
      async (role) => {
        await request(app.getHttpServer())
          .get('/settings/company')
          .set('x-test-role', role)
          .expect(403);
      },
    );

    it('allows admin to update company info and trims string fields', async () => {
      const res = await request(app.getHttpServer())
        .patch('/settings/company')
        .set('x-test-role', 'admin')
        .send({
          legalName: '  Peyker Moda A.Ş.  ',
          taxNumber: '1234567890',
          mersisNo: '0123456789012345',
          email: 'info@peykermoda.com',
          kepAddress: '',
        })
        .expect(200);

      expect(res.body.legalName).toBe('Peyker Moda A.Ş.');
      expect(mockCompanyInfoService.updateCompanyInfo).toHaveBeenCalledWith({
        legalName: 'Peyker Moda A.Ş.',
        taxNumber: '1234567890',
        mersisNo: '0123456789012345',
        email: 'info@peykermoda.com',
        kepAddress: '',
      });
    });

    it.each(['manager', 'staff', 'cashier'])(
      'denies non-admin role %s from PATCH /settings/company',
      async (role) => {
        await request(app.getHttpServer())
          .patch('/settings/company')
          .set('x-test-role', role)
          .send({ tradeName: 'Peyker' })
          .expect(403);
        expect(mockCompanyInfoService.updateCompanyInfo).not.toHaveBeenCalled();
      },
    );

    it.each([
      ['invalid email', { email: 'not-valid' }],
      ['invalid kepAddress', { kepAddress: 'bad-kep' }],
      ['9-digit taxNumber', { taxNumber: '123456789' }],
      ['15-digit mersisNo', { mersisNo: '123456789012345' }],
      ['non-string legalName', { legalName: 12345 }],
      ['non-string email', { email: 12345 }],
      ['readonly isComplete', { isComplete: true }],
      ['readonly missingFields', { missingFields: [] }],
      ['address > 500 chars', { address: 'x'.repeat(501) }],
      ['tradeName > 200 chars', { tradeName: 'x'.repeat(201) }],
      ['cargoCompany > 200 chars', { cargoCompany: 'x'.repeat(201) }],
      [
        'returnShippingPolicy > 300 chars',
        { returnShippingPolicy: 'x'.repeat(301) },
      ],
      ['angle brackets in legalName', { legalName: 'Peyker <b>Moda</b>' }],
      ['angle brackets in cargoCompany', { cargoCompany: '<script>' }],
      [
        'angle brackets in returnShippingPolicy',
        { returnShippingPolicy: 'İade > ücretsiz' },
      ],
    ])(
      'rejects invalid PATCH /settings/company (%s) with 400',
      async (_label, payload) => {
        await request(app.getHttpServer())
          .patch('/settings/company')
          .set('x-test-role', 'admin')
          .send(payload)
          .expect(400);
        expect(mockCompanyInfoService.updateCompanyInfo).not.toHaveBeenCalled();
      },
    );

    it('rejects < and > characters with exact Turkish message and accepts cargoCompany/returnShippingPolicy', async () => {
      const badRes = await request(app.getHttpServer())
        .patch('/settings/company')
        .set('x-test-role', 'admin')
        .send({ legalName: 'Peyker <script> Moda' })
        .expect(400);

      expect(badRes.body.message).toContain(
        'Künye alanlarında < ve > karakterleri kullanılamaz.',
      );

      const okRes = await request(app.getHttpServer())
        .patch('/settings/company')
        .set('x-test-role', 'admin')
        .send({
          cargoCompany: '  Aras Kargo  ',
          returnShippingPolicy: '  Anlaşmalı kargo ile iade ücretsizdir.  ',
        })
        .expect(200);

      expect(okRes.body.cargoCompany).toBe('Aras Kargo');
      expect(mockCompanyInfoService.updateCompanyInfo).toHaveBeenCalledWith({
        cargoCompany: 'Aras Kargo',
        returnShippingPolicy: 'Anlaşmalı kargo ile iade ücretsizdir.',
      });
    });
  });
});
