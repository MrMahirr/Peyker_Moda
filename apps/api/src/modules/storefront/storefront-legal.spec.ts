import {
  BadRequestException,
  ConflictException,
  INestApplication,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { OAuth2Client } from 'google-auth-library';
import { PaymentMethod } from '@prisma/client';
import {
  DEFAULT_DELIVERY_ESTIMATE,
  LEGAL_CONTRACTS_VERSION,
} from '../../common/constants/legal.constants';
import { PrismaService } from '../../prisma/prisma.service';
import { CampaignsService } from '../campaigns/campaigns.service';
import { PriceListsService } from '../price-lists/price-lists.service';
import { PaymentService } from '../payment/payment.service';
import { TaxSettingsService } from '../settings/tax-settings.service';
import {
  DEFAULT_SHIPPING_FREE_THRESHOLD,
  DEFAULT_SHIPPING_STANDARD_COST,
  DEFAULT_SHIPPING_TAX_RATE,
  ShippingSettingsService,
} from '../settings/shipping-settings.service';
import {
  CompanyInfo,
  CompanyInfoService,
  STORE_LEGAL_INFO_INCOMPLETE_CODE,
  STORE_LEGAL_INFO_INCOMPLETE_MESSAGE,
  buildCompanyInfo,
} from '../settings/company-info.service';
import { LegalDocumentBuilderService } from '../legal/legal-document-builder.service';
import { StorefrontController } from './storefront.controller';
import { OrderTrackingOtpService } from './order-tracking-otp.service';
import { PaymentSessionTokenService } from '../payment/payment-session-token.service';
import { TurnstileService } from '../../common/turnstile';
import { StorefrontService } from './storefront.service';
import { CustomerAuthService } from './auth/customer-auth.service';
import { toPublicCustomer } from './storefront.mappers';
import {
  CheckoutDto,
  CustomerRegisterDto,
  UpdateCustomerProfileDto,
} from './dto';

describe('F2 Legal Consents, Company Info, Contract Snapshot & Customer Permissions', () => {
  const fullCompanyInfo: CompanyInfo = {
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
    returnAddress: 'Depo Cad. No:5',
    customerServiceHours: 'Hafta içi 09:00–18:00',
    websiteUrl: 'https://peykermoda.com',
    cargoCompany: 'Yurtiçi Kargo',
    returnShippingPolicy:
      'Cayma hakkı kapsamındaki iadelerde anlaşmalı kargo firmamız ile gönderim ücretsizdir.',
    isComplete: true,
    missingFields: [],
  };

  describe('LegalDocumentBuilderService.buildFrozenOrderContractSnapshot', () => {
    const builder = new LegalDocumentBuilderService();

    it('builds frozen snapshot with { version, acceptedAt, variables, documents } without seller isComplete/missingFields', () => {
      const acceptedAt = new Date('2026-12-06T18:30:00.000Z');
      const snapshot = builder.buildFrozenOrderContractSnapshot({
        version: LEGAL_CONTRACTS_VERSION,
        acceptedAt,
        orderNumber: 'PM-2026-100',
        companyInfo: fullCompanyInfo,
        shippingAddress: {
          fullName: 'Ayşe Yılmaz',
          phone: '05321234567',
          email: 'ayse@example.com',
          address: 'Moda Cad. No:42',
          district: 'Kadıköy',
          city: 'İstanbul',
          postalCode: '34710',
        },
        items: [
          {
            product: { name: 'İpek Elbise' },
            variant: { color: 'Siyah', size: 'M' },
            quantity: 2,
            unitPrice: 500,
            total: 1000,
          },
          {
            product: { name: 'İpek Eşarp' },
            variant: { color: 'Krem', size: null },
            quantity: 1,
            unitPrice: 250,
            total: 250,
          },
        ],
        subtotal: 1250,
        discountAmount: 100,
        shippingCost: 0,
        totalAmount: 1150,
        taxAmount: 191.67,
        paymentMethod: PaymentMethod.CREDIT_CARD,
        installment: 3,
      });

      expect(snapshot.version).toBe(LEGAL_CONTRACTS_VERSION);
      expect(snapshot.acceptedAt).toBe(acceptedAt.toISOString());
      expect('isComplete' in snapshot.variables.seller).toBe(false);
      expect('missingFields' in snapshot.variables.seller).toBe(false);
      expect(snapshot.variables.seller.legalName).toBe(
        'Peyker Moda Tekstil Ltd. Şti.',
      );
      expect(snapshot.variables.seller.cargoCompany).toBe('Yurtiçi Kargo');
      expect(snapshot.variables.buyer).toEqual({
        fullName: 'Ayşe Yılmaz',
        email: 'ayse@example.com',
        phone: '05321234567',
        address: 'Moda Cad. No:42, Kadıköy/İstanbul, 34710',
        billingAddress: 'Moda Cad. No:42, Kadıköy/İstanbul, 34710',
      });
      expect(snapshot.variables.items).toEqual([
        {
          name: 'İpek Elbise',
          variant: 'Siyah / M',
          quantity: 2,
          unitPrice: 500,
          total: 1000,
        },
        {
          name: 'İpek Eşarp',
          variant: 'Krem',
          quantity: 1,
          unitPrice: 250,
          total: 250,
        },
      ]);
      expect(snapshot.variables.subtotal).toBe(1250);
      expect(snapshot.variables.discountAmount).toBe(100);
      expect(snapshot.variables.shippingCost).toBe(0);
      expect(snapshot.variables.totalAmount).toBe(1150);
      expect(snapshot.variables.taxAmount).toBe(191.67);
      expect(snapshot.variables.paymentMethod).toBe(PaymentMethod.CREDIT_CARD);
      expect(snapshot.variables.installment).toBe(3);
      expect(snapshot.variables.deliveryEstimate).toBe(
        DEFAULT_DELIVERY_ESTIMATE,
      );
      expect(snapshot.documents.preInformation.slug).toBe(
        'on-bilgilendirme-formu',
      );
      expect(snapshot.documents.distanceSales.slug).toBe(
        'mesafeli-satis-sozlesmesi',
      );
    });

    it('falls back to customerEmail when shippingAddress email is absent and omits installment when undefined', () => {
      const snapshot = builder.buildFrozenOrderContractSnapshot({
        version: LEGAL_CONTRACTS_VERSION,
        acceptedAt: '2026-12-06T18:30:00.000Z',
        companyInfo: fullCompanyInfo,
        shippingAddress: {
          fullName: 'Zeynep Kaya',
          phone: '05321234567',
          address: 'Cumhuriyet Cd. No:1',
          city: 'Ankara',
        },
        customerEmail: 'zeynep@example.com',
        items: [],
        subtotal: 0,
        discountAmount: 0,
        shippingCost: 29.99,
        totalAmount: 29.99,
        taxAmount: 5,
        paymentMethod: PaymentMethod.CASH,
      });

      expect(snapshot.variables.buyer.email).toBe('zeynep@example.com');
      expect('installment' in snapshot.variables).toBe(false);
    });
  });

  describe('DTO validation (CheckoutDto, CustomerRegisterDto, UpdateCustomerProfileDto)', () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    });

    const baseCheckoutPayload = {
      items: [
        { variantId: '550e8400-e29b-41d4-a716-446655440000', quantity: 1 },
      ],
      shippingAddress: {
        fullName: 'Ayşe Yılmaz',
        phone: '05321234567',
        email: 'ayse@example.com',
        address: 'Moda Cad. No:1',
        city: 'İstanbul',
      },
      paymentMethod: PaymentMethod.CASH,
    };

    it('rejects CheckoutDto when legalConsent is missing or flags are false/string', async () => {
      await expect(
        pipe.transform(baseCheckoutPayload, {
          type: 'body',
          metatype: CheckoutDto,
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        pipe.transform(
          {
            ...baseCheckoutPayload,
            legalConsent: {
              version: LEGAL_CONTRACTS_VERSION,
              preInformationAccepted: false,
              distanceSalesAccepted: true,
            },
          },
          { type: 'body', metatype: CheckoutDto },
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        pipe.transform(
          {
            ...baseCheckoutPayload,
            legalConsent: {
              version: LEGAL_CONTRACTS_VERSION,
              preInformationAccepted: 'false',
              distanceSalesAccepted: true,
            },
          },
          { type: 'body', metatype: CheckoutDto },
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects CustomerRegisterDto when kvkkAcknowledged is missing or false with exact Turkish message', async () => {
      try {
        await pipe.transform(
          {
            firstName: 'Ayşe',
            lastName: 'Yılmaz',
            email: 'ayse@example.com',
            password: 'Password123!',
            kvkkAcknowledged: false,
          },
          { type: 'body', metatype: CustomerRegisterDto },
        );
        fail('Expected BadRequestException');
      } catch (err) {
        expect(err).toBeInstanceOf(BadRequestException);
        const res = (err as BadRequestException).getResponse() as {
          message: string[];
        };
        expect(res.message).toContain(
          'Kişisel verilerin işlenmesine ilişkin aydınlatma metnini okuduğunuzu onaylamalısınız.',
        );
      }
    });

    it('rejects non-boolean marketingConsent on UpdateCustomerProfileDto', async () => {
      await expect(
        pipe.transform(
          { marketingConsent: 'false' },
          { type: 'body', metatype: UpdateCustomerProfileDto },
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('StorefrontController public GET /store/company-info', () => {
    let app: INestApplication;
    const mockStorefrontService = {
      getCompanyInfo: jest.fn(),
    };

    beforeEach(async () => {
      const moduleRef = await Test.createTestingModule({
        controllers: [StorefrontController],
        providers: [
          { provide: StorefrontService, useValue: mockStorefrontService },
          {
            provide: OrderTrackingOtpService,
            useValue: { requestCode: jest.fn(), verifyCode: jest.fn() },
          },
          {
            provide: TurnstileService,
            useValue: {
              verify: jest.fn().mockResolvedValue({ success: true }),
            },
          },
          {
            provide: PaymentSessionTokenService,
            useValue: { verify: jest.fn() },
          },
        ],
      }).compile();

      app = moduleRef.createNestApplication();
      await app.init();
      mockStorefrontService.getCompanyInfo.mockResolvedValue({
        ...fullCompanyInfo,
        legalVersion: LEGAL_CONTRACTS_VERSION,
      });
    });

    afterEach(async () => {
      await app.close();
    });

    it('returns CompanyInfo + legalVersion with Cache-Control: public, max-age=300', async () => {
      const res = await request(app.getHttpServer())
        .get('/store/company-info')
        .expect(200);

      expect(res.headers['cache-control']).toBe('public, max-age=300');
      expect(res.body).toEqual({
        ...fullCompanyInfo,
        legalVersion: LEGAL_CONTRACTS_VERSION,
      });
    });
  });

  describe('StorefrontService — checkout consent, contract endpoint, register/google/profile consents', () => {
    let service: StorefrontService;
    let authService: CustomerAuthService;
    let tx: {
      order: { findUnique: jest.Mock; create: jest.Mock };
      customer: {
        findUnique: jest.Mock;
        findFirst: jest.Mock;
        create: jest.Mock;
        update: jest.Mock;
      };
      variant: { updateMany: jest.Mock };
      $executeRaw: jest.Mock;
    };
    let prisma: {
      variant: { findFirst: jest.Mock; findMany: jest.Mock };
      customer: {
        findUnique: jest.Mock;
        findFirst: jest.Mock;
        create: jest.Mock;
        update: jest.Mock;
      };
      order: { findFirst: jest.Mock; findMany: jest.Mock };
      $transaction: jest.Mock;
    };
    let emailService: {
      sendOrderConfirmation: jest.Mock;
      sendCustomerEmailVerification: jest.Mock;
    };
    let companyInfoService: { getCompanyInfo: jest.Mock };
    let configService: { get: jest.Mock };
    let jwtService: { sign: jest.Mock };

    beforeEach(() => {
      tx = {
        order: {
          findUnique: jest.fn().mockResolvedValue(null),
          create: jest.fn(({ data }) =>
            Promise.resolve({
              id: 'ord-legal-1',
              orderNumber: data.orderNumber,
              totalAmount: data.totalAmount,
              status: data.status,
              reservationExpiresAt: data.reservationExpiresAt ?? null,
              items: data.items.create,
            }),
          ),
        },
        customer: {
          findUnique: jest
            .fn()
            .mockResolvedValue({ id: 'cust-1', email: 'cust@example.com' }),
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn(({ data }) =>
            Promise.resolve({ id: 'cust-guest', ...data }),
          ),
          update: jest.fn(({ where, data }) =>
            Promise.resolve({ id: where.id, ...data }),
          ),
        },
        variant: {
          updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        },
        $executeRaw: jest.fn().mockResolvedValue(1),
      };

      const mockLegalVariant = {
        id: 'var-1',
        size: 'M',
        color: 'Siyah',
        stock: 10,
        price: null,
        isActive: true,
        product: {
          id: 'prod-1',
          name: 'İpek Elbise',
          slug: 'ipek-elbise',
          images: [],
          basePrice: 600,
          salePrice: null,
          categoryId: 'cat-1',
          isActive: true,
          deletedAt: null,
        },
      };

      prisma = {
        variant: {
          findFirst: jest.fn().mockResolvedValue(mockLegalVariant),
          findMany: jest.fn().mockResolvedValue([mockLegalVariant]),
        },
        customer: {
          findUnique: jest.fn().mockResolvedValue({ groupId: null }),
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn(({ data }) =>
            Promise.resolve({ id: 'cust-new', ...data }),
          ),
          update: jest.fn(({ where, data }) =>
            Promise.resolve({ id: where.id, ...data }),
          ),
        },
        order: {
          findFirst: jest.fn(),
          findMany: jest.fn().mockResolvedValue([]),
        },
        $transaction: jest.fn((cb: (client: typeof tx) => Promise<unknown>) =>
          cb(tx),
        ),
      };

      emailService = {
        sendOrderConfirmation: jest.fn().mockResolvedValue(true),
        sendCustomerEmailVerification: jest.fn().mockResolvedValue(true),
      };
      companyInfoService = {
        getCompanyInfo: jest.fn().mockResolvedValue(fullCompanyInfo),
      };
      configService = {
        get: jest.fn((key: string) =>
          key === 'app.googleClientId' ? 'test-google-client-id' : undefined,
        ),
      };
      jwtService = {
        sign: jest.fn().mockReturnValue('mock-jwt'),
      };

      service = new StorefrontService(
        prisma as unknown as PrismaService,
        {
          getActiveCampaigns: jest.fn().mockResolvedValue([]),
          validateCoupon: jest.fn(),
          useCoupon: jest.fn(),
        } as unknown as CampaignsService,
        emailService as any,
        jwtService as any,
        configService as any,
        {} as any,
        {} as any,
        {} as any,
        {
          getOrderReturnSummaries: jest.fn().mockResolvedValue(new Map()),
        } as any,
        {
          findAll: jest.fn().mockResolvedValue([]),
        } as unknown as PriceListsService,
        {} as any,
        {
          sign: jest.fn((orderId: string) => `ps-token:${orderId}`),
        } as unknown as PaymentSessionTokenService,
        {
          getPaymentConfig: jest
            .fn()
            .mockResolvedValue({ cardPaymentEnabled: true }),
        } as unknown as PaymentService,
        {
          getTaxRate: jest.fn().mockResolvedValue(20),
        } as unknown as TaxSettingsService,
        undefined,
        {
          getSettings: jest.fn().mockResolvedValue({
            standardCost: DEFAULT_SHIPPING_STANDARD_COST,
            freeThreshold: DEFAULT_SHIPPING_FREE_THRESHOLD,
            taxRate: DEFAULT_SHIPPING_TAX_RATE,
          }),
        } as unknown as ShippingSettingsService,
        companyInfoService as unknown as CompanyInfoService,
      );

      authService = new CustomerAuthService(
        prisma as unknown as PrismaService,
        configService as any,
        emailService as any,
        {
          createSession: jest.fn().mockResolvedValue({
            sessionId: 'sess-1',
            accessToken: 'mock-jwt',
            refreshToken: 'mock-rt',
          }),
        } as any,
        {
          createToken: jest.fn().mockResolvedValue({
            rawToken: 'verify-tok',
            expiresAt: new Date(Date.now() + 86400000),
          }),
        } as any,
      );
    });

    it('rejects checkout with 409 LEGAL_VERSION_CHANGED when version does not match current', async () => {
      try {
        await service.checkout(
          {
            items: [{ variantId: 'var-1', quantity: 1 }],
            shippingAddress: {
              fullName: 'Ayşe Yılmaz',
              phone: '05321234567',
              email: 'ayse@example.com',
              address: 'Moda Cad. No:1',
              city: 'İstanbul',
            },
            paymentMethod: PaymentMethod.CASH,
            legalConsent: {
              version: '2025-01-01',
              preInformationAccepted: true,
              distanceSalesAccepted: true,
            },
          },
          'cust-1',
        );
        fail('Expected ConflictException');
      } catch (err) {
        expect(err).toBeInstanceOf(ConflictException);
        expect((err as ConflictException).getResponse()).toEqual({
          code: 'LEGAL_VERSION_CHANGED',
          message: 'Sözleşme metinleri güncellendi, lütfen yeniden onaylayın.',
        });
      }
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('rejects checkout with 503 STORE_LEGAL_INFO_INCOMPLETE when company info is incomplete (e.g. missing cargoCompany/returnShippingPolicy)', async () => {
      const errorSpy = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);

      try {
        companyInfoService.getCompanyInfo.mockResolvedValue(
          buildCompanyInfo({
            ...fullCompanyInfo,
            cargoCompany: '',
            returnShippingPolicy: '',
          }),
        );

        let caught: unknown;
        try {
          await service.checkout(
            {
              items: [{ variantId: 'var-1', quantity: 1 }],
              shippingAddress: {
                fullName: 'Ayşe Yılmaz',
                phone: '05321234567',
                email: 'ayse@example.com',
                address: 'Moda Cad. No:1',
                city: 'İstanbul',
              },
              paymentMethod: PaymentMethod.CASH,
              legalConsent: {
                version: LEGAL_CONTRACTS_VERSION,
                preInformationAccepted: true,
                distanceSalesAccepted: true,
              },
            },
            'cust-1',
          );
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
        expect(prisma.$transaction).not.toHaveBeenCalled();
        expect(errorSpy).toHaveBeenCalledTimes(1);
        expect(errorSpy.mock.calls[0][0]).toContain('cargoCompany');
        expect(errorSpy.mock.calls[0][0]).toContain('returnShippingPolicy');
      } finally {
        errorSpy.mockRestore();
      }
    });

    it('persists legalConsentVersion, legalConsentAcceptedAt, legalConsentIp and contractSnapshot on checkout', async () => {
      await service.checkout(
        {
          items: [{ variantId: 'var-1', quantity: 1 }],
          shippingAddress: {
            fullName: 'Ayşe Yılmaz',
            phone: '05321234567',
            email: 'ayse@example.com',
            address: 'Moda Cad. No:1',
            district: 'Kadıköy',
            city: 'İstanbul',
          },
          paymentMethod: PaymentMethod.CASH,
          legalConsent: {
            version: LEGAL_CONTRACTS_VERSION,
            preInformationAccepted: true,
            distanceSalesAccepted: true,
          },
        },
        'cust-1',
        null,
        undefined,
        '203.0.113.42',
      );

      expect(tx.order.create).toHaveBeenCalledTimes(1);
      const createdData = tx.order.create.mock.calls[0][0].data;
      expect(createdData.legalConsentVersion).toBe(LEGAL_CONTRACTS_VERSION);
      expect(createdData.legalConsentAcceptedAt).toBeInstanceOf(Date);
      expect(createdData.legalConsentIp).toBe('203.0.113.42');
      expect(createdData.contractSnapshot).toEqual(
        expect.objectContaining({
          version: LEGAL_CONTRACTS_VERSION,
          acceptedAt: expect.any(String),
          variables: expect.objectContaining({
            subtotal: 600,
            discountAmount: 0,
            shippingCost: 0,
            totalAmount: 600,
            paymentMethod: PaymentMethod.CASH,
            deliveryEstimate: DEFAULT_DELIVERY_ESTIMATE,
          }),
          documents: expect.objectContaining({
            preInformation: expect.objectContaining({
              slug: 'on-bilgilendirme-formu',
              version: LEGAL_CONTRACTS_VERSION,
            }),
            distanceSales: expect.objectContaining({
              slug: 'mesafeli-satis-sozlesmesi',
              version: LEGAL_CONTRACTS_VERSION,
            }),
          }),
        }),
      );
      expect(
        'isComplete' in createdData.contractSnapshot.variables.seller,
      ).toBe(false);
      expect(emailService.sendOrderConfirmation).toHaveBeenCalledWith(
        'ayse@example.com',
        expect.objectContaining({
          orderId: 'ord-legal-1',
          companyInfo: fullCompanyInfo,
          contractDocuments: createdData.contractSnapshot.documents,
        }),
      );
    });

    it('getOrderContract returns frozen documents for owner, 404 when not owned, and 404 when snapshot is missing/unfrozen', async () => {
      const builder = new LegalDocumentBuilderService();
      const frozenSnapshot = builder.buildFrozenOrderContractSnapshot({
        version: LEGAL_CONTRACTS_VERSION,
        acceptedAt: '2026-12-06T12:00:00.000Z',
        orderNumber: 'PM-2026-001',
        companyInfo: fullCompanyInfo,
        shippingAddress: {
          fullName: 'Ayşe Yılmaz',
          phone: '05321234567',
          email: 'ayse@example.com',
          address: 'Moda Cad. No:1',
          city: 'İstanbul',
        },
        items: [],
        subtotal: 600,
        discountAmount: 0,
        shippingCost: 0,
        totalAmount: 600,
        taxAmount: 100,
        paymentMethod: PaymentMethod.CASH,
      });
      const createdAt = new Date('2026-12-06T12:00:00.000Z');

      prisma.order.findFirst.mockResolvedValueOnce({
        orderNumber: 'PM-2026-001',
        createdAt,
        contractSnapshot: frozenSnapshot,
      });

      await expect(
        service.getOrderContract('cust-1', 'ord-1'),
      ).resolves.toEqual({
        orderNumber: 'PM-2026-001',
        createdAt,
        version: frozenSnapshot.version,
        acceptedAt: frozenSnapshot.acceptedAt,
        documents: frozenSnapshot.documents,
      });
      expect(prisma.order.findFirst).toHaveBeenCalledWith({
        where: {
          customerId: 'cust-1',
          OR: [{ id: 'ord-1' }, { orderNumber: 'ord-1' }],
        },
        select: {
          orderNumber: true,
          createdAt: true,
          contractSnapshot: true,
        },
      });

      // Ownership mismatch / missing order -> 404
      prisma.order.findFirst.mockResolvedValueOnce(null);
      await expect(
        service.getOrderContract('other-cust', 'ord-1'),
      ).rejects.toThrow(NotFoundException);

      // Snapshot null (legacy order) -> 404 exact Turkish message
      prisma.order.findFirst.mockResolvedValueOnce({
        orderNumber: 'PM-OLD-1',
        createdAt,
        contractSnapshot: null,
      });
      await expect(
        service.getOrderContract('cust-1', 'ord-legacy'),
      ).rejects.toThrow('Bu sipariş için sözleşme kaydı yok.');

      // Snapshot without frozen documents -> 404 exact Turkish message
      prisma.order.findFirst.mockResolvedValueOnce({
        orderNumber: 'PM-OLD-2',
        createdAt,
        contractSnapshot: { version: LEGAL_CONTRACTS_VERSION },
      });
      await expect(
        service.getOrderContract('cust-1', 'ord-legacy-2'),
      ).rejects.toThrow('Bu sipariş için sözleşme kaydı yok.');
    });

    it('getCustomerOrders exposes hasContract boolean without leaking raw contractSnapshot', async () => {
      const builder = new LegalDocumentBuilderService();
      const frozenSnapshot = builder.buildFrozenOrderContractSnapshot({
        version: LEGAL_CONTRACTS_VERSION,
        acceptedAt: '2026-12-06T12:00:00.000Z',
        orderNumber: 'PM-2026-010',
        companyInfo: fullCompanyInfo,
        shippingAddress: {
          fullName: 'Ayşe Yılmaz',
          phone: '05321234567',
          address: 'Moda Cad. No:1',
          city: 'İstanbul',
        },
        items: [],
        subtotal: 500,
        discountAmount: 0,
        shippingCost: 0,
        totalAmount: 500,
        taxAmount: 83.33,
        paymentMethod: PaymentMethod.CASH,
      });

      prisma.order.findMany.mockResolvedValueOnce([
        {
          id: 'ord-with-contract',
          orderNumber: 'PM-2026-010',
          status: 'PENDING',
          paymentStatus: 'PENDING',
          subtotal: 500,
          discountAmount: 0,
          shippingCost: 0,
          totalAmount: 500,
          paidAmount: 0,
          contractSnapshot: frozenSnapshot,
          createdAt: new Date('2026-12-06T12:00:00.000Z'),
          items: [],
          payments: [],
          paymentAttempts: [],
        },
        {
          id: 'ord-without-contract',
          orderNumber: 'PM-2025-001',
          status: 'DELIVERED',
          paymentStatus: 'COMPLETED',
          subtotal: 300,
          discountAmount: 0,
          shippingCost: 0,
          totalAmount: 300,
          paidAmount: 300,
          contractSnapshot: null,
          createdAt: new Date('2025-12-06T12:00:00.000Z'),
          items: [],
          payments: [],
          paymentAttempts: [],
        },
      ]);

      const orders = await service.getCustomerOrders('cust-1');
      expect(orders[0].hasContract).toBe(true);
      expect('contractSnapshot' in orders[0]).toBe(false);
      expect(orders[1].hasContract).toBe(false);
    });

    it('register enforces kvkkAcknowledged and persists marketingConsent with register channel', async () => {
      await expect(
        authService.register({
          firstName: 'Ayşe',
          lastName: 'Yılmaz',
          email: 'ayse@example.com',
          password: 'Password123!',
          kvkkAcknowledged: false,
        }),
      ).rejects.toThrow(
        'Kişisel verilerin işlenmesine ilişkin aydınlatma metnini okuduğunuzu onaylamalısınız.',
      );

      await authService.register({
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        email: 'ayse@example.com',
        password: 'Password123!',
        kvkkAcknowledged: true,
        marketingConsent: true,
      });

      const createData = tx.customer.create.mock.calls[0][0].data;
      expect(createData.kvkkAcknowledgedAt).toBeInstanceOf(Date);
      expect(createData.marketingConsent).toBe(true);
      expect(createData.marketingConsentAt).toBeInstanceOf(Date);
      expect(createData.marketingConsentChannel).toBe('register');
    });

    it('loginGoogle sets kvkkAcknowledgedAt on first registration', async () => {
      const verifySpy = jest
        .spyOn(OAuth2Client.prototype, 'verifyIdToken')
        .mockImplementationOnce(
          async () =>
            ({
              getPayload: () => ({
                sub: 'google-sub-1',
                email: 'googleuser@example.com',
                email_verified: true,
                given_name: 'Selin',
                family_name: 'Arslan',
              }),
            }) as any,
        );

      try {
        tx.customer.findUnique.mockResolvedValueOnce(null);
        tx.customer.findFirst.mockResolvedValueOnce(null);
        tx.customer.findFirst.mockResolvedValueOnce(null);
        tx.customer.findFirst.mockResolvedValueOnce(null);

        const res = await authService.loginGoogle({
          idToken: 'valid-token',
          marketingConsent: true,
        });

        const createData = tx.customer.create.mock.calls[0][0].data;
        expect(createData.kvkkAcknowledgedAt).toBeInstanceOf(Date);
        expect(createData.emailVerifiedAt).toBeInstanceOf(Date);
        expect(createData.marketingConsent).toBe(true);
        expect(createData.marketingConsentAt).toBeInstanceOf(Date);
        expect(createData.marketingConsentChannel).toBe('register');
        expect(res.customer.marketingConsent).toBe(true);
        expect(res.customer.emailVerified).toBe(true);
      } finally {
        verifySpy.mockRestore();
      }
    });

    it('loginGoogle sets kvkkAcknowledgedAt when linking Google to existing email account with null kvkkAcknowledgedAt and preserves existing timestamp', async () => {
      const verifySpy = jest
        .spyOn(OAuth2Client.prototype, 'verifyIdToken')
        .mockImplementation(
          async () =>
            ({
              getPayload: () => ({
                sub: 'google-sub-link',
                email: 'existing@example.com',
                email_verified: true,
                given_name: 'Deniz',
                family_name: 'Kaya',
              }),
            }) as any,
        );

      try {
        // Case 1: existing account has kvkkAcknowledgedAt = null
        tx.customer.findUnique.mockResolvedValueOnce(null);
        tx.customer.findFirst.mockResolvedValueOnce({
          id: 'cust-existing-1',
          email: 'existing@example.com',
          firstName: 'Deniz',
          lastName: 'Kaya',
          googleId: null,
          kvkkAcknowledgedAt: null,
          emailVerifiedAt: null,
          isActive: true,
          marketingConsent: false,
        });
        tx.customer.update.mockResolvedValueOnce({
          id: 'cust-existing-1',
          email: 'existing@example.com',
          firstName: 'Deniz',
          lastName: 'Kaya',
          googleId: 'google-sub-link',
          kvkkAcknowledgedAt: new Date(),
          emailVerifiedAt: new Date(),
          isActive: true,
          marketingConsent: false,
        });

        await authService.loginGoogle({ idToken: 'valid-token-1' });

        const firstUpdateData = tx.customer.update.mock.calls[0][0].data;
        expect(firstUpdateData.googleId).toBe('google-sub-link');
        expect(firstUpdateData.kvkkAcknowledgedAt).toBeInstanceOf(Date);
        expect(firstUpdateData.emailVerifiedAt).toBeInstanceOf(Date);

        // Case 2: existing account already has kvkkAcknowledgedAt and emailVerifiedAt
        const existingAck = new Date('2026-01-15T10:00:00.000Z');
        tx.customer.findUnique.mockResolvedValueOnce(null);
        tx.customer.findFirst.mockResolvedValueOnce({
          id: 'cust-existing-2',
          email: 'existing@example.com',
          firstName: 'Deniz',
          lastName: 'Kaya',
          googleId: null,
          kvkkAcknowledgedAt: existingAck,
          emailVerifiedAt: existingAck,
          isActive: true,
          marketingConsent: false,
        });
        tx.customer.update.mockResolvedValueOnce({
          id: 'cust-existing-2',
          email: 'existing@example.com',
          firstName: 'Deniz',
          lastName: 'Kaya',
          googleId: 'google-sub-link',
          kvkkAcknowledgedAt: existingAck,
          emailVerifiedAt: existingAck,
          isActive: true,
          marketingConsent: false,
        });

        await authService.loginGoogle({ idToken: 'valid-token-2' });

        const secondUpdateData = tx.customer.update.mock.calls[1][0].data;
        expect(secondUpdateData).toEqual({ googleId: 'google-sub-link' });
      } finally {
        verifySpy.mockRestore();
      }
    });

    it('updateCustomerProfile toggles marketingConsent (including withdrawal) with profile channel and exposes it in profile', async () => {
      prisma.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-1',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        email: 'ayse@example.com',
        phone: '05321234567',
        marketingConsent: true,
      });
      prisma.customer.update.mockResolvedValueOnce({
        id: 'cust-1',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        email: 'ayse@example.com',
        phone: '05321234567',
        marketingConsent: false,
      });

      const withdrawn = await service.updateCustomerProfile('cust-1', {
        marketingConsent: false,
      });

      const updateData = prisma.customer.update.mock.calls[0][0].data;
      expect(updateData.marketingConsent).toBe(false);
      expect(updateData.marketingConsentAt).toBeInstanceOf(Date);
      expect(updateData.marketingConsentChannel).toBe('profile');
      expect(withdrawn.marketingConsent).toBe(false);

      // Unchanged marketingConsent does NOT touch marketingConsentAt / channel
      prisma.customer.findUnique.mockResolvedValueOnce({
        id: 'cust-1',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        email: 'ayse@example.com',
        phone: '05321234567',
        marketingConsent: false,
      });
      prisma.customer.update.mockResolvedValueOnce({
        id: 'cust-1',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        email: 'ayse@example.com',
        phone: '05321234567',
        marketingConsent: false,
      });

      await service.updateCustomerProfile('cust-1', {
        firstName: 'Ayşe',
        marketingConsent: false,
      });

      const secondUpdateData = prisma.customer.update.mock.calls[1][0].data;
      expect('marketingConsentAt' in secondUpdateData).toBe(false);
      expect('marketingConsentChannel' in secondUpdateData).toBe(false);

      expect(
        toPublicCustomer({
          id: 'cust-1',
          firstName: 'Ayşe',
          lastName: 'Yılmaz',
          marketingConsent: true,
        }),
      ).toEqual({
        id: 'cust-1',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        email: null,
        phone: null,
        emailVerified: false,
        hasPassword: false,
        marketingConsent: true,
      });
    });
  });
});
