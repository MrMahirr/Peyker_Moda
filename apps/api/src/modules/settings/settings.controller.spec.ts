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

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [SettingsController],
      providers: [
        { provide: SettingsService, useValue: mockSettingsService },
        { provide: TaxSettingsService, useValue: mockTaxSettingsService },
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
            user: { id: 'u2', email: 'manager@peyker.com', role: { name: 'manager' } },
          }),
        }),
      } as unknown as ExecutionContext;

      expect(rolesGuard.canActivate(context)).toBe(false);
    });
  });

  describe('PATCH /settings/tax — DTO validation', () => {
    it.each([0, 1, 10, 20, 100])('accepts valid integer taxRate=%d', async (rate) => {
      const res = await request(app.getHttpServer())
        .patch('/settings/tax')
        .set('x-test-role', 'admin')
        .send({ taxRate: rate })
        .expect(200);

      expect(res.body).toEqual({ taxRate: rate });
    });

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
        pipe.transform({ taxRate: 18.5 }, { type: 'body', metatype: UpdateTaxRateDto }),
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
});
