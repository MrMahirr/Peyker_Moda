import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpStatus,
  ServiceUnavailableException,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { ConfigService } from '@nestjs/config';
import {
  OrderStatus,
  PaymentAttemptStatus,
  PaymentKind,
  PaymentMethod,
  PaymentStatus,
} from '@prisma/client';
import type { Request, Response } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import {
  InitializePaymentDto,
  PaymentAttemptsQueryDto,
  PaymentCallbackDto,
} from './dto';
import { PaymentController } from './payment.controller';
import { PaymentWebhookController } from './payment-webhook.controller';
import { PaymentService } from './payment.service';
import { PaymentSettingsService } from '../settings/payment-settings.service';
import { RolesGuard } from '../../common/guards';
import { Reflector } from '@nestjs/core';
import { PaymentCallbackExceptionFilter } from './filters/payment-callback-exception.filter';
import {
  computeIyzicoRetrieveSignature,
  computeIyzicoWebhookSignature,
  formatIyzicoPrice,
  IyzicoPaymentProvider,
} from './providers/iyzico.payment.provider';
import { PaymentProvider } from './providers/payment.provider.interface';
import { PaymentProviderRegistry } from './providers/payment-provider.registry';
import { validate as validateEnv } from '../../config/env.validation';

describe('PaymentService, PaymentController & IyzicoPaymentProvider (C1, L5, D2)', () => {
  let service: PaymentService;
  let controller: PaymentController;
  let webhookController: PaymentWebhookController;
  let provider: jest.Mocked<PaymentProvider>;
  let configService: { get: jest.Mock };
  let tx: {
    order: { updateMany: jest.Mock };
    payment: { findFirst: jest.Mock; update: jest.Mock; create: jest.Mock };
    paymentAttempt: { update: jest.Mock; updateMany: jest.Mock };
  };
  let prisma: {
    order: { findUnique: jest.Mock; update: jest.Mock };
    payment: { create: jest.Mock; findFirst: jest.Mock };
    paymentAttempt: {
      create: jest.Mock;
      findUnique: jest.Mock;
      findFirst: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    $transaction: jest.Mock;
  };

  beforeEach(() => {
    tx = {
      order: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      payment: {
        findFirst: jest.fn().mockResolvedValue(null),
        update: jest.fn(),
        create: jest.fn(),
      },
      paymentAttempt: {
        update: jest.fn().mockResolvedValue({}),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };

    prisma = {
      order: {
        findUnique: jest.fn(),
        update: jest.fn().mockResolvedValue({}),
      },
      payment: {
        create: jest.fn().mockResolvedValue({ id: 'pay-failed-1' }),
        findFirst: jest.fn().mockResolvedValue(null),
      },
      paymentAttempt: {
        create: jest.fn(({ data }) => Promise.resolve({ ...data })),
        findUnique: jest.fn().mockResolvedValue(null),
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        update: jest.fn().mockResolvedValue({}),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: jest.fn((cb: (client: typeof tx) => Promise<unknown>) =>
        cb(tx),
      ),
    };

    provider = {
      key: 'iyzico',
      label: 'iyzico',
      callbackResponse: 'redirect',
      isConfigured: jest.fn().mockReturnValue(true),
      initializePayment: jest.fn().mockResolvedValue({
        status: 'SUCCESS',
        reference: 'iyz-cf-token-1',
        presentation: {
          kind: 'redirect',
          url: 'https://sandbox-cpp.iyzipay.com?token=iyz-cf-token-1',
        },
      }),
      handleCallback: jest.fn(),
      queryPayment: jest.fn(),
      cancelPayment: jest.fn().mockResolvedValue({
        status: 'FAILURE',
        errorMessage: 'İptal desteklenmiyor',
      }),
      refundPayment: jest.fn().mockResolvedValue({
        status: 'FAILURE',
        errorMessage: 'İade desteklenmiyor',
      }),
      verifyWebhookSignature: jest.fn().mockReturnValue(true),
    };

    configService = {
      get: jest.fn((key: string) => {
        if (key === 'app.apiPublicUrl') return 'https://api.peykermoda.com';
        if (key === 'app.apiPrefix') return 'api';
        if (key === 'app.storefrontUrl') return 'https://peykermoda.com';
        return undefined;
      }),
    };

    service = new PaymentService(
      prisma as unknown as PrismaService,
      new PaymentProviderRegistry([provider]),
      configService as unknown as ConfigService,
    );
    controller = new PaymentController(service);
    webhookController = new PaymentWebhookController(service);
  });

  describe('IyzicoPaymentProvider Checkout Form & fail-closed configuration (D2)', () => {
    const originalEnv = process.env;

    beforeEach(() => {
      process.env = { ...originalEnv };
      delete process.env.IYZICO_API_KEY;
      delete process.env.IYZICO_SECRET_KEY;
      delete process.env.IYZICO_BASE_URL;
    });

    afterEach(() => {
      process.env = originalEnv;
    });

    it('fails closed when API/secret keys are missing', async () => {
      const unconfigured = new IyzicoPaymentProvider();
      expect(unconfigured.isConfigured()).toBe(false);
      await expect(
        unconfigured.handleCallback({
          payload: { token: 'tok-1' },
          headers: {},
        }),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);
    });

    it('initializes Checkout Form via checkoutFormInitialize.create (no direct card payment.create)', async () => {
      const mockClient = {
        checkoutFormInitialize: {
          create: jest.fn((_req, cb) =>
            cb(null, {
              status: 'success',
              token: 'cf-tok-123',
              paymentPageUrl:
                'https://sandbox-cpp.iyzipay.com?token=cf-tok-123',
              checkoutFormContent: '<script>iyzico</script>',
            }),
          ),
        },
        payment: {
          create: jest.fn(),
        },
      };

      const configuredProvider = new IyzicoPaymentProvider(
        undefined,
        mockClient,
      );

      const res = await configuredProvider.initializePayment({
        orderId: 'order-cf-1',
        conversationId: 'order-cf-1:attempt-1',
        price: 250.5,
        paidPrice: 250.5,
        currency: 'TRY',
        callbackUrl: 'https://api.peykermoda.com/api/payments/callback',
        enabledInstallments: [1, 3],
        buyer: {
          id: 'cust-1',
          name: 'Ayşe',
          surname: 'Yılmaz',
          gsmNumber: '+905551112233',
          email: 'ayse@example.com',
          identityNumber: '11111111111',
          registrationAddress: 'Bağdat Cd. No:1, Kadıköy',
          ip: '1.2.3.4',
          city: 'Istanbul',
          country: 'Turkey',
          zipCode: '34710',
        },
        shippingAddress: {
          contactName: 'Ayşe Yılmaz',
          city: 'Istanbul',
          country: 'Turkey',
          address: 'Bağdat Cd. No:1, Kadıköy',
          zipCode: '34710',
        },
        billingAddress: {
          contactName: 'Ayşe Yılmaz',
          city: 'Istanbul',
          country: 'Turkey',
          address: 'Bağdat Cd. No:1, Kadıköy',
          zipCode: '34710',
        },
      });

      expect(mockClient.payment.create).not.toHaveBeenCalled();
      expect(mockClient.checkoutFormInitialize.create).toHaveBeenCalledWith(
        expect.objectContaining({
          conversationId: 'order-cf-1:attempt-1',
          basketId: 'order-cf-1',
          price: '250.50',
          paidPrice: '250.50',
          currency: 'TRY',
          enabledInstallments: [1, 3],
          callbackUrl: 'https://api.peykermoda.com/api/payments/callback',
          buyer: expect.objectContaining({
            name: 'Ayşe',
            surname: 'Yılmaz',
            email: 'ayse@example.com',
          }),
        }),
        expect.any(Function),
      );
      expect(res).toMatchObject({
        status: 'SUCCESS',
        reference: 'cf-tok-123',
        presentation: {
          kind: 'redirect',
          url: 'https://sandbox-cpp.iyzipay.com?token=cf-tok-123',
        },
      });
    });

    it('verifies callback via checkoutForm.retrieve and extracts provider fields', async () => {
      const mockClient = {
        checkoutForm: {
          retrieve: jest.fn((_req, cb) =>
            cb(null, {
              status: 'success',
              paymentStatus: 'SUCCESS',
              basketId: 'order-1',
              conversationId: 'order-1',
              paymentId: 'iyz-pay-1',
              paidPrice: '250.50',
              currency: 'TRY',
            }),
          ),
        },
      };

      const configuredProvider = new IyzicoPaymentProvider(
        undefined,
        mockClient,
      );
      expect(configuredProvider.isConfigured()).toBe(true);

      const result = await configuredProvider.handleCallback({
        payload: { token: 'tok-valid' },
        headers: {},
      });

      expect(mockClient.checkoutForm.retrieve).toHaveBeenCalledWith(
        { locale: 'tr', token: 'tok-valid' },
        expect.any(Function),
      );
      expect(result).toMatchObject({
        status: 'SUCCESS',
        paymentStatus: 'SUCCESS',
        orderId: 'order-1',
        basketId: 'order-1',
        conversationId: 'order-1',
        transactionId: 'iyz-pay-1',
        paidPrice: 250.5,
        currency: 'TRY',
      });
    });
  });

  describe('processCallback (C1) & callback redirect/JSON response (D2)', () => {
    it('fails closed when provider is not configured', async () => {
      provider.isConfigured.mockReturnValue(false);

      await expect(
        service.processCallback('iyzico', { token: 'tok-1' }, {}),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(provider.handleCallback).not.toHaveBeenCalled();
    });

    it('verifies with provider using only token and atomically confirms PENDING order + updates payment', async () => {
      provider.handleCallback.mockResolvedValue({
        status: 'SUCCESS',
        paymentStatus: 'SUCCESS',
        orderId: 'order-1',
        basketId: 'order-1',
        conversationId: 'order-1',
        reference: 'tok-123',
        transactionId: 'iyz-tx-99',
        paidPrice: 299.9,
        currency: 'TRY',
      });
      prisma.order.findUnique.mockResolvedValue({
        id: 'order-1',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 299.9,
        paidAmount: 0,
      });
      tx.payment.findFirst.mockResolvedValue({
        id: 'pending-pay-1',
        orderId: 'order-1',
        status: PaymentStatus.PENDING,
      });

      const res = await service.processCallback(
        'iyzico',
        {
          token: 'tok-123',
          // İstemcinin sahte conversationId / status göndermesi dikkate alınmaz
          conversationId: 'forged-other-order',
          status: 'failure',
        },
        {},
      );

      expect(provider.handleCallback).toHaveBeenCalledWith({
        payload: {
          token: 'tok-123',
          conversationId: 'forged-other-order',
          status: 'failure',
        },
        headers: {},
      });
      expect(tx.order.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'order-1',
          status: OrderStatus.PENDING,
          paymentStatus: PaymentStatus.PENDING,
        },
        data: {
          status: OrderStatus.CONFIRMED,
          paymentStatus: PaymentStatus.COMPLETED,
          paidAmount: 299.9,
          reservationExpiresAt: null,
        },
      });
      expect(tx.payment.update).toHaveBeenCalledWith({
        where: { id: 'pending-pay-1' },
        data: expect.objectContaining({
          amount: 299.9,
          status: PaymentStatus.COMPLETED,
          reference: 'iyz-tx-99',
        }),
      });
      expect(res).toEqual({
        status: 'success',
        message: 'Ödeme başarılı',
        orderId: 'order-1',
      });
    });

    it('redirects 302 to storefront /odeme/sonuc for form-urlencoded browser callbacks and returns JSON when Accept is application/json', async () => {
      provider.handleCallback.mockResolvedValue({
        status: 'SUCCESS',
        paymentStatus: 'SUCCESS',
        orderId: 'order-1',
        basketId: 'order-1',
        conversationId: 'order-1',
        transactionId: 'iyz-tx-100',
        paidPrice: 120,
        currency: 'TRY',
      });
      prisma.order.findUnique.mockResolvedValue({
        id: 'order-1',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 120,
        paidAmount: 0,
      });

      const redirectRes = {
        redirect: jest.fn(),
        status: jest.fn().mockReturnThis(),
        json: jest.fn(),
      };
      await controller.handleCallback(
        { token: 'tok-browser' },
        {
          headers: { accept: 'text/html,application/xhtml+xml' },
        } as unknown as Request,
        redirectRes as unknown as Response,
      );

      expect(redirectRes.redirect).toHaveBeenCalledWith(
        HttpStatus.FOUND,
        expect.stringContaining(
          'https://peykermoda.com/odeme/sonuc?status=success&orderId=order-1',
        ),
      );
      expect(redirectRes.json).not.toHaveBeenCalled();

      const jsonRes = {
        redirect: jest.fn(),
        status: jest.fn().mockReturnThis(),
        json: jest.fn(),
      };
      await controller.handleCallback(
        { token: 'tok-json' },
        {
          headers: { accept: 'application/json' },
        } as unknown as Request,
        jsonRes as unknown as Response,
      );

      expect(jsonRes.status).toHaveBeenCalledWith(HttpStatus.OK);
      expect(jsonRes.json).toHaveBeenCalledWith({
        status: 'success',
        message: 'Ödeme başarılı',
        orderId: 'order-1',
      });
      expect(jsonRes.redirect).not.toHaveBeenCalled();
    });

    it('redirects 302 with status=failure on failed callback verification', async () => {
      provider.handleCallback.mockResolvedValue({
        status: 'FAILURE',
        paymentStatus: 'FAILURE',
        orderId: 'order-1',
        basketId: 'order-1',
        conversationId: 'order-1',
        transactionId: '',
        errorMessage: 'Yetersiz bakiye',
      });
      prisma.order.findUnique.mockResolvedValue({
        id: 'order-1',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 100,
        paidAmount: 0,
      });

      const redirectRes = {
        redirect: jest.fn(),
        status: jest.fn().mockReturnThis(),
        json: jest.fn(),
      };
      await controller.handleCallback(
        { token: 'tok-fail' },
        { headers: {} } as unknown as Request,
        redirectRes as unknown as Response,
      );

      expect(redirectRes.redirect).toHaveBeenCalledWith(
        HttpStatus.FOUND,
        expect.stringContaining(
          'https://peykermoda.com/odeme/sonuc?status=failure&orderId=order-1',
        ),
      );
    });

    it('is idempotent when order is already COMPLETED AND a COMPLETED payment with matching reference exists', async () => {
      provider.handleCallback.mockResolvedValue({
        status: 'SUCCESS',
        paymentStatus: 'SUCCESS',
        orderId: 'order-1',
        basketId: 'order-1',
        conversationId: 'order-1',
        reference: 'tok-dup',
        transactionId: 'iyz-tx-99',
        paidPrice: 150,
        currency: 'TRY',
      });
      prisma.order.findUnique.mockResolvedValue({
        id: 'order-1',
        status: OrderStatus.CONFIRMED,
        paymentStatus: PaymentStatus.COMPLETED,
        totalAmount: 150,
        paidAmount: 150,
      });
      tx.order.updateMany.mockResolvedValue({ count: 0 });
      prisma.payment.findFirst.mockResolvedValue({
        id: 'pay-existing-99',
        orderId: 'order-1',
        status: PaymentStatus.COMPLETED,
        reference: 'iyz-tx-99',
      });

      const res = await service.processCallback(
        'iyzico',
        { token: 'tok-dup' },
        {},
      );

      expect(res.status).toBe('success');
      expect(prisma.payment.findFirst).toHaveBeenCalledWith({
        where: {
          orderId: 'order-1',
          kind: PaymentKind.CHARGE,
          status: PaymentStatus.COMPLETED,
          reference: 'iyz-tx-99',
        },
      });
      expect(tx.payment.create).not.toHaveBeenCalled();
      expect(tx.payment.update).not.toHaveBeenCalled();
      expect(prisma.payment.create).not.toHaveBeenCalled();
    });

    it('Round 4 #2 - records manual refund needed when order is already COMPLETED by another method or different transactionId', async () => {
      provider.handleCallback.mockResolvedValue({
        status: 'SUCCESS',
        paymentStatus: 'SUCCESS',
        orderId: 'order-paid-other',
        basketId: 'order-paid-other',
        conversationId: 'order-paid-other',
        reference: 'tok-other',
        transactionId: 'iyz-tx-new',
        paidPrice: 150,
        currency: 'TRY',
      });
      prisma.order.findUnique.mockResolvedValue({
        id: 'order-paid-other',
        status: OrderStatus.CONFIRMED,
        paymentStatus: PaymentStatus.COMPLETED,
        totalAmount: 150,
        paidAmount: 150,
      });
      tx.order.updateMany.mockResolvedValue({ count: 0 });
      prisma.payment.findFirst.mockResolvedValue(null);

      const res = await service.processCallback(
        'iyzico',
        { token: 'tok-other' },
        {},
      );

      expect(res.status).toBe('failure');
      expect(res.message).toMatch(/manuel iade/i);
      expect(prisma.payment.findFirst).toHaveBeenCalledWith({
        where: {
          orderId: 'order-paid-other',
          kind: PaymentKind.CHARGE,
          status: PaymentStatus.COMPLETED,
          reference: 'iyz-tx-new',
        },
      });
      expect(prisma.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          orderId: 'order-paid-other',
          amount: 150,
          method: PaymentMethod.CREDIT_CARD,
          status: PaymentStatus.FAILED,
          reference: 'failed:iyz-tx-new',
          notes: expect.stringMatching(/MANUEL İADE GEREKLİ/i),
        }),
      });
    });

    it('rejects paidPrice mismatch in cents without changing or cancelling order and records FAILED payment', async () => {
      provider.handleCallback.mockResolvedValue({
        status: 'SUCCESS',
        paymentStatus: 'SUCCESS',
        orderId: 'order-1',
        basketId: 'order-1',
        conversationId: 'order-1',
        reference: 'tok-low',
        transactionId: 'iyz-tx-low',
        paidPrice: 1.0,
        currency: 'TRY',
      });
      prisma.order.findUnique.mockResolvedValue({
        id: 'order-1',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 250.0,
        paidAmount: 0,
      });

      const res = await service.processCallback(
        'iyzico',
        { token: 'tok-low' },
        {},
      );

      expect(res.status).toBe('failure');
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.order.update).not.toHaveBeenCalled();
      expect(prisma.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          orderId: 'order-1',
          status: PaymentStatus.FAILED,
          method: PaymentMethod.CREDIT_CARD,
          reference: 'failed:iyz-tx-low',
        }),
      });
    });

    it('rejects non-TRY currency without cancelling the order', async () => {
      provider.handleCallback.mockResolvedValue({
        status: 'SUCCESS',
        paymentStatus: 'SUCCESS',
        orderId: 'order-1',
        basketId: 'order-1',
        conversationId: 'order-1',
        reference: 'tok-usd',
        transactionId: 'iyz-tx-usd',
        paidPrice: 100,
        currency: 'USD',
      });
      prisma.order.findUnique.mockResolvedValue({
        id: 'order-1',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 100,
        paidAmount: 0,
      });

      const res = await service.processCallback(
        'iyzico',
        { token: 'tok-usd' },
        {},
      );

      expect(res.status).toBe('failure');
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.order.update).not.toHaveBeenCalled();
      expect(prisma.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          orderId: 'order-1',
          status: PaymentStatus.FAILED,
        }),
      });
    });

    it('rejects mismatched basketId vs conversationId and never cancels order', async () => {
      provider.handleCallback.mockResolvedValue({
        status: 'SUCCESS',
        paymentStatus: 'SUCCESS',
        orderId: 'order-1',
        basketId: 'order-1',
        conversationId: 'order-other',
        reference: 'tok-mis',
        transactionId: 'iyz-tx-mis',
        paidPrice: 100,
        currency: 'TRY',
      });
      prisma.order.findUnique.mockResolvedValue({
        id: 'order-1',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 100,
        paidAmount: 0,
      });

      const res = await service.processCallback(
        'iyzico',
        { token: 'tok-mis' },
        {},
      );

      expect(res.status).toBe('failure');
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.order.update).not.toHaveBeenCalled();
    });

    it('never cancels the order when provider reports FAILURE', async () => {
      provider.handleCallback.mockResolvedValue({
        reference: 'tok-fail',
        status: 'FAILURE',
        paymentStatus: 'FAILURE',
        orderId: 'order-1',
        basketId: 'order-1',
        conversationId: 'order-1',
        transactionId: '',
        errorMessage: 'Yetersiz bakiye',
      });
      prisma.order.findUnique.mockResolvedValue({
        id: 'order-1',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 100,
        paidAmount: 0,
      });

      const res = await service.processCallback(
        'iyzico',
        { token: 'tok-fail' },
        {},
      );

      expect(res.status).toBe('failure');
      expect(prisma.order.update).not.toHaveBeenCalled();
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          orderId: 'order-1',
          status: PaymentStatus.FAILED,
        }),
      });
    });

    it('DTO ValidationPipe rejects missing token in PaymentCallbackDto and cardInfo in InitializePaymentDto', async () => {
      const pipe = new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      });

      await expect(
        pipe.transform(
          { status: 'success', orderId: 'order-1' },
          { type: 'body', metatype: PaymentCallbackDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        pipe.transform(
          {
            orderId: '11111111-1111-4111-8111-111111111111',
            cardInfo: { cardNumber: '5526080000000006' },
          },
          { type: 'body', metatype: InitializePaymentDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('initializePayment Checkout Form, ownership & state checks (L5, D2)', () => {
    it('forbids another customer from initializing payment for someone else order', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'order-1',
        customerId: 'cust-owner',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 200,
        paidAmount: 0,
        items: [],
      });

      await expect(
        service.initializePayment('order-1', '127.0.0.1', {
          id: 'cust-attacker',
          email: 'attacker@example.com',
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(provider.initializePayment).not.toHaveBeenCalled();
    });

    it('allows owning customer to initialize Checkout Form, passes order buyer/address & callbackUrl, and returns { token, paymentPageUrl }', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'order-1',
        customerId: 'cust-owner',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 200,
        paidAmount: 0,
        reservationExpiresAt: new Date(Date.now() + 60 * 60_000),
        shippingAddress: {
          fullName: 'Ayşe Yılmaz',
          phone: '+905551234567',
          email: 'owner@example.com',
          address: 'Moda Cd. No:10',
          district: 'Kadıköy',
          city: 'Istanbul',
          postalCode: '34710',
        },
        customer: {
          id: 'cust-owner',
          firstName: 'Ayşe',
          lastName: 'Yılmaz',
          email: 'owner@example.com',
          phone: '+905551234567',
        },
        items: [],
      });

      const res = await service.initializePayment('order-1', '10.0.0.1', {
        id: 'cust-owner',
        email: 'owner@example.com',
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
      });

      expect(res).toEqual({
        token: 'iyz-cf-token-1',
        paymentPageUrl: 'https://sandbox-cpp.iyzipay.com?token=iyz-cf-token-1',
        presentation: {
          kind: 'redirect',
          url: 'https://sandbox-cpp.iyzipay.com?token=iyz-cf-token-1',
        },
      });
      expect(prisma.paymentAttempt.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          orderId: 'order-1',
          provider: 'iyzico',
          status: PaymentAttemptStatus.INITIALIZED,
          conversationId: expect.stringMatching(/^order-1:/),
          price: 200,
        }),
      });
      expect(prisma.paymentAttempt.update).toHaveBeenCalledWith({
        where: { id: expect.any(String) },
        data: expect.objectContaining({ token: 'iyz-cf-token-1' }),
      });
      expect(provider.initializePayment).toHaveBeenCalledWith(
        expect.objectContaining({
          orderId: 'order-1',
          conversationId: expect.stringMatching(/^order-1:/),
          price: 200,
          paidPrice: 200,
          currency: 'TRY',
          enabledInstallments: [1],
          callbackUrl: 'https://api.peykermoda.com/api/payments/callback',
          buyer: expect.objectContaining({
            id: 'cust-owner',
            name: 'Ayşe',
            surname: 'Yılmaz',
            email: 'owner@example.com',
            gsmNumber: '+905551234567',
            ip: '10.0.0.1',
            city: 'Istanbul',
          }),
          shippingAddress: expect.objectContaining({
            contactName: 'Ayşe Yılmaz',
            city: 'Istanbul',
            address: 'Moda Cd. No:10, Kadıköy',
          }),
        }),
      );
    });

    it('allows staff actor to initialize payment for PENDING unpaid order', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'order-1',
        customerId: 'cust-owner',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 200,
        paidAmount: 0,
        reservationExpiresAt: new Date(Date.now() + 60 * 60_000),
        customer: {
          id: 'cust-owner',
          firstName: 'Ayşe',
          lastName: 'Yılmaz',
          email: 'owner@example.com',
          phone: '05321234567',
        },
        items: [],
      });

      const res = await service.initializePayment('order-1', '10.0.0.2', {
        id: 'staff-1',
        email: 'staff@peyker.com',
        roleName: 'staff',
      });

      expect(res).toEqual({
        token: 'iyz-cf-token-1',
        paymentPageUrl: 'https://sandbox-cpp.iyzipay.com?token=iyz-cf-token-1',
        presentation: {
          kind: 'redirect',
          url: 'https://sandbox-cpp.iyzipay.com?token=iyz-cf-token-1',
        },
      });
    });

    it('rejects already paid or non-PENDING orders', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'order-1',
        customerId: 'cust-owner',
        status: OrderStatus.CONFIRMED,
        paymentStatus: PaymentStatus.COMPLETED,
        totalAmount: 200,
        paidAmount: 200,
        reservationExpiresAt: new Date(Date.now() + 60 * 60_000),
        items: [],
      });

      await expect(
        service.initializePayment('order-1', '127.0.0.1', {
          id: 'cust-owner',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('fails closed when provider checkoutFormInitialize returns FAILURE', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'order-1',
        customerId: 'cust-owner',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 200,
        paidAmount: 0,
        reservationExpiresAt: new Date(Date.now() + 60 * 60_000),
        customer: {
          id: 'cust-owner',
          firstName: 'Ayşe',
          lastName: 'Yılmaz',
          email: 'owner@example.com',
          phone: '05321234567',
        },
        items: [],
      });
      provider.initializePayment.mockResolvedValue({
        status: 'FAILURE',
        errorMessage: 'İyzico hata verdi',
      });

      await expect(
        service.initializePayment('order-1', '10.0.0.3', {
          id: 'cust-owner',
        }),
      ).rejects.toThrow('İyzico hata verdi');
      expect(prisma.paymentAttempt.update).toHaveBeenCalledWith({
        where: { id: expect.any(String) },
        data: expect.objectContaining({
          status: PaymentAttemptStatus.FAILED,
          errorMessage: 'İyzico hata verdi',
        }),
      });
    });

    it('allows payment-session actor only for matching guest order (password=null, googleId=null) and forbids mismatches or credentialed accounts (ÖD-Y6)', async () => {
      const guestOrder = {
        id: 'order-guest-1',
        customerId: 'cust-guest-1',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 200,
        paidAmount: 0,
        reservationExpiresAt: new Date(Date.now() + 60 * 60_000),
        shippingAddress: {
          fullName: 'Misafir Kullanıcı',
          phone: '+905551234567',
          email: 'guest@example.com',
          address: 'Moda Cd. No:10',
          district: 'Kadıköy',
          city: 'Istanbul',
        },
        customer: {
          id: 'cust-guest-1',
          firstName: 'Misafir',
          lastName: 'Kullanıcı',
          email: 'guest@example.com',
          phone: '+905551234567',
          password: null,
          googleId: null,
        },
        items: [],
      };

      prisma.order.findUnique.mockResolvedValueOnce(guestOrder);
      const res = await service.initializePayment('order-guest-1', '10.0.0.9', {
        kind: 'payment-session',
        orderId: 'order-guest-1',
      });
      expect(res).toEqual({
        token: 'iyz-cf-token-1',
        paymentPageUrl: 'https://sandbox-cpp.iyzipay.com?token=iyz-cf-token-1',
        presentation: {
          kind: 'redirect',
          url: 'https://sandbox-cpp.iyzipay.com?token=iyz-cf-token-1',
        },
      });

      // Mismatched orderId -> ForbiddenException
      provider.initializePayment.mockClear();
      prisma.order.findUnique.mockResolvedValueOnce(guestOrder);
      await expect(
        service.initializePayment('order-guest-1', '10.0.0.9', {
          kind: 'payment-session',
          orderId: 'order-other-2',
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(provider.initializePayment).not.toHaveBeenCalled();

      // Credentialed customer (password set) -> ForbiddenException
      prisma.order.findUnique.mockResolvedValueOnce({
        ...guestOrder,
        customer: {
          ...guestOrder.customer,
          password: '$2a$12$hashedpassword',
          googleId: null,
        },
      });
      await expect(
        service.initializePayment('order-guest-1', '10.0.0.9', {
          kind: 'payment-session',
          orderId: 'order-guest-1',
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);

      // Credentialed customer (googleId set) -> ForbiddenException
      prisma.order.findUnique.mockResolvedValueOnce({
        ...guestOrder,
        customer: {
          ...guestOrder.customer,
          password: null,
          googleId: 'google-sub-123',
        },
      });
      await expect(
        service.initializePayment('order-guest-1', '10.0.0.9', {
          kind: 'payment-session',
          orderId: 'order-guest-1',
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);

      // Missing customer row -> ForbiddenException
      prisma.order.findUnique.mockResolvedValueOnce({
        ...guestOrder,
        customer: null,
      });
      await expect(
        service.initializePayment('order-guest-1', '10.0.0.9', {
          kind: 'payment-session',
          orderId: 'order-guest-1',
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(provider.initializePayment).not.toHaveBeenCalled();
    });
  });

  describe('#3, #5, #8 - payment config, concurrent cancel refund guard & callback redirects', () => {
    it('GET /payments/config reports cardPaymentEnabled based on provider configuration', async () => {
      provider.isConfigured.mockReturnValue(true);
      await expect(controller.getConfig()).resolves.toEqual({
        cardPaymentEnabled: true,
      });

      provider.isConfigured.mockReturnValue(false);
      await expect(controller.getConfig()).resolves.toEqual({
        cardPaymentEnabled: false,
      });
    });

    it('env validation allows empty strings for API_PUBLIC_URL and defaults empty STOREFRONT_URL in development', () => {
      const validated = validateEnv({
        NODE_ENV: 'development',
        JWT_SECRET: 'a'.repeat(64),
        CUSTOMER_JWT_SECRET: 'b'.repeat(64),
        DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
        API_PUBLIC_URL: '',
        STOREFRONT_URL: '',
      });
      expect(validated.API_PUBLIC_URL).toBeUndefined();
      expect(validated.STOREFRONT_URL).toBe('http://localhost:3500');
    });

    it('#5 - cannot revive concurrently cancelled order; logs and records manual refund needed payment row', async () => {
      provider.handleCallback.mockResolvedValue({
        status: 'SUCCESS',
        paymentStatus: 'SUCCESS',
        orderId: 'order-race-1',
        basketId: 'order-race-1',
        conversationId: 'order-race-1',
        reference: 'tok-race',
        transactionId: 'iyz-tx-race',
        paidPrice: 250,
        currency: 'TRY',
      });
      // Pre-tx read sees PENDING, then concurrent cancel happens -> updateMany returns 0 -> re-read sees CANCELLED
      prisma.order.findUnique
        .mockResolvedValueOnce({
          id: 'order-race-1',
          status: OrderStatus.PENDING,
          paymentStatus: PaymentStatus.PENDING,
          totalAmount: 250,
          paidAmount: 0,
        })
        .mockResolvedValueOnce({
          id: 'order-race-1',
          status: OrderStatus.CANCELLED,
          paymentStatus: PaymentStatus.PENDING,
          totalAmount: 250,
          paidAmount: 0,
        });
      tx.order.updateMany.mockResolvedValue({ count: 0 });

      const res = await service.processCallback(
        'iyzico',
        { token: 'tok-race' },
        {},
      );

      expect(tx.order.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'order-race-1',
          status: OrderStatus.PENDING,
          paymentStatus: PaymentStatus.PENDING,
        },
        data: expect.any(Object),
      });
      expect(res.status).toBe('failure');
      expect(res.message).toMatch(/manuel iade/i);
      expect(prisma.order.update).not.toHaveBeenCalled();
      expect(tx.payment.update).not.toHaveBeenCalled();
      expect(tx.payment.create).not.toHaveBeenCalled();
      expect(prisma.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          orderId: 'order-race-1',
          amount: 250,
          method: PaymentMethod.CREDIT_CARD,
          status: PaymentStatus.FAILED,
          reference: 'failed:iyz-tx-race',
          notes: expect.stringMatching(/MANUEL İADE GEREKLİ/i),
        }),
      });
    });

    it('#5 - records manual refund needed payment row when order is already CANCELLED before tx', async () => {
      provider.handleCallback.mockResolvedValue({
        status: 'SUCCESS',
        paymentStatus: 'SUCCESS',
        orderId: 'order-can-1',
        basketId: 'order-can-1',
        conversationId: 'order-can-1',
        reference: 'tok-can',
        transactionId: 'iyz-tx-can',
        paidPrice: 180,
        currency: 'TRY',
      });
      prisma.order.findUnique.mockResolvedValue({
        id: 'order-can-1',
        status: OrderStatus.CANCELLED,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 180,
        paidAmount: 0,
      });

      const res = await service.processCallback(
        'iyzico',
        { token: 'tok-can' },
        {},
      );

      expect(res.status).toBe('failure');
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          orderId: 'order-can-1',
          amount: 180,
          status: PaymentStatus.FAILED,
          reference: 'failed:iyz-tx-can',
          notes: expect.stringMatching(/MANUEL İADE GEREKLİ/i),
        }),
      });
    });

    it('D5 - replay on CANCELLED order hits @@unique([orderId, reference]) P2002 and handles idempotently without check-then-create', async () => {
      provider.handleCallback.mockResolvedValue({
        status: 'SUCCESS',
        paymentStatus: 'SUCCESS',
        orderId: 'order-can-replay',
        basketId: 'order-can-replay',
        conversationId: 'order-can-replay',
        reference: 'tok-can-replay',
        transactionId: 'iyz-tx-can-replay',
        paidPrice: 180,
        currency: 'TRY',
      });
      prisma.order.findUnique.mockResolvedValue({
        id: 'order-can-replay',
        status: OrderStatus.CANCELLED,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 180,
        paidAmount: 0,
      });
      prisma.payment.create.mockRejectedValueOnce({ code: 'P2002' });

      const res = await service.processCallback(
        'iyzico',
        { token: 'tok-can-replay' },
        {},
      );

      expect(res.status).toBe('failure');
      expect(res.message).toMatch(/manuel iade/i);
      expect(res.orderId).toBe('order-can-replay');
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          orderId: 'order-can-replay',
          reference: 'failed:iyz-tx-can-replay',
          status: PaymentStatus.FAILED,
        }),
      });
    });

    it('D5 - replay on REFUNDED order hits @@unique([orderId, reference]) P2002 idempotently', async () => {
      provider.handleCallback.mockResolvedValue({
        status: 'SUCCESS',
        paymentStatus: 'SUCCESS',
        orderId: 'order-ref-replay',
        basketId: 'order-ref-replay',
        conversationId: 'order-ref-replay',
        reference: 'tok-ref-replay',
        transactionId: 'iyz-tx-ref-replay',
        paidPrice: 220,
        currency: 'TRY',
      });
      prisma.order.findUnique.mockResolvedValue({
        id: 'order-ref-replay',
        status: OrderStatus.CONFIRMED,
        paymentStatus: PaymentStatus.REFUNDED,
        totalAmount: 220,
        paidAmount: 0,
      });
      prisma.payment.create.mockRejectedValueOnce({ code: 'P2002' });

      const res = await service.processCallback(
        'iyzico',
        { token: 'tok-ref-replay' },
        {},
      );

      expect(res.status).toBe('failure');
      expect(res.message).toMatch(/manuel iade/i);
      expect(res.orderId).toBe('order-ref-replay');
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.payment.create).toHaveBeenCalledTimes(1);
    });

    it('D5 - replay after concurrent race (!txResult.updated) relies on @@unique([orderId, reference]) P2002', async () => {
      provider.handleCallback.mockResolvedValue({
        status: 'SUCCESS',
        paymentStatus: 'SUCCESS',
        orderId: 'order-race-replay',
        basketId: 'order-race-replay',
        conversationId: 'order-race-replay',
        reference: 'tok-race-replay',
        transactionId: 'iyz-tx-race-replay',
        paidPrice: 250,
        currency: 'TRY',
      });
      prisma.order.findUnique
        .mockResolvedValueOnce({
          id: 'order-race-replay',
          status: OrderStatus.PENDING,
          paymentStatus: PaymentStatus.PENDING,
          totalAmount: 250,
          paidAmount: 0,
        })
        .mockResolvedValueOnce({
          id: 'order-race-replay',
          status: OrderStatus.CANCELLED,
          paymentStatus: PaymentStatus.PENDING,
          totalAmount: 250,
          paidAmount: 0,
        });
      tx.order.updateMany.mockResolvedValue({ count: 0 });
      prisma.payment.create.mockRejectedValueOnce({ code: 'P2002' });

      const res = await service.processCallback(
        'iyzico',
        { token: 'tok-race-replay' },
        {},
      );

      expect(res.status).toBe('failure');
      expect(res.message).toMatch(/manuel iade/i);
      expect(prisma.payment.create).toHaveBeenCalledTimes(1);
    });

    it('#8 - browser callback redirects 302 on missing token and unconfigured provider; JSON Accept gets JSON error', async () => {
      // Missing token -> browser gets 302 redirect
      // (token doğrulaması artık sağlayıcı tarafından yapılır: invalidRequest -> 400)
      provider.handleCallback.mockResolvedValue({
        status: 'FAILURE',
        invalidRequest: true,
        orderId: '',
        transactionId: '',
        errorMessage: 'Ödeme doğrulama tokenı zorunludur',
      });
      const browserRes1 = {
        redirect: jest.fn(),
        status: jest.fn().mockReturnThis(),
        json: jest.fn(),
      };
      await controller.handleCallback(
        {},
        { headers: { accept: 'text/html' } } as unknown as Request,
        browserRes1 as unknown as Response,
      );
      expect(browserRes1.redirect).toHaveBeenCalledWith(
        HttpStatus.FOUND,
        expect.stringContaining(
          'https://peykermoda.com/odeme/sonuc?status=failure&message=',
        ),
      );
      expect(browserRes1.json).not.toHaveBeenCalled();

      // Missing token -> JSON gets 400 JSON
      const jsonRes1 = {
        redirect: jest.fn(),
        status: jest.fn().mockReturnThis(),
        json: jest.fn(),
      };
      await controller.handleCallback(
        {},
        { headers: { accept: 'application/json' } } as unknown as Request,
        jsonRes1 as unknown as Response,
      );
      expect(jsonRes1.status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
      expect(jsonRes1.json).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'failure' }),
      );

      // Provider not configured -> browser gets 302 redirect
      provider.isConfigured.mockReturnValue(false);
      const browserRes2 = {
        redirect: jest.fn(),
        status: jest.fn().mockReturnThis(),
        json: jest.fn(),
      };
      await controller.handleCallback(
        { token: 'tok-unconf' },
        { headers: { accept: 'text/html' } } as unknown as Request,
        browserRes2 as unknown as Response,
      );
      expect(browserRes2.redirect).toHaveBeenCalledWith(
        HttpStatus.FOUND,
        expect.stringContaining(
          'https://peykermoda.com/odeme/sonuc?status=failure&message=',
        ),
      );

      // Provider not configured -> JSON gets 503 JSON
      const jsonRes2 = {
        redirect: jest.fn(),
        status: jest.fn().mockReturnThis(),
        json: jest.fn(),
      };
      await controller.handleCallback(
        { token: 'tok-unconf' },
        { headers: { accept: 'application/json' } } as unknown as Request,
        jsonRes2 as unknown as Response,
      );
      expect(jsonRes2.status).toHaveBeenCalledWith(
        HttpStatus.SERVICE_UNAVAILABLE,
      );
      expect(jsonRes2.json).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'failure' }),
      );
    });

    it('#8 - PaymentCallbackExceptionFilter redirects ValidationPipe 400 for browser and returns JSON for Accept: application/json', () => {
      const filter = new PaymentCallbackExceptionFilter(service);
      const validationError = new BadRequestException([
        'Ödeme doğrulama tokenı zorunludur',
      ]);

      const browserRes = {
        redirect: jest.fn(),
        status: jest.fn().mockReturnThis(),
        json: jest.fn(),
      };
      const browserHost = {
        switchToHttp: () => ({
          getRequest: () => ({ headers: { accept: 'text/html' } }),
          getResponse: () => browserRes,
        }),
      } as any;

      filter.catch(validationError, browserHost);
      expect(browserRes.redirect).toHaveBeenCalledWith(
        HttpStatus.FOUND,
        expect.stringContaining(
          'https://peykermoda.com/odeme/sonuc?status=failure&message=',
        ),
      );

      const jsonRes = {
        redirect: jest.fn(),
        status: jest.fn().mockReturnThis(),
        json: jest.fn(),
      };
      const jsonHost = {
        switchToHttp: () => ({
          getRequest: () => ({ headers: { accept: 'application/json' } }),
          getResponse: () => jsonRes,
        }),
      } as any;

      filter.catch(validationError, jsonHost);
      expect(jsonRes.status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
      expect(jsonRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'failure',
          statusCode: HttpStatus.BAD_REQUEST,
          message: 'Ödeme doğrulama tokenı zorunludur',
        }),
      );
    });
  });

  describe('F1a - Production card payment core (installments, fraud, auto-reversal, pending, webhook, reconcile, signatures)', () => {
    it('accepts installment payment when paidPrice > price and price matches order.totalAmount', async () => {
      const attempt = {
        id: 'att-inst-1',
        orderId: 'order-inst-1',
        provider: 'iyzico',
        token: 'tok-inst-1',
        conversationId: 'order-inst-1:att-inst-1',
        status: PaymentAttemptStatus.INITIALIZED,
        price: 1000,
        currency: 'TRY',
        expiresAt: new Date(Date.now() + 20 * 60_000),
      };
      prisma.paymentAttempt.findUnique.mockResolvedValue(attempt);
      prisma.order.findUnique.mockResolvedValue({
        id: 'order-inst-1',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 1000,
        paidAmount: 0,
      });
      provider.handleCallback.mockResolvedValue({
        status: 'SUCCESS',
        paymentStatus: 'SUCCESS',
        orderId: 'order-inst-1',
        basketId: 'order-inst-1',
        conversationId: 'order-inst-1:att-inst-1',
        reference: 'tok-inst-1',
        transactionId: 'iyz-pay-inst-1',
        price: 1000,
        paidPrice: 1085.5,
        installment: 6,
        fraudStatus: 1,
        currency: 'TRY',
        itemTransactions: [
          {
            itemId: 'item-1',
            paymentTransactionId: 'ptx-1',
            price: 1000,
          },
        ],
      });

      const res = await service.processCallback(
        'iyzico',
        { token: 'tok-inst-1' },
        {},
      );

      expect(res).toEqual({
        status: 'success',
        message: 'Ödeme başarılı',
        orderId: 'order-inst-1',
      });
      expect(tx.order.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: OrderStatus.CONFIRMED,
            paymentStatus: PaymentStatus.COMPLETED,
            paidAmount: 1000,
          }),
        }),
      );
      expect(tx.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          orderId: 'order-inst-1',
          amount: 1000,
          paidPrice: 1085.5,
          installment: 6,
          provider: 'iyzico',
          providerPaymentId: 'iyz-pay-inst-1',
          attemptId: 'att-inst-1',
          status: PaymentStatus.COMPLETED,
          notes: 'iyzico ödemesi doğrulandı',
        }),
      });
      expect(tx.paymentAttempt.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'att-inst-1',
          status: {
            in: [
              PaymentAttemptStatus.INITIALIZED,
              PaymentAttemptStatus.FAILED,
              PaymentAttemptStatus.EXPIRED,
            ],
          },
        },
        data: expect.objectContaining({
          status: PaymentAttemptStatus.SUCCEEDED,
          paidPrice: 1085.5,
          installment: 6,
          providerPaymentId: 'iyz-pay-inst-1',
          fraudStatus: 1,
        }),
      });
    });

    it('rejects fraudStatus === -1 and automatically cancels payment at provider', async () => {
      const attempt = {
        id: 'att-fraud-1',
        orderId: 'order-fraud-1',
        provider: 'iyzico',
        token: 'tok-fraud-1',
        conversationId: 'order-fraud-1:att-fraud-1',
        status: PaymentAttemptStatus.INITIALIZED,
        price: 500,
        currency: 'TRY',
        expiresAt: new Date(Date.now() + 20 * 60_000),
      };
      prisma.paymentAttempt.findUnique.mockResolvedValue(attempt);
      prisma.order.findUnique.mockResolvedValue({
        id: 'order-fraud-1',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 500,
        paidAmount: 0,
      });
      provider.handleCallback.mockResolvedValue({
        status: 'SUCCESS',
        paymentStatus: 'SUCCESS',
        orderId: 'order-fraud-1',
        basketId: 'order-fraud-1',
        conversationId: 'order-fraud-1:att-fraud-1',
        reference: 'tok-fraud-1',
        transactionId: 'iyz-pay-fraud-1',
        price: 500,
        paidPrice: 500,
        fraudStatus: -1,
        currency: 'TRY',
      });
      provider.cancelPayment.mockResolvedValue({
        status: 'SUCCESS',
        providerRefId: 'iyz-cancel-fraud-1',
      });

      const res = await service.processCallback(
        'iyzico',
        { token: 'tok-fraud-1' },
        {},
      );

      expect(res.status).toBe('failure');
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(provider.cancelPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          paymentId: 'iyz-pay-fraud-1',
          conversationId: 'order-fraud-1:att-fraud-1:cancel',
        }),
      );
      expect(prisma.paymentAttempt.update).toHaveBeenCalledWith({
        where: { id: 'att-fraud-1' },
        data: { status: PaymentAttemptStatus.CANCELLED },
      });
    });

    it('accepts fraudStatus === 0 as CONFIRMED/COMPLETED with fraud review notes and warning log', async () => {
      const warnSpy = jest
        .spyOn((service as any).logger, 'warn')
        .mockImplementation();

      prisma.order.findUnique.mockResolvedValue({
        id: 'order-fraud-0',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 300,
        paidAmount: 0,
        notes: 'Müşteri notu',
      });
      provider.handleCallback.mockResolvedValue({
        status: 'SUCCESS',
        paymentStatus: 'SUCCESS',
        orderId: 'order-fraud-0',
        basketId: 'order-fraud-0',
        conversationId: 'order-fraud-0',
        reference: 'tok-fraud-0',
        transactionId: 'iyz-pay-fraud-0',
        price: 300,
        paidPrice: 300,
        fraudStatus: 0,
        currency: 'TRY',
      });

      const res = await service.processCallback(
        'iyzico',
        { token: 'tok-fraud-0' },
        {},
      );

      expect(res.status).toBe('success');
      expect(tx.order.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: OrderStatus.CONFIRMED,
            paymentStatus: PaymentStatus.COMPLETED,
            notes: expect.stringContaining('iyzico fraud incelemesinde'),
          }),
        }),
      );
      expect(tx.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          notes: expect.stringContaining('iyzico fraud incelemesinde'),
        }),
      });
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('fraudStatus=0'),
      );
      warnSpy.mockRestore();
    });

    it('payment on CANCELLED order tries cancelPayment first, falls back to itemTransactions refundPayment, then REFUND_REQUIRED, and is idempotent per attempt', async () => {
      const baseAttempt = {
        id: 'att-can-1',
        orderId: 'order-can-auto',
        provider: 'iyzico',
        token: 'tok-can-auto',
        conversationId: 'order-can-auto:att-can-1',
        status: PaymentAttemptStatus.INITIALIZED,
        price: 200,
        currency: 'TRY',
        expiresAt: new Date(Date.now() + 20 * 60_000),
      };
      const baseVerification = {
        status: 'SUCCESS' as const,
        paymentStatus: 'SUCCESS',
        orderId: 'order-can-auto',
        basketId: 'order-can-auto',
        conversationId: 'order-can-auto:att-can-1',
        reference: 'tok-can-auto',
        transactionId: 'iyz-pay-can-auto',
        price: 200,
        paidPrice: 200,
        currency: 'TRY',
        itemTransactions: [
          { itemId: 'i1', paymentTransactionId: 'ptx-1', price: 120 },
          { itemId: 'i2', paymentTransactionId: 'ptx-2', price: 80 },
        ],
      };

      prisma.order.findUnique.mockResolvedValue({
        id: 'order-can-auto',
        status: OrderStatus.CANCELLED,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 200,
        paidAmount: 0,
      });

      // 1) cancelPayment succeeds -> attempt CANCELLED, refundPayment not called
      prisma.paymentAttempt.findUnique.mockResolvedValueOnce(baseAttempt);
      provider.handleCallback.mockResolvedValueOnce(baseVerification);
      provider.cancelPayment.mockResolvedValueOnce({
        status: 'SUCCESS',
        providerRefId: 'cancel-ref-1',
      });

      const resCancel = await service.processCallback(
        'iyzico',
        { token: 'tok-can-auto' },
        {},
      );
      expect(resCancel.status).toBe('failure');
      expect(provider.cancelPayment).toHaveBeenCalledTimes(1);
      expect(provider.refundPayment).not.toHaveBeenCalled();
      expect(prisma.paymentAttempt.update).toHaveBeenCalledWith({
        where: { id: 'att-can-1' },
        data: { status: PaymentAttemptStatus.CANCELLED },
      });

      // 2) cancelPayment fails -> refunds each itemTransaction -> attempt REFUNDED
      provider.cancelPayment.mockClear();
      provider.refundPayment.mockClear();
      prisma.paymentAttempt.update.mockClear();
      prisma.paymentAttempt.findUnique.mockResolvedValueOnce(baseAttempt);
      provider.handleCallback.mockResolvedValueOnce(baseVerification);
      provider.cancelPayment.mockResolvedValueOnce({
        status: 'FAILURE',
        errorMessage: 'Gün sonu geçti',
      });
      provider.refundPayment
        .mockResolvedValueOnce({ status: 'SUCCESS', providerRefId: 'ref-1' })
        .mockResolvedValueOnce({ status: 'SUCCESS', providerRefId: 'ref-2' });

      const resRefund = await service.processCallback(
        'iyzico',
        { token: 'tok-can-auto' },
        {},
      );
      expect(resRefund.status).toBe('failure');
      expect(provider.cancelPayment).toHaveBeenCalledTimes(1);
      expect(provider.refundPayment).toHaveBeenCalledTimes(2);
      expect(provider.refundPayment).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          paymentTransactionId: 'ptx-1',
          amount: 120,
        }),
      );
      expect(provider.refundPayment).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          paymentTransactionId: 'ptx-2',
          amount: 80,
        }),
      );
      expect(prisma.paymentAttempt.update).toHaveBeenCalledWith({
        where: { id: 'att-can-1' },
        data: expect.objectContaining({
          status: PaymentAttemptStatus.REFUNDED,
          refundedTransactionIds: ['ptx-1', 'ptx-2'],
        }),
      });

      // 3) Both cancelPayment and refundPayment fail -> REFUND_REQUIRED + MANUEL İADE GEREKLİ
      provider.cancelPayment.mockClear();
      provider.refundPayment.mockClear();
      prisma.payment.create.mockClear();
      prisma.paymentAttempt.findUnique.mockResolvedValueOnce(baseAttempt);
      provider.handleCallback.mockResolvedValueOnce(baseVerification);
      provider.cancelPayment.mockResolvedValueOnce({
        status: 'FAILURE',
        errorMessage: 'İptal başarısız',
      });
      provider.refundPayment.mockResolvedValueOnce({
        status: 'FAILURE',
        errorMessage: 'İade başarısız',
      });

      const resManual = await service.processCallback(
        'iyzico',
        { token: 'tok-can-auto' },
        {},
      );
      expect(resManual.status).toBe('failure');
      expect(resManual.message).toMatch(/manuel iade/i);
      expect(prisma.paymentAttempt.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: 'att-can-1',
            status: {
              in: [
                PaymentAttemptStatus.INITIALIZED,
                PaymentAttemptStatus.FAILED,
                PaymentAttemptStatus.EXPIRED,
              ],
            },
          },
          data: expect.objectContaining({
            status: PaymentAttemptStatus.REFUND_REQUIRED,
          }),
        }),
      );
      expect(prisma.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          notes: expect.stringMatching(/MANUEL İADE GEREKLİ/),
        }),
      });

      // 4) Idempotency: attempt already REFUND_REQUIRED -> no second cancel/refund attempt
      provider.cancelPayment.mockClear();
      provider.refundPayment.mockClear();
      prisma.paymentAttempt.findUnique.mockResolvedValueOnce({
        ...baseAttempt,
        status: PaymentAttemptStatus.REFUND_REQUIRED,
      });
      provider.handleCallback.mockResolvedValueOnce(baseVerification);

      await service.processCallback('iyzico', { token: 'tok-can-auto' }, {});
      expect(provider.cancelPayment).not.toHaveBeenCalled();
      expect(provider.refundPayment).not.toHaveBeenCalled();
    });

    it('makes no DB changes when provider returns pending: true and callback redirects with status=pending', async () => {
      provider.handleCallback.mockResolvedValue({
        status: 'FAILURE',
        pending: true,
        orderId: 'order-pend-1',
        transactionId: '',
        errorMessage: 'Zaman aşımı',
      });

      const redirectRes = {
        redirect: jest.fn(),
        status: jest.fn().mockReturnThis(),
        json: jest.fn(),
      };

      await controller.handleCallback(
        { token: 'tok-pend-1' },
        { headers: { accept: 'text/html' } } as unknown as Request,
        redirectRes as unknown as Response,
      );

      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.order.update).not.toHaveBeenCalled();
      expect(prisma.payment.create).not.toHaveBeenCalled();
      expect(prisma.paymentAttempt.update).not.toHaveBeenCalled();
      expect(redirectRes.redirect).toHaveBeenCalledWith(
        HttpStatus.FOUND,
        expect.stringContaining(
          'https://peykermoda.com/odeme/sonuc?status=pending&orderId=order-pend-1',
        ),
      );
    });

    it('webhook returns 401 on invalid signature and verifies via queryPayment on valid signature (never trusting body status)', async () => {
      provider.verifyWebhookSignature.mockReturnValueOnce(false);

      await expect(
        webhookController.handleIyzicoWebhook(
          { 'x-iyz-signature-v3': 'bad-sig' },
          { token: 'tok-wh-1', status: 'SUCCESS' },
        ),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(provider.queryPayment).not.toHaveBeenCalled();

      // Valid signature -> queries provider even if body says FAILURE or includes unknown fields
      provider.verifyWebhookSignature.mockReturnValueOnce(true);
      provider.queryPayment.mockResolvedValueOnce({
        status: 'SUCCESS',
        paymentStatus: 'SUCCESS',
        orderId: 'order-wh-1',
        basketId: 'order-wh-1',
        conversationId: 'order-wh-1:att-wh-1',
        transactionId: 'iyz-pay-wh-1',
        price: 150,
        paidPrice: 150,
        currency: 'TRY',
      });
      prisma.order.findUnique.mockResolvedValueOnce({
        id: 'order-wh-1',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 150,
        paidAmount: 0,
      });

      const whRes = await webhookController.handleIyzicoWebhook(
        { 'x-iyz-signature-v3': 'valid-sig' },
        {
          token: 'tok-wh-1',
          paymentConversationId: 'order-wh-1:att-wh-1',
          status: 'FAILURE',
          unknownExtraField: 'allowed',
        },
      );

      expect(whRes).toEqual({ received: true });
      expect(provider.queryPayment).toHaveBeenCalledWith({
        reference: 'tok-wh-1',
        conversationId: 'order-wh-1:att-wh-1',
      });
      expect(tx.order.updateMany).toHaveBeenCalled();

      // Internal processing error after valid signature still returns 200 { received: true }
      provider.verifyWebhookSignature.mockReturnValueOnce(true);
      provider.queryPayment.mockRejectedValueOnce(new Error('Network boom'));

      await expect(
        webhookController.handleIyzicoWebhook(
          { 'x-iyz-signature-v3': 'valid-sig' },
          { token: 'tok-wh-err' },
        ),
      ).resolves.toEqual({ received: true });
    });

    it('reconcileOpenAttempts confirms order when queryPayment returns SUCCESS and marks EXPIRED on FAILURE', async () => {
      const openAttemptSuccess = {
        id: 'att-rec-1',
        orderId: 'order-rec-1',
        provider: 'iyzico',
        token: 'tok-rec-1',
        conversationId: 'order-rec-1:att-rec-1',
        status: PaymentAttemptStatus.INITIALIZED,
        price: 400,
        currency: 'TRY',
        expiresAt: new Date(Date.now() - 60_000),
      };
      const openAttemptExpired = {
        id: 'att-rec-2',
        orderId: 'order-rec-2',
        provider: 'iyzico',
        token: 'tok-rec-2',
        conversationId: 'order-rec-2:att-rec-2',
        status: PaymentAttemptStatus.INITIALIZED,
        price: 250,
        currency: 'TRY',
        expiresAt: new Date(Date.now() - 60_000),
      };

      prisma.paymentAttempt.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([openAttemptSuccess, openAttemptExpired]);
      provider.queryPayment
        .mockResolvedValueOnce({
          status: 'SUCCESS',
          paymentStatus: 'SUCCESS',
          orderId: 'order-rec-1',
          basketId: 'order-rec-1',
          conversationId: 'order-rec-1:att-rec-1',
          transactionId: 'iyz-pay-rec-1',
          price: 400,
          paidPrice: 400,
          currency: 'TRY',
        })
        .mockResolvedValueOnce({
          status: 'FAILURE',
          paymentStatus: 'FAILURE',
          orderId: 'order-rec-2',
          basketId: 'order-rec-2',
          conversationId: 'order-rec-2:att-rec-2',
          transactionId: '',
          errorMessage: 'Ödeme bulunamadı',
        });

      prisma.order.findUnique
        .mockResolvedValueOnce({
          id: 'order-rec-1',
          status: OrderStatus.PENDING,
          paymentStatus: PaymentStatus.PENDING,
          totalAmount: 400,
          paidAmount: 0,
        })
        .mockResolvedValueOnce({
          id: 'order-rec-2',
          status: OrderStatus.PENDING,
          paymentStatus: PaymentStatus.PENDING,
          totalAmount: 250,
          paidAmount: 0,
        });

      const summary = await service.reconcileOpenAttempts();

      expect(summary).toEqual({
        scanned: 2,
        confirmed: 1,
        failed: 1,
        pending: 0,
        lateChargesReversed: 0,
      });
      expect(tx.order.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ id: 'order-rec-1' }),
          data: expect.objectContaining({
            status: OrderStatus.CONFIRMED,
            paymentStatus: PaymentStatus.COMPLETED,
          }),
        }),
      );
      expect(prisma.paymentAttempt.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: 'att-rec-2',
            status: PaymentAttemptStatus.INITIALIZED,
          },
          data: expect.objectContaining({
            status: PaymentAttemptStatus.EXPIRED,
          }),
        }),
      );
    });

    it('initializePayment rejects expired or <5min reservation with 409 ConflictException and extends short valid reservation to now+35m', async () => {
      // Null reservationExpiresAt -> 409
      prisma.order.findUnique.mockResolvedValueOnce({
        id: 'order-exp-null',
        customerId: 'cust-1',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 100,
        paidAmount: 0,
        reservationExpiresAt: null,
        items: [],
      });
      await expect(
        service.initializePayment('order-exp-null', '127.0.0.1', {
          id: 'cust-1',
        }),
      ).rejects.toThrow(
        new ConflictException('Sipariş rezervasyon süresi doldu'),
      );

      // Reservation expiring in 3 minutes (<= 5 min) -> 409
      prisma.order.findUnique.mockResolvedValueOnce({
        id: 'order-exp-soon',
        customerId: 'cust-1',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 100,
        paidAmount: 0,
        reservationExpiresAt: new Date(Date.now() + 3 * 60_000),
        items: [],
      });
      await expect(
        service.initializePayment('order-exp-soon', '127.0.0.1', {
          id: 'cust-1',
        }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(provider.initializePayment).not.toHaveBeenCalled();

      // Reservation expiring in 10 minutes -> extended to now + 35 minutes
      const tenMinLater = new Date(Date.now() + 10 * 60_000);
      prisma.order.findUnique.mockResolvedValueOnce({
        id: 'order-extend',
        customerId: 'cust-1',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 100,
        paidAmount: 0,
        reservationExpiresAt: tenMinLater,
        customer: {
          id: 'cust-1',
          firstName: 'Ayşe',
          lastName: 'Yılmaz',
          email: 'cust1@example.com',
          phone: '05321234567',
        },
        items: [],
      });

      await service.initializePayment('order-extend', '10.0.0.5', {
        id: 'cust-1',
      });

      expect(prisma.order.update).toHaveBeenCalledWith({
        where: { id: 'order-extend' },
        data: { reservationExpiresAt: expect.any(Date) },
      });
      const extendedDate: Date =
        prisma.order.update.mock.calls[0][0].data.reservationExpiresAt;
      expect(extendedDate.getTime()).toBeGreaterThan(
        tenMinLater.getTime() + 20 * 60_000,
      );
    });

    it('IyzicoPaymentProvider computes known HMAC-SHA256 retrieve & webhook signatures, verifies them, and returns pending:true on retrieve timeout', async () => {
      // Price formatting rules (K1: integer values do NOT get ".0")
      expect(formatIyzicoPrice(100)).toBe('100');
      expect(formatIyzicoPrice('100.00')).toBe('100');
      expect(formatIyzicoPrice('10.50')).toBe('10.5');
      expect(formatIyzicoPrice(250.55)).toBe('250.55');

      const secret = 'test-secret-key-123';
      const expectedRetrieveSig = crypto
        .createHmac('sha256', secret)
        .update('SUCCESS:pay-99:TRY:ord-1:ord-1:att-1:108.5:100:tok-sig-1')
        .digest('hex');

      expect(
        computeIyzicoRetrieveSignature(secret, {
          paymentStatus: 'SUCCESS',
          paymentId: 'pay-99',
          currency: 'TRY',
          basketId: 'ord-1',
          conversationId: 'ord-1:att-1',
          paidPrice: '108.50',
          price: '100.00',
          token: 'tok-sig-1',
        }),
      ).toBe(expectedRetrieveSig);

      const expectedWebhookSig = crypto
        .createHmac('sha256', secret)
        .update(`${secret}CHECKOUTFORM_AUTHpay-99tok-sig-1ord-1:att-1SUCCESS`)
        .digest('hex');

      expect(
        computeIyzicoWebhookSignature(secret, {
          iyziEventType: 'CHECKOUTFORM_AUTH',
          iyziPaymentId: 'pay-99',
          token: 'tok-sig-1',
          paymentConversationId: 'ord-1:att-1',
          status: 'SUCCESS',
        }),
      ).toBe(expectedWebhookSig);

      const retrieveMock = jest.fn();
      const mockClient = {
        checkoutForm: { retrieve: retrieveMock },
        cancel: { create: jest.fn() },
        refund: { create: jest.fn() },
      };
      const iyzProvider = new IyzicoPaymentProvider(
        { secretKey: secret, timeoutMs: 30 },
        mockClient,
      );

      // Valid response signature -> SUCCESS + cardToken/cardUserKey stripped from rawResponse
      retrieveMock.mockImplementationOnce((_req, cb) =>
        cb(null, {
          status: 'success',
          paymentStatus: 'SUCCESS',
          paymentId: 'pay-99',
          currency: 'TRY',
          basketId: 'ord-1',
          conversationId: 'ord-1:att-1',
          price: '100.00',
          paidPrice: '108.50',
          installment: 3,
          fraudStatus: 1,
          token: 'tok-sig-1',
          signature: expectedRetrieveSig,
          cardToken: 'secret-card-token',
          cardUserKey: 'secret-user-key',
          binNumber: '552608',
          lastFourDigits: '0006',
          itemTransactions: [
            {
              itemId: 'item-1',
              paymentTransactionId: 'ptx-99',
              price: '100.00',
            },
          ],
        }),
      );

      const okRes = await iyzProvider.handleCallback({
        payload: { token: 'tok-sig-1' },
        headers: {},
      });
      expect(okRes.status).toBe('SUCCESS');
      expect(okRes.price).toBe(100);
      expect(okRes.paidPrice).toBe(108.5);
      expect(okRes.installment).toBe(3);
      expect(okRes.fraudStatus).toBe(1);
      expect(okRes.itemTransactions).toEqual([
        { itemId: 'item-1', paymentTransactionId: 'ptx-99', price: 100 },
      ]);
      expect(
        (okRes.rawResponse as Record<string, unknown>).cardToken,
      ).toBeUndefined();
      expect(
        (okRes.rawResponse as Record<string, unknown>).cardUserKey,
      ).toBeUndefined();
      expect((okRes.rawResponse as Record<string, unknown>).binNumber).toBe(
        '552608',
      );

      // Invalid response signature when paymentStatus === 'SUCCESS' -> pending: true + error log (K1 safety net)
      const providerErrorSpy = jest
        .spyOn((iyzProvider as any).logger, 'error')
        .mockImplementation();
      retrieveMock.mockImplementationOnce((_req, cb) =>
        cb(null, {
          status: 'success',
          paymentStatus: 'SUCCESS',
          paymentId: 'pay-99',
          currency: 'TRY',
          basketId: 'ord-1',
          conversationId: 'ord-1:att-1',
          price: '100.00',
          paidPrice: '108.50',
          token: 'tok-sig-1',
          signature: '0'.repeat(64),
        }),
      );
      const badSigRes = await iyzProvider.handleCallback({
        payload: { token: 'tok-sig-1' },
        headers: {},
      });
      expect(badSigRes.pending).toBe(true);
      expect(badSigRes.errorMessage).toMatch(/imza/i);
      expect(providerErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining('İMZA UYUŞMAZLIĞI - manuel inceleme'),
      );
      providerErrorSpy.mockRestore();

      // Invalid response signature when paymentStatus !== 'SUCCESS' -> hard FAILURE (not pending)
      retrieveMock.mockImplementationOnce((_req, cb) =>
        cb(null, {
          status: 'success',
          paymentStatus: 'FAILURE',
          paymentId: 'pay-99',
          currency: 'TRY',
          basketId: 'ord-1',
          conversationId: 'ord-1:att-1',
          price: '100.00',
          paidPrice: '108.50',
          token: 'tok-sig-1',
          signature: '0'.repeat(64),
        }),
      );
      const badSigFailRes = await iyzProvider.handleCallback({
        payload: { token: 'tok-sig-1' },
        headers: {},
      });
      expect(badSigFailRes.status).toBe('FAILURE');
      expect(badSigFailRes.pending).toBeUndefined();

      // Webhook signature verification
      const whBody = {
        iyziEventType: 'CHECKOUTFORM_AUTH',
        iyziPaymentId: 'pay-99',
        token: 'tok-sig-1',
        paymentConversationId: 'ord-1:att-1',
        status: 'SUCCESS',
      };
      expect(
        iyzProvider.verifyWebhookSignature(
          { 'X-Iyz-Signature-V3': expectedWebhookSig },
          whBody,
        ),
      ).toBe(true);
      expect(
        iyzProvider.verifyWebhookSignature(
          { 'x-iyz-signature-v3': 'deadbeef' },
          whBody,
        ),
      ).toBe(false);
      expect(iyzProvider.verifyWebhookSignature({}, whBody)).toBe(false);

      // Timeout on retrieve -> pending: true (never hard FAILURE)
      retrieveMock.mockImplementationOnce(() => {
        // intentionally never calls callback -> hits 30ms timeout
      });
      const timeoutRes = await iyzProvider.queryPayment({
        reference: 'tok-timeout',
      });
      expect(timeoutRes.pending).toBe(true);
    });
  });

  describe('F1a-fix QA fixes (K1, Y1, Y2, O1, O3, D1, D2)', () => {
    it('K1 - keeps attempt INITIALIZED when signature mismatch occurs on paymentStatus=SUCCESS (pending: true)', async () => {
      const attempt = {
        id: 'att-k1-sig',
        orderId: 'order-k1-sig',
        provider: 'iyzico',
        token: 'tok-k1-sig',
        conversationId: 'order-k1-sig:att-k1-sig',
        status: PaymentAttemptStatus.INITIALIZED,
        price: 100,
        currency: 'TRY',
        expiresAt: new Date(Date.now() + 20 * 60_000),
      };
      prisma.paymentAttempt.findUnique.mockResolvedValue(attempt);
      provider.handleCallback.mockResolvedValue({
        reference: 'tok-k1-sig',
        status: 'FAILURE',
        pending: true,
        paymentStatus: 'SUCCESS',
        orderId: 'order-k1-sig',
        transactionId: 'iyz-pay-k1',
        errorMessage:
          'Ödeme sağlayıcı yanıt imzası uyuşmadı; manuel inceleme gereklidir',
      });

      const res = await service.processCallback(
        'iyzico',
        { token: 'tok-k1-sig' },
        {},
      );

      expect(res.status).toBe('pending');
      expect(prisma.paymentAttempt.update).not.toHaveBeenCalled();
      expect(prisma.paymentAttempt.updateMany).toHaveBeenCalledTimes(1);
      expect(prisma.paymentAttempt.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'att-k1-sig',
          status: PaymentAttemptStatus.INITIALIZED,
        },
        data: {
          providerPaymentId: 'iyz-pay-k1',
        },
      });
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('Y1 - confirms PENDING order and transitions FAILED/EXPIRED attempt to SUCCEEDED when real SUCCESS arrives', async () => {
      for (const prevStatus of [
        PaymentAttemptStatus.FAILED,
        PaymentAttemptStatus.EXPIRED,
      ]) {
        tx.order.updateMany.mockClear();
        tx.paymentAttempt.updateMany.mockClear();

        const attempt = {
          id: `att-y1-${prevStatus}`,
          orderId: 'order-y1-ok',
          provider: 'iyzico',
          token: `tok-y1-${prevStatus}`,
          conversationId: `order-y1-ok:att-y1-${prevStatus}`,
          status: prevStatus,
          price: 200,
          currency: 'TRY',
          expiresAt: new Date(Date.now() - 10_000),
        };
        prisma.paymentAttempt.findUnique.mockResolvedValueOnce(attempt);
        prisma.order.findUnique.mockResolvedValueOnce({
          id: 'order-y1-ok',
          status: OrderStatus.PENDING,
          paymentStatus: PaymentStatus.PENDING,
          totalAmount: 200,
          paidAmount: 0,
        });
        provider.handleCallback.mockResolvedValueOnce({
          reference: `tok-y1-${prevStatus}`,
          status: 'SUCCESS',
          paymentStatus: 'SUCCESS',
          orderId: 'order-y1-ok',
          basketId: 'order-y1-ok',
          conversationId: `order-y1-ok:att-y1-${prevStatus}`,
          transactionId: `iyz-pay-y1-${prevStatus}`,
          price: 200,
          paidPrice: 200,
          currency: 'TRY',
        });

        const res = await service.processCallback(
          'iyzico',
          { token: `tok-y1-${prevStatus}` },
          {},
        );

        expect(res.status).toBe('success');
        expect(tx.order.updateMany).toHaveBeenCalledTimes(1);
        expect(tx.paymentAttempt.updateMany).toHaveBeenCalledWith({
          where: {
            id: `att-y1-${prevStatus}`,
            status: {
              in: [
                PaymentAttemptStatus.INITIALIZED,
                PaymentAttemptStatus.FAILED,
                PaymentAttemptStatus.EXPIRED,
              ],
            },
          },
          data: expect.objectContaining({
            status: PaymentAttemptStatus.SUCCEEDED,
            providerPaymentId: `iyz-pay-y1-${prevStatus}`,
          }),
        });
      }
    });

    it('Y1 - claims FAILED/EXPIRED attempt on CANCELLED order for auto-reversal instead of dropping it', async () => {
      const expiredAttempt = {
        id: 'att-y1-exp-can',
        orderId: 'order-y1-can',
        provider: 'iyzico',
        token: 'tok-y1-exp-can',
        conversationId: 'order-y1-can:att-y1-exp-can',
        status: PaymentAttemptStatus.EXPIRED,
        price: 300,
        currency: 'TRY',
        expiresAt: new Date(Date.now() - 60_000),
      };
      prisma.paymentAttempt.findUnique.mockResolvedValueOnce(expiredAttempt);
      prisma.order.findUnique.mockResolvedValueOnce({
        id: 'order-y1-can',
        status: OrderStatus.CANCELLED,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 300,
        paidAmount: 0,
      });
      provider.handleCallback.mockResolvedValueOnce({
        reference: 'tok-y1-exp-can',
        status: 'SUCCESS',
        paymentStatus: 'SUCCESS',
        orderId: 'order-y1-can',
        basketId: 'order-y1-can',
        conversationId: 'order-y1-can:att-y1-exp-can',
        transactionId: 'iyz-pay-y1-can',
        price: 300,
        paidPrice: 300,
        currency: 'TRY',
      });
      provider.cancelPayment.mockResolvedValueOnce({
        status: 'SUCCESS',
        providerRefId: 'cancel-y1-1',
      });

      const res = await service.processCallback(
        'iyzico',
        { token: 'tok-y1-exp-can' },
        {},
      );

      expect(res.status).toBe('failure');
      expect(prisma.paymentAttempt.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: 'att-y1-exp-can',
            status: {
              in: [
                PaymentAttemptStatus.INITIALIZED,
                PaymentAttemptStatus.FAILED,
                PaymentAttemptStatus.EXPIRED,
              ],
            },
          },
        }),
      );
      expect(provider.cancelPayment).toHaveBeenCalledTimes(1);
    });

    it('F3f - late SUCCESS callback after customer cancellation (attempt EXPIRED, order CANCELLED) triggers provider.cancelPayment and refund fallback', async () => {
      const customerCancelledAttempt = {
        id: 'att-f3f-cust-cancel',
        orderId: 'order-f3f-cancel',
        provider: 'iyzico',
        token: 'tok-f3f-cancel',
        conversationId: 'order-f3f-cancel:att-f3f-cust-cancel',
        status: PaymentAttemptStatus.EXPIRED,
        price: 420,
        currency: 'TRY',
        // Müşteri iptali rezervasyon süresi dolmadan gerçekleşebilir
        expiresAt: new Date(Date.now() + 20 * 60_000),
      };
      const cancelledOrder = {
        id: 'order-f3f-cancel',
        status: OrderStatus.CANCELLED,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 420,
        paidAmount: 0,
      };
      const lateSuccessVerification = {
        reference: 'tok-f3f-cancel',
        status: 'SUCCESS' as const,
        paymentStatus: 'SUCCESS',
        orderId: 'order-f3f-cancel',
        basketId: 'order-f3f-cancel',
        conversationId: 'order-f3f-cancel:att-f3f-cust-cancel',
        transactionId: 'iyz-pay-f3f-1',
        price: 420,
        paidPrice: 420,
        currency: 'TRY',
        itemTransactions: [
          { itemId: 'item-1', paymentTransactionId: 'ptx-f3f-1', price: 420 },
        ],
      };

      // 1) Aynı gün iptal başarılı: provider.cancelPayment çağrılır ve deneme CANCELLED yapılır
      prisma.paymentAttempt.findUnique.mockResolvedValueOnce(
        customerCancelledAttempt,
      );
      prisma.order.findUnique.mockResolvedValueOnce(cancelledOrder);
      provider.handleCallback.mockResolvedValueOnce(lateSuccessVerification);
      provider.cancelPayment.mockResolvedValueOnce({
        status: 'SUCCESS',
        providerRefId: 'cancel-f3f-1',
      });

      const cancelRes = await service.processCallback(
        'iyzico',
        { token: 'tok-f3f-cancel' },
        {},
      );

      expect(cancelRes.status).toBe('failure');
      expect(prisma.paymentAttempt.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: 'att-f3f-cust-cancel',
            status: {
              in: [
                PaymentAttemptStatus.INITIALIZED,
                PaymentAttemptStatus.FAILED,
                PaymentAttemptStatus.EXPIRED,
              ],
            },
          },
          data: expect.objectContaining({
            status: PaymentAttemptStatus.REFUND_REQUIRED,
          }),
        }),
      );
      expect(provider.cancelPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          paymentId: 'iyz-pay-f3f-1',
        }),
      );
      expect(prisma.paymentAttempt.update).toHaveBeenCalledWith({
        where: { id: 'att-f3f-cust-cancel' },
        data: { status: PaymentAttemptStatus.CANCELLED },
      });

      // 2) cancelPayment başarısızsa provider.refundPayment fallback'i devreye girer
      provider.cancelPayment.mockClear();
      provider.refundPayment.mockClear();
      prisma.paymentAttempt.update.mockClear();
      prisma.paymentAttempt.findUnique.mockResolvedValueOnce(
        customerCancelledAttempt,
      );
      prisma.order.findUnique.mockResolvedValueOnce(cancelledOrder);
      provider.handleCallback.mockResolvedValueOnce(lateSuccessVerification);
      provider.cancelPayment.mockResolvedValueOnce({
        status: 'FAILURE',
        errorMessage: 'Gün sonu geçti',
      });
      provider.refundPayment.mockResolvedValueOnce({
        status: 'SUCCESS',
        providerRefId: 'refund-f3f-1',
      });

      const refundRes = await service.processCallback(
        'iyzico',
        { token: 'tok-f3f-cancel' },
        {},
      );

      expect(refundRes.status).toBe('failure');
      expect(provider.cancelPayment).toHaveBeenCalledTimes(1);
      expect(provider.refundPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          paymentTransactionId: 'ptx-f3f-1',
          amount: 420,
        }),
      );
      expect(prisma.paymentAttempt.update).toHaveBeenCalledWith({
        where: { id: 'att-f3f-cust-cancel' },
        data: expect.objectContaining({
          status: PaymentAttemptStatus.REFUNDED,
        }),
      });
    });

    it('Y1 - re-reads attempt when claim count === 0 and records manual refund when status is unhandled or providerPaymentId differs', async () => {
      const attempt = {
        id: 'att-y1-race',
        orderId: 'order-y1-race',
        provider: 'iyzico',
        token: 'tok-y1-race',
        conversationId: 'order-y1-race:att-y1-race',
        status: PaymentAttemptStatus.INITIALIZED,
        price: 150,
        currency: 'TRY',
        expiresAt: new Date(Date.now() + 20 * 60_000),
      };
      prisma.paymentAttempt.findUnique
        .mockResolvedValueOnce(attempt)
        .mockResolvedValueOnce({
          ...attempt,
          status: PaymentAttemptStatus.SUCCEEDED,
          providerPaymentId: 'iyz-pay-different',
        });
      prisma.paymentAttempt.updateMany.mockResolvedValueOnce({ count: 0 });
      prisma.order.findUnique.mockResolvedValueOnce({
        id: 'order-y1-race',
        status: OrderStatus.CANCELLED,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 150,
        paidAmount: 0,
      });
      provider.handleCallback.mockResolvedValueOnce({
        reference: 'tok-y1-race',
        status: 'SUCCESS',
        paymentStatus: 'SUCCESS',
        orderId: 'order-y1-race',
        basketId: 'order-y1-race',
        conversationId: 'order-y1-race:att-y1-race',
        transactionId: 'iyz-pay-second',
        price: 150,
        paidPrice: 150,
        currency: 'TRY',
      });

      const res = await service.processCallback(
        'iyzico',
        { token: 'tok-y1-race' },
        {},
      );

      expect(res.status).toBe('failure');
      expect(res.message).toMatch(/manuel iade/i);
      expect(provider.cancelPayment).not.toHaveBeenCalled();
      expect(prisma.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          orderId: 'order-y1-race',
          reference: 'failed:iyz-pay-second',
          notes: expect.stringMatching(/MANUEL İADE GEREKLİ/),
        }),
      });
    });

    it('Y1 - does NOT mark unexpired attempt FAILED on webhook or reconcile FAILURE, but marks FAILED on callback and EXPIRED after expiresAt', async () => {
      const unexpiredAttempt = {
        id: 'att-y1-unexp',
        orderId: 'order-y1-unexp',
        provider: 'iyzico',
        token: 'tok-y1-unexp',
        conversationId: 'order-y1-unexp:att-y1-unexp',
        status: PaymentAttemptStatus.INITIALIZED,
        price: 100,
        currency: 'TRY',
        expiresAt: new Date(Date.now() + 15 * 60_000),
      };
      const order = {
        id: 'order-y1-unexp',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 100,
        paidAmount: 0,
      };
      const failureVerification = {
        reference: 'tok-y1-unexp',
        status: 'FAILURE' as const,
        paymentStatus: 'INIT_THREEDS',
        orderId: 'order-y1-unexp',
        basketId: 'order-y1-unexp',
        conversationId: 'order-y1-unexp:att-y1-unexp',
        transactionId: '',
        errorMessage: '3DS başlatıldı / ilk kart reddi',
      };

      // 1) Webhook FAILURE before expiresAt -> attempt NOT updated
      prisma.paymentAttempt.findUnique.mockResolvedValueOnce(unexpiredAttempt);
      prisma.order.findUnique.mockResolvedValueOnce(order);
      provider.queryPayment.mockResolvedValueOnce(failureVerification);

      await service.handleWebhook(
        { 'x-iyz-signature-v3': 'ok' },
        { token: 'tok-y1-unexp' },
      );
      expect(prisma.paymentAttempt.updateMany).not.toHaveBeenCalled();

      // 2) Reconcile FAILURE before expiresAt -> attempt NOT updated, counted as pending
      prisma.paymentAttempt.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([unexpiredAttempt]);
      prisma.order.findUnique.mockResolvedValueOnce(order);
      provider.queryPayment.mockResolvedValueOnce(failureVerification);

      const recSummary = await service.reconcileOpenAttempts();
      expect(recSummary).toEqual({
        scanned: 1,
        confirmed: 0,
        failed: 0,
        pending: 1,
        lateChargesReversed: 0,
      });
      expect(prisma.paymentAttempt.updateMany).not.toHaveBeenCalled();

      // 3) Callback FAILURE -> marks FAILED
      prisma.paymentAttempt.findUnique.mockResolvedValueOnce(unexpiredAttempt);
      prisma.order.findUnique.mockResolvedValueOnce(order);
      provider.handleCallback.mockResolvedValueOnce(failureVerification);

      await service.processCallback('iyzico', { token: 'tok-y1-unexp' }, {});
      expect(prisma.paymentAttempt.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: 'att-y1-unexp',
            status: PaymentAttemptStatus.INITIALIZED,
          },
          data: expect.objectContaining({
            status: PaymentAttemptStatus.FAILED,
          }),
        }),
      );
    });

    it('Y2 - refundOrderCardPayment skips provider when attempt is already CANCELLED or REFUNDED', async () => {
      prisma.paymentAttempt.findUnique.mockResolvedValueOnce({
        id: 'att-y2-done',
        orderId: 'order-y2-done',
        provider: 'iyzico',
        status: PaymentAttemptStatus.CANCELLED,
        providerPaymentId: 'iyz-pay-done',
        refundedTransactionIds: null,
      });

      const res = await service.refundOrderCardPayment({
        orderId: 'order-y2-done',
        providerPaymentId: 'iyz-pay-done',
        attemptId: 'att-y2-done',
        amount: 250,
      });

      expect(res).toEqual({
        status: 'SUCCESS',
        action: 'CANCELLED',
        provider: 'iyzico',
        providerRefId: 'iyz-pay-done',
      });
      expect(provider.cancelPayment).not.toHaveBeenCalled();
      expect(provider.refundPayment).not.toHaveBeenCalled();
    });

    it('Y2 - refundOrderCardPayment persists refundedTransactionIds per item and skips already-refunded items on retry', async () => {
      const baseAttempt = {
        id: 'att-y2-items',
        orderId: 'order-y2-items',
        provider: 'iyzico',
        status: PaymentAttemptStatus.SUCCEEDED,
        providerPaymentId: 'iyz-pay-items',
        itemTransactions: [
          { itemId: 'i1', paymentTransactionId: 'ptx-1', price: 120 },
          { itemId: 'i2', paymentTransactionId: 'ptx-2', price: 80 },
        ],
        refundedTransactionIds: null as string[] | null,
      };

      // Run 1: cancel fails, item 1 succeeds (persisted), item 2 fails
      prisma.paymentAttempt.findUnique.mockResolvedValueOnce(baseAttempt);
      provider.cancelPayment.mockResolvedValueOnce({
        status: 'FAILURE',
        errorMessage: 'Gün sonu geçti',
      });
      provider.refundPayment
        .mockResolvedValueOnce({
          status: 'SUCCESS',
          providerRefId: 'ref-ptx-1',
        })
        .mockResolvedValueOnce({
          status: 'FAILURE',
          errorMessage: 'Geçici banka hatası',
        });

      const firstRun = await service.refundOrderCardPayment({
        orderId: 'order-y2-items',
        providerPaymentId: 'iyz-pay-items',
        attemptId: 'att-y2-items',
        amount: 200,
      });

      expect(firstRun.status).toBe('FAILURE');
      expect(prisma.paymentAttempt.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'att-y2-items',
          status: PaymentAttemptStatus.REFUND_IN_PROGRESS,
        },
        data: { refundedTransactionIds: ['ptx-1'] },
      });
      expect(prisma.paymentAttempt.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'att-y2-items',
          status: PaymentAttemptStatus.REFUND_IN_PROGRESS,
        },
        data: {
          status: PaymentAttemptStatus.REFUND_REQUIRED,
          refundLockedAt: null,
          errorMessage: 'Geçici banka hatası',
          refundedTransactionIds: ['ptx-1'],
        },
      });

      // Run 2 (retry): attempt already has refundedTransactionIds=['ptx-1'] -> skips cancelPayment and ptx-1, refunds only ptx-2 -> REFUNDED
      provider.cancelPayment.mockClear();
      provider.refundPayment.mockClear();
      prisma.paymentAttempt.updateMany.mockClear();

      prisma.paymentAttempt.findUnique.mockResolvedValueOnce({
        ...baseAttempt,
        status: PaymentAttemptStatus.REFUND_REQUIRED,
        refundedTransactionIds: ['ptx-1'],
      });
      provider.refundPayment.mockResolvedValueOnce({
        status: 'SUCCESS',
        providerRefId: 'ref-ptx-2',
      });

      const secondRun = await service.refundOrderCardPayment({
        orderId: 'order-y2-items',
        providerPaymentId: 'iyz-pay-items',
        attemptId: 'att-y2-items',
        amount: 200,
      });

      expect(secondRun.status).toBe('SUCCESS');
      expect(secondRun.action).toBe('REFUNDED');
      expect(provider.cancelPayment).not.toHaveBeenCalled();
      expect(provider.refundPayment).toHaveBeenCalledTimes(1);
      expect(provider.refundPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          paymentTransactionId: 'ptx-2',
          amount: 80,
        }),
      );
      expect(prisma.paymentAttempt.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'att-y2-items',
          status: PaymentAttemptStatus.REFUND_IN_PROGRESS,
        },
        data: {
          status: PaymentAttemptStatus.REFUNDED,
          refundLockedAt: null,
          refundedTransactionIds: ['ptx-1', 'ptx-2'],
        },
      });
    });

    it('Y2 - logs error instead of silently swallowing attempt update failures', async () => {
      const errorSpy = jest
        .spyOn((service as any).logger, 'error')
        .mockImplementation();

      prisma.paymentAttempt.findUnique.mockResolvedValueOnce({
        id: 'att-y2-log',
        orderId: 'order-y2-log',
        provider: 'iyzico',
        status: PaymentAttemptStatus.SUCCEEDED,
        providerPaymentId: 'iyz-pay-log',
        refundedTransactionIds: null,
      });
      provider.cancelPayment.mockResolvedValueOnce({
        status: 'SUCCESS',
        providerRefId: 'cancel-ref-log',
      });
      prisma.paymentAttempt.updateMany
        .mockResolvedValueOnce({ count: 1 })
        .mockRejectedValueOnce(new Error('DB write error'));

      const res = await service.refundOrderCardPayment({
        orderId: 'order-y2-log',
        providerPaymentId: 'iyz-pay-log',
        attemptId: 'att-y2-log',
        amount: 100,
      });

      expect(res.status).toBe('SUCCESS');
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('DB write error'),
      );
      errorSpy.mockRestore();
    });

    it('O1 - checks tx.payment.findFirst({ orderId, reference }) before create/update inside interactive transaction', async () => {
      prisma.order.findUnique.mockResolvedValueOnce({
        id: 'order-o1',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 180,
        paidAmount: 0,
      });
      provider.handleCallback.mockResolvedValueOnce({
        reference: 'tok-o1',
        status: 'SUCCESS',
        paymentStatus: 'SUCCESS',
        orderId: 'order-o1',
        basketId: 'order-o1',
        conversationId: 'order-o1',
        transactionId: 'iyz-tx-o1',
        price: 180,
        paidPrice: 180,
        currency: 'TRY',
      });
      tx.payment.findFirst.mockResolvedValueOnce({
        id: 'existing-ref-pay',
        orderId: 'order-o1',
        reference: 'iyz-tx-o1',
      });

      const res = await service.processCallback(
        'iyzico',
        { token: 'tok-o1' },
        {},
      );

      expect(res.status).toBe('success');
      expect(tx.payment.findFirst).toHaveBeenCalledWith({
        where: { orderId: 'order-o1', reference: 'iyz-tx-o1' },
      });
      expect(tx.payment.update).toHaveBeenCalledWith({
        where: { id: 'existing-ref-pay' },
        data: expect.objectContaining({
          status: PaymentStatus.COMPLETED,
          reference: 'iyz-tx-o1',
        }),
      });
      expect(tx.payment.create).not.toHaveBeenCalled();
    });

    it('O3 - IyzicoPaymentProvider returns UNKNOWN on cancelPayment and refundPayment timeouts; refundOrderCardPayment stops and marks REFUND_REQUIRED', async () => {
      const hangingClient = {
        checkoutForm: { retrieve: jest.fn() },
        cancel: { create: jest.fn() },
        refund: { create: jest.fn() },
      };
      const iyzProvider = new IyzicoPaymentProvider(
        { secretKey: 'sec', timeoutMs: 25 },
        hangingClient,
      );

      const cancelTimeout = await iyzProvider.cancelPayment({
        paymentId: 'pay-t1',
        conversationId: 'conv-t1',
        ip: '127.0.0.1',
      });
      expect(cancelTimeout.status).toBe('UNKNOWN');

      const refundTimeout = await iyzProvider.refundPayment({
        paymentTransactionId: 'ptx-t1',
        amount: 50,
        conversationId: 'conv-t2',
        ip: '127.0.0.1',
      });
      expect(refundTimeout.status).toBe('UNKNOWN');

      // PaymentService.refundOrderCardPayment on cancel UNKNOWN -> does NOT call refundPayment, marks REFUND_REQUIRED with timeout note
      prisma.paymentAttempt.findUnique.mockResolvedValueOnce({
        id: 'att-o3-1',
        orderId: 'order-o3-1',
        provider: 'iyzico',
        status: PaymentAttemptStatus.SUCCEEDED,
        providerPaymentId: 'iyz-pay-o3',
        itemTransactions: [
          { itemId: 'i1', paymentTransactionId: 'ptx-o3-1', price: 100 },
        ],
        refundedTransactionIds: null,
      });
      provider.cancelPayment.mockResolvedValueOnce({
        status: 'UNKNOWN',
        errorMessage: 'zaman aşımı',
      });

      const unknownRes = await service.refundOrderCardPayment({
        orderId: 'order-o3-1',
        providerPaymentId: 'iyz-pay-o3',
        attemptId: 'att-o3-1',
        amount: 100,
      });

      expect(unknownRes).toEqual({
        status: 'UNKNOWN',
        errorMessage:
          "İade sonucu belirsiz, iyzico panelinden kontrol edip 'iade doğrulandı' ile iptal edebilirsiniz",
      });
      expect(provider.refundPayment).not.toHaveBeenCalled();
      expect(prisma.paymentAttempt.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'att-o3-1',
          status: PaymentAttemptStatus.REFUND_IN_PROGRESS,
        },
        data: {
          status: PaymentAttemptStatus.REFUND_REQUIRED,
          refundLockedAt: null,
          errorMessage:
            'Sağlayıcı yanıtı belirsiz (zaman aşımı), panelden kontrol edin',
        },
      });
    });

    it('D1 - reconcileOpenAttempts handles stale (>expiresAt+24h) attempts in a separate query without blocking fresh attempts', async () => {
      const errorSpy = jest
        .spyOn((service as any).logger, 'error')
        .mockImplementation();

      const staleNoToken = {
        id: 'att-stale-notok',
        orderId: 'order-stale-1',
        provider: 'iyzico',
        token: null,
        conversationId: 'order-stale-1:att-stale-notok',
        status: PaymentAttemptStatus.INITIALIZED,
        price: 100,
        currency: 'TRY',
        expiresAt: new Date(Date.now() - 26 * 60 * 60_000),
      };
      const staleWithToken = {
        id: 'att-stale-tok',
        orderId: 'order-stale-2',
        provider: 'iyzico',
        token: 'tok-stale-2',
        conversationId: 'order-stale-2:att-stale-tok',
        status: PaymentAttemptStatus.INITIALIZED,
        price: 200,
        currency: 'TRY',
        expiresAt: new Date(Date.now() - 25 * 60 * 60_000),
      };
      const freshAttempt = {
        id: 'att-fresh-1',
        orderId: 'order-fresh-1',
        provider: 'iyzico',
        token: 'tok-fresh-1',
        conversationId: 'order-fresh-1:att-fresh-1',
        status: PaymentAttemptStatus.INITIALIZED,
        price: 150,
        currency: 'TRY',
        expiresAt: new Date(Date.now() - 5 * 60_000),
      };

      prisma.paymentAttempt.findMany
        .mockResolvedValueOnce([staleNoToken, staleWithToken])
        .mockResolvedValueOnce([freshAttempt]);
      provider.queryPayment.mockResolvedValueOnce({
        status: 'SUCCESS',
        paymentStatus: 'SUCCESS',
        orderId: 'order-fresh-1',
        basketId: 'order-fresh-1',
        conversationId: 'order-fresh-1:att-fresh-1',
        transactionId: 'iyz-pay-fresh-1',
        price: 150,
        paidPrice: 150,
        currency: 'TRY',
      });
      prisma.order.findUnique.mockResolvedValueOnce({
        id: 'order-fresh-1',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 150,
        paidAmount: 0,
      });

      const summary = await service.reconcileOpenAttempts();

      expect(prisma.paymentAttempt.findMany).toHaveBeenCalledTimes(3);
      expect(summary).toEqual({
        scanned: 3,
        confirmed: 1,
        failed: 2,
        pending: 0,
        lateChargesReversed: 0,
      });
      expect(prisma.paymentAttempt.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: 'att-stale-notok',
            status: PaymentAttemptStatus.INITIALIZED,
          },
          data: expect.objectContaining({
            status: PaymentAttemptStatus.EXPIRED,
          }),
        }),
      );
      expect(prisma.paymentAttempt.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: 'att-stale-tok',
            status: PaymentAttemptStatus.INITIALIZED,
          },
          data: expect.objectContaining({
            status: PaymentAttemptStatus.REFUND_REQUIRED,
          }),
        }),
      );
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('att-stale-tok'),
      );
      // Only the fresh attempt triggers provider.queryPayment
      expect(provider.queryPayment).toHaveBeenCalledTimes(1);
      expect(provider.queryPayment).toHaveBeenCalledWith({
        reference: 'tok-fresh-1',
        conversationId: 'order-fresh-1:att-fresh-1',
      });
      errorSpy.mockRestore();
    });

    it('D2 - attempt-less callback skips second cancelPayment and duplicate write when MANUEL İADE GEREKLİ or OTOMATİK İPTAL record already exists', async () => {
      prisma.paymentAttempt.findUnique.mockResolvedValueOnce(null);
      prisma.paymentAttempt.findFirst.mockResolvedValueOnce(null);
      prisma.order.findUnique.mockResolvedValueOnce({
        id: 'order-d2-legacy',
        status: OrderStatus.CANCELLED,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 190,
        paidAmount: 0,
      });
      provider.handleCallback.mockResolvedValueOnce({
        reference: 'tok-d2-legacy',
        status: 'SUCCESS',
        paymentStatus: 'SUCCESS',
        orderId: 'order-d2-legacy',
        basketId: 'order-d2-legacy',
        conversationId: 'order-d2-legacy',
        transactionId: 'iyz-pay-d2',
        price: 190,
        paidPrice: 190,
        currency: 'TRY',
      });
      prisma.payment.findFirst.mockResolvedValueOnce({
        id: 'pay-existing-manual-refund',
        orderId: 'order-d2-legacy',
        status: PaymentStatus.FAILED,
        reference: 'failed:iyz-pay-d2',
        notes: 'MANUEL İADE GEREKLİ: ...',
      });

      const res = await service.processCallback(
        'iyzico',
        { token: 'tok-d2-legacy' },
        {},
      );

      expect(res.status).toBe('failure');
      expect(res.message).toMatch(/manuel iade/i);
      expect(provider.cancelPayment).not.toHaveBeenCalled();
      expect(provider.refundPayment).not.toHaveBeenCalled();
      expect(prisma.payment.create).not.toHaveBeenCalled();
      expect(prisma.payment.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            orderId: 'order-d2-legacy',
            status: PaymentStatus.FAILED,
            AND: expect.arrayContaining([
              expect.objectContaining({
                OR: expect.arrayContaining([
                  { reference: { in: ['failed:iyz-pay-d2', 'iyz-pay-d2'] } },
                ]),
              }),
            ]),
          }),
        }),
      );
    });
  });

  describe('F1a-fix2 - Concurrency lock, UNKNOWN recovery, manual refund trace & transient errors', () => {
    it('O-A - concurrent refundOrderCardPayment calls allow only one provider call and reject the second with 409 Conflict', async () => {
      let attemptStatus: PaymentAttemptStatus = PaymentAttemptStatus.SUCCEEDED;
      let refundLockedAt: Date | null = null;
      const attempt = {
        id: 'att-oa-race',
        orderId: 'order-oa-race',
        provider: 'iyzico',
        status: PaymentAttemptStatus.SUCCEEDED,
        providerPaymentId: 'iyz-pay-oa-race',
        refundedTransactionIds: null,
      };

      prisma.paymentAttempt.findUnique.mockImplementation(() =>
        Promise.resolve({
          ...attempt,
          status: attemptStatus,
          refundLockedAt,
        }),
      );
      prisma.paymentAttempt.updateMany.mockImplementation(({ where, data }) => {
        if (where.OR) {
          const canClaim =
            attemptStatus === PaymentAttemptStatus.SUCCEEDED ||
            attemptStatus === PaymentAttemptStatus.REFUND_REQUIRED ||
            (attemptStatus === PaymentAttemptStatus.REFUND_IN_PROGRESS &&
              refundLockedAt !== null &&
              refundLockedAt < where.OR[1].refundLockedAt.lt);
          if (!canClaim) {
            return Promise.resolve({ count: 0 });
          }
          attemptStatus = data.status;
          refundLockedAt = data.refundLockedAt;
          return Promise.resolve({ count: 1 });
        }
        if (where.status && where.status !== attemptStatus) {
          return Promise.resolve({ count: 0 });
        }
        if (data.status) {
          attemptStatus = data.status;
        }
        if ('refundLockedAt' in data) {
          refundLockedAt = data.refundLockedAt;
        }
        return Promise.resolve({ count: 1 });
      });

      let resolveCancel!: (value: {
        status: 'SUCCESS';
        providerRefId: string;
      }) => void;
      provider.cancelPayment.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveCancel = resolve;
          }),
      );

      const firstPromise = service.refundOrderCardPayment({
        orderId: 'order-oa-race',
        providerPaymentId: 'iyz-pay-oa-race',
        attemptId: 'att-oa-race',
        amount: 300,
      });

      // İkinci çağrı ilk işlem kilidi tutarken gelir -> 409 Conflict
      await expect(
        service.refundOrderCardPayment({
          orderId: 'order-oa-race',
          providerPaymentId: 'iyz-pay-oa-race',
          attemptId: 'att-oa-race',
          amount: 300,
        }),
      ).rejects.toThrow(
        new ConflictException('Bu sipariş için iade işlemi zaten sürüyor'),
      );

      resolveCancel({ status: 'SUCCESS', providerRefId: 'cancel-ref-oa' });
      const firstResult = await firstPromise;

      expect(firstResult.status).toBe('SUCCESS');
      expect(firstResult.action).toBe('CANCELLED');
      expect(provider.cancelPayment).toHaveBeenCalledTimes(1);
      expect(attemptStatus).toBe(PaymentAttemptStatus.CANCELLED);
      expect(refundLockedAt).toBeNull();
    });

    it('O-A - reclaims stale REFUND_IN_PROGRESS lock older than 10 minutes', async () => {
      const elevenMinutesAgo = new Date(Date.now() - 11 * 60_000);
      prisma.paymentAttempt.findUnique.mockResolvedValueOnce({
        id: 'att-oa-stale-lock',
        orderId: 'order-oa-stale-lock',
        provider: 'iyzico',
        status: PaymentAttemptStatus.REFUND_IN_PROGRESS,
        refundLockedAt: elevenMinutesAgo,
        providerPaymentId: 'iyz-pay-stale-lock',
        refundedTransactionIds: null,
      });
      prisma.paymentAttempt.updateMany
        .mockResolvedValueOnce({ count: 1 })
        .mockResolvedValueOnce({ count: 1 });
      provider.cancelPayment.mockResolvedValueOnce({
        status: 'SUCCESS',
        providerRefId: 'cancel-ref-reclaimed',
      });

      const res = await service.refundOrderCardPayment({
        orderId: 'order-oa-stale-lock',
        providerPaymentId: 'iyz-pay-stale-lock',
        attemptId: 'att-oa-stale-lock',
        amount: 250,
      });

      expect(res.status).toBe('SUCCESS');
      expect(provider.cancelPayment).toHaveBeenCalledTimes(1);
      const claimCall = prisma.paymentAttempt.updateMany.mock.calls[0][0];
      expect(claimCall.where.id).toBe('att-oa-stale-lock');
      expect(claimCall.where.OR).toEqual([
        {
          status: {
            in: [
              PaymentAttemptStatus.SUCCEEDED,
              PaymentAttemptStatus.REFUND_REQUIRED,
            ],
          },
        },
        {
          status: PaymentAttemptStatus.REFUND_IN_PROGRESS,
          refundLockedAt: { lt: expect.any(Date) },
        },
      ]);
      const ltThreshold: Date = claimCall.where.OR[1].refundLockedAt.lt;
      expect(elevenMinutesAgo.getTime()).toBeLessThan(ltThreshold.getTime());
      expect(claimCall.data).toEqual({
        status: PaymentAttemptStatus.REFUND_IN_PROGRESS,
        refundLockedAt: expect.any(Date),
      });
    });

    it('O-A - handleChargedButUnacceptablePayment never includes REFUND_IN_PROGRESS in claimable statuses', async () => {
      const inProgressAttempt = {
        id: 'att-oa-inprog-cb',
        orderId: 'order-oa-inprog-cb',
        provider: 'iyzico',
        token: 'tok-oa-inprog-cb',
        conversationId: 'order-oa-inprog-cb:att-oa-inprog-cb',
        status: PaymentAttemptStatus.REFUND_IN_PROGRESS,
        providerPaymentId: 'iyz-pay-inprog-cb',
        price: 150,
        currency: 'TRY',
        expiresAt: new Date(Date.now() + 10 * 60_000),
      };

      prisma.paymentAttempt.findUnique
        .mockResolvedValueOnce(inProgressAttempt)
        .mockResolvedValueOnce(inProgressAttempt);
      prisma.order.findUnique.mockResolvedValueOnce({
        id: 'order-oa-inprog-cb',
        status: OrderStatus.CANCELLED,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 150,
        paidAmount: 0,
      });
      prisma.paymentAttempt.updateMany.mockResolvedValueOnce({ count: 0 });
      provider.handleCallback.mockResolvedValueOnce({
        reference: 'tok-oa-inprog-cb',
        status: 'SUCCESS',
        paymentStatus: 'SUCCESS',
        orderId: 'order-oa-inprog-cb',
        basketId: 'order-oa-inprog-cb',
        conversationId: 'order-oa-inprog-cb:att-oa-inprog-cb',
        transactionId: 'iyz-pay-inprog-cb',
        price: 150,
        paidPrice: 150,
        currency: 'TRY',
      });

      const res = await service.processCallback(
        'iyzico',
        { token: 'tok-oa-inprog-cb' },
        {},
      );

      expect(res.status).toBe('failure');
      const claimCall = prisma.paymentAttempt.updateMany.mock.calls[0][0];
      expect(claimCall.where.status.in).not.toContain(
        PaymentAttemptStatus.REFUND_IN_PROGRESS,
      );
      expect(provider.cancelPayment).not.toHaveBeenCalled();
      expect(provider.refundPayment).not.toHaveBeenCalled();
    });

    it('O-B - confirmManualProviderRefund marks REFUND_REQUIRED attempt as REFUNDED with admin note without calling provider, and rejects non-REFUND_REQUIRED', async () => {
      prisma.paymentAttempt.findUnique.mockResolvedValueOnce({
        id: 'att-ob-ok',
        orderId: 'order-ob-ok',
        provider: 'iyzico',
        status: PaymentAttemptStatus.REFUND_REQUIRED,
        providerPaymentId: 'iyz-pay-ob',
      });
      prisma.paymentAttempt.updateMany.mockResolvedValueOnce({ count: 1 });

      const result = await service.confirmManualProviderRefund({
        orderId: 'order-ob-ok',
        providerPaymentId: 'iyz-pay-ob',
        attemptId: 'att-ob-ok',
        userId: 'admin-42',
      });

      expect(result).toEqual({
        status: 'SUCCESS',
        action: 'REFUNDED',
        provider: 'iyzico',
        providerRefId: 'iyz-pay-ob',
        attemptId: 'att-ob-ok',
        note: 'İade iyzico panelinde yönetici tarafından doğrulandı (admin-42)',
      });
      expect(provider.cancelPayment).not.toHaveBeenCalled();
      expect(provider.refundPayment).not.toHaveBeenCalled();
      expect(prisma.paymentAttempt.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'att-ob-ok',
          status: PaymentAttemptStatus.REFUND_REQUIRED,
        },
        data: {
          status: PaymentAttemptStatus.REFUNDED,
          refundLockedAt: null,
          errorMessage:
            'İade iyzico panelinde yönetici tarafından doğrulandı (admin-42)',
        },
      });

      // Attempt SUCCEEDED iken -> BadRequestException
      prisma.paymentAttempt.findUnique.mockResolvedValueOnce({
        id: 'att-ob-bad',
        orderId: 'order-ob-bad',
        provider: 'iyzico',
        status: PaymentAttemptStatus.SUCCEEDED,
        providerPaymentId: 'iyz-pay-ob-bad',
      });

      await expect(
        service.confirmManualProviderRefund({
          orderId: 'order-ob-bad',
          providerPaymentId: 'iyz-pay-ob-bad',
          attemptId: 'att-ob-bad',
          userId: 'admin-42',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('D-A - reconcileOpenAttempts creates idempotent manual refund Payment trace with failed: reference when 24h stale tokenized attempt becomes REFUND_REQUIRED', async () => {
      const errorSpy = jest
        .spyOn((service as any).logger, 'error')
        .mockImplementation();

      const staleAttempt = {
        id: 'att-da-24h',
        orderId: 'order-da-24h',
        provider: 'iyzico',
        token: 'tok-da-24h',
        conversationId: 'order-da-24h:att-da-24h',
        status: PaymentAttemptStatus.INITIALIZED,
        price: 340,
        paidPrice: null,
        installment: null,
        providerPaymentId: 'iyz-pay-from-sig-mismatch',
        currency: 'TRY',
        expiresAt: new Date(Date.now() - 25 * 60 * 60_000),
        order: {
          status: OrderStatus.PENDING,
          paymentStatus: PaymentStatus.PENDING,
        },
      };

      prisma.paymentAttempt.findMany
        .mockResolvedValueOnce([staleAttempt])
        .mockResolvedValueOnce([]);
      prisma.paymentAttempt.updateMany.mockResolvedValueOnce({ count: 1 });

      const summary = await service.reconcileOpenAttempts();

      expect(summary).toEqual({
        scanned: 1,
        confirmed: 0,
        failed: 1,
        pending: 0,
        lateChargesReversed: 0,
      });
      expect(prisma.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          orderId: 'order-da-24h',
          amount: 340,
          provider: 'iyzico',
          providerPaymentId: 'iyz-pay-from-sig-mismatch',
          attemptId: 'att-da-24h',
          method: PaymentMethod.CREDIT_CARD,
          kind: PaymentKind.CHARGE,
          status: PaymentStatus.FAILED,
          reference: 'failed:iyz-pay-from-sig-mismatch',
          notes: expect.stringContaining('MANUEL İADE GEREKLİ'),
        }),
      });
      errorSpy.mockRestore();
    });

    it('D-B - IyzicoPaymentProvider returns UNKNOWN on ECONNRESET and socket hang up for cancelPayment and refundPayment', async () => {
      const econnresetErr = Object.assign(new Error('read ECONNRESET'), {
        code: 'ECONNRESET',
      });
      const socketHangUpErr = new Error('socket hang up');
      const flakyClient = {
        checkoutForm: { retrieve: jest.fn() },
        cancel: {
          create: jest.fn((_req, cb) => cb(econnresetErr, null)),
        },
        refund: {
          create: jest.fn((_req, cb) => cb(socketHangUpErr, null)),
        },
      };
      const iyzProvider = new IyzicoPaymentProvider(
        { secretKey: 'sec', timeoutMs: 5000 },
        flakyClient,
      );

      const cancelRes = await iyzProvider.cancelPayment({
        paymentId: 'pay-db-1',
        conversationId: 'conv-db-1',
        ip: '127.0.0.1',
      });
      expect(cancelRes).toEqual({
        status: 'UNKNOWN',
        errorMessage: 'read ECONNRESET',
      });

      const refundRes = await iyzProvider.refundPayment({
        paymentTransactionId: 'ptx-db-1',
        amount: 75,
        conversationId: 'conv-db-2',
        ip: '127.0.0.1',
      });
      expect(refundRes).toEqual({
        status: 'UNKNOWN',
        errorMessage: 'socket hang up',
      });
    });
  });

  describe('F1b - Buyer validation, phone E.164 normalization, real IP & post-payment confirmation email', () => {
    const baseValidOrder = (overrides: Record<string, any> = {}) => ({
      id: 'order-f1b-1',
      orderNumber: 'PM-2026-F1B',
      customerId: 'cust-f1b',
      status: OrderStatus.PENDING,
      paymentStatus: PaymentStatus.PENDING,
      totalAmount: 350,
      paidAmount: 0,
      reservationExpiresAt: new Date(Date.now() + 60 * 60_000),
      shippingAddress: {
        fullName: 'Zeynep Kaya',
        phone: '0532 123 45 67',
        email: 'zeynep@example.com',
        address: 'İstiklal Cd. No:5',
        district: 'Beyoğlu',
        city: 'İstanbul',
        postalCode: '34430',
      },
      customer: {
        id: 'cust-f1b',
        firstName: 'Zeynep',
        lastName: 'Kaya',
        email: 'customer-fallback@example.com',
        phone: '5329998877',
      },
      items: [
        {
          id: 'oi-f1b-1',
          quantity: 2,
          total: 350,
          variant: {
            product: {
              name: 'İpek Elbise',
              category: { name: 'Elbise' },
            },
          },
        },
      ],
      ...overrides,
    });

    it('normalizes Turkish mobile phones to E.164, strips ::ffff: from IP, and falls back to customer email', async () => {
      prisma.order.findUnique.mockResolvedValueOnce(
        baseValidOrder({
          shippingAddress: {
            fullName: 'Zeynep Kaya',
            phone: '0532 123 45 67',
            address: 'Moda Cd.',
            district: 'Kadıköy',
            city: 'İstanbul',
          },
        }),
      );

      await service.initializePayment('order-f1b-1', '::ffff:203.0.113.42', {
        id: 'cust-f1b',
      });

      expect(provider.initializePayment).toHaveBeenCalledWith(
        expect.objectContaining({
          buyer: expect.objectContaining({
            gsmNumber: '+905321234567',
            email: 'customer-fallback@example.com',
            ip: '203.0.113.42',
            identityNumber: '11111111111',
          }),
        }),
      );
    });

    it('falls back to customer phone when shippingAddress phone is invalid (Y3)', async () => {
      prisma.order.findUnique.mockResolvedValueOnce(
        baseValidOrder({
          shippingAddress: {
            fullName: 'Zeynep Kaya',
            phone: '02121234567', // sabit hat - geçersiz GSM
            email: 'zeynep@example.com',
          },
          customer: {
            id: 'cust-f1b',
            firstName: 'Zeynep',
            lastName: 'Kaya',
            email: 'customer-fallback@example.com',
            phone: '5329998877',
          },
        }),
      );

      await service.initializePayment('order-f1b-1', '198.51.100.10', {
        id: 'cust-f1b',
      });

      expect(provider.initializePayment).toHaveBeenCalledWith(
        expect.objectContaining({
          buyer: expect.objectContaining({
            gsmNumber: '+905329998877',
          }),
        }),
      );
    });

    it('rejects invalid phone (both shipping and customer) with BadRequest before creating PaymentAttempt or calling provider', async () => {
      prisma.order.findUnique.mockResolvedValueOnce(
        baseValidOrder({
          shippingAddress: {
            fullName: 'Zeynep Kaya',
            phone: '02121234567', // sabit hat - geçersiz GSM
            email: 'zeynep@example.com',
          },
          customer: {
            id: 'cust-f1b',
            firstName: 'Zeynep',
            lastName: 'Kaya',
            email: 'customer-fallback@example.com',
            phone: '02161234567', // geçersiz GSM
          },
        }),
      );

      await expect(
        service.initializePayment('order-f1b-1', '198.51.100.10', {
          id: 'cust-f1b',
        }),
      ).rejects.toThrow(
        new BadRequestException('Geçerli bir cep telefonu numarası gerekli'),
      );

      expect(prisma.paymentAttempt.create).not.toHaveBeenCalled();
      expect(provider.initializePayment).not.toHaveBeenCalled();
    });

    it('rejects missing email (both shipping and customer) with BadRequest without fake guest@peykermoda.com fallback', async () => {
      prisma.order.findUnique.mockResolvedValueOnce(
        baseValidOrder({
          shippingAddress: {
            fullName: 'Zeynep Kaya',
            phone: '5321234567',
          },
          customer: {
            id: 'cust-f1b',
            firstName: 'Zeynep',
            lastName: 'Kaya',
            email: null,
            phone: '5321234567',
          },
        }),
      );

      await expect(
        service.initializePayment('order-f1b-1', '198.51.100.10', {
          id: 'cust-f1b',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.paymentAttempt.create).not.toHaveBeenCalled();
      expect(provider.initializePayment).not.toHaveBeenCalled();
    });

    it('rejects missing IP with BadRequest without 127.0.0.1 fallback', async () => {
      prisma.order.findUnique.mockResolvedValueOnce(baseValidOrder());

      await expect(
        service.initializePayment('order-f1b-1', '', { id: 'cust-f1b' }),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.paymentAttempt.create).not.toHaveBeenCalled();
      expect(provider.initializePayment).not.toHaveBeenCalled();
    });

    it('passes req.ip from PaymentController.initializePayment to PaymentService', async () => {
      const initSpy = jest
        .spyOn(service, 'initializePayment')
        .mockResolvedValueOnce({
          token: 'tok-ip',
          paymentPageUrl: 'https://pay.example/tok-ip',
          presentation: { kind: 'redirect', url: 'https://pay.example/tok-ip' },
        });

      await controller.initializePayment(
        { orderId: 'order-ip-1' },
        { ip: '198.51.100.77', user: { id: 'cust-1' } },
      );

      expect(initSpy).toHaveBeenCalledWith('order-ip-1', '198.51.100.77', {
        id: 'cust-1',
      });
    });

    it('sends order confirmation email ONCE when payment confirms order and does NOT send for race loser', async () => {
      const emailService = {
        sendOrderConfirmation: jest.fn().mockResolvedValue(true),
      };
      const serviceWithEmail = new PaymentService(
        prisma as unknown as PrismaService,
        new PaymentProviderRegistry([provider]),
        configService as unknown as ConfigService,
        emailService as any,
      );

      const orderForEmail = baseValidOrder();
      const attempt = {
        id: 'att-email-1',
        orderId: orderForEmail.id,
        provider: 'iyzico',
        token: 'tok-email-1',
        conversationId: `${orderForEmail.id}:att-email-1`,
        status: PaymentAttemptStatus.INITIALIZED,
        price: 350,
        currency: 'TRY',
        expiresAt: new Date(Date.now() + 30 * 60_000),
      };
      const verification = {
        status: 'SUCCESS' as const,
        paymentStatus: 'SUCCESS',
        orderId: orderForEmail.id,
        basketId: orderForEmail.id,
        conversationId: attempt.conversationId,
        transactionId: 'iyz-tx-email-1',
        price: 350,
        paidPrice: 350,
        currency: 'TRY',
        fraudStatus: 1,
      };

      // 1) Kazanan işlem (updated.count === 1) -> e-posta bir kez gider
      prisma.paymentAttempt.findUnique.mockResolvedValueOnce(attempt);
      prisma.order.findUnique.mockResolvedValueOnce(orderForEmail);
      tx.order.updateMany.mockResolvedValueOnce({ count: 1 });

      const winnerRes = await serviceWithEmail.processVerificationResult(
        verification,
        {
          source: 'callback',
          token: 'tok-email-1',
          providerKey: 'iyzico',
          ip: '198.51.100.1',
        },
      );

      expect(winnerRes.status).toBe('success');
      expect(emailService.sendOrderConfirmation).toHaveBeenCalledTimes(1);
      expect(emailService.sendOrderConfirmation).toHaveBeenCalledWith(
        'zeynep@example.com',
        expect.objectContaining({
          orderNumber: 'PM-2026-F1B',
          customerName: 'Zeynep Kaya',
          totalAmount: 350,
          items: [{ name: 'İpek Elbise', quantity: 2, price: 350 }],
          shippingAddress: 'İstiklal Cd. No:5, Beyoğlu/İstanbul',
        }),
      );

      // 2) Yarışta kaybeden / tekrarlayan webhook (updated.count === 0) -> e-posta GÖNDERİLMEZ
      prisma.paymentAttempt.findUnique.mockResolvedValueOnce(attempt);
      prisma.order.findUnique
        .mockResolvedValueOnce(orderForEmail)
        .mockResolvedValueOnce({
          ...orderForEmail,
          status: OrderStatus.CONFIRMED,
          paymentStatus: PaymentStatus.COMPLETED,
        });
      tx.order.updateMany.mockResolvedValueOnce({ count: 0 });
      prisma.payment.findFirst.mockResolvedValueOnce({
        id: 'pay-existing',
        orderId: orderForEmail.id,
        kind: PaymentKind.CHARGE,
        status: PaymentStatus.COMPLETED,
        reference: 'iyz-tx-email-1',
      });

      const loserRes = await serviceWithEmail.processVerificationResult(
        verification,
        {
          source: 'webhook',
          token: 'tok-email-1',
          providerKey: 'iyzico',
          ip: '198.51.100.2',
        },
      );

      expect(loserRes.status).toBe('success');
      expect(emailService.sendOrderConfirmation).toHaveBeenCalledTimes(1);
    });

    it('does not block processVerificationResult on slow confirmation email and catches email rejections safely (O3)', async () => {
      let rejectEmail!: (err: Error) => void;
      const pendingEmailPromise = new Promise<boolean>((_resolve, reject) => {
        rejectEmail = reject;
      });
      const emailService = {
        sendOrderConfirmation: jest.fn().mockReturnValue(pendingEmailPromise),
      };
      const serviceWithEmail = new PaymentService(
        prisma as unknown as PrismaService,
        new PaymentProviderRegistry([provider]),
        configService as unknown as ConfigService,
        emailService as any,
      );
      const warnSpy = jest
        .spyOn((serviceWithEmail as any).logger, 'warn')
        .mockImplementation(() => undefined);

      const orderForEmail = baseValidOrder();
      const attempt = {
        id: 'att-email-async-1',
        orderId: orderForEmail.id,
        provider: 'iyzico',
        token: 'tok-email-async-1',
        conversationId: `${orderForEmail.id}:att-email-async-1`,
        status: PaymentAttemptStatus.INITIALIZED,
        price: 350,
        currency: 'TRY',
        expiresAt: new Date(Date.now() + 30 * 60_000),
      };
      const verification = {
        status: 'SUCCESS' as const,
        paymentStatus: 'SUCCESS',
        orderId: orderForEmail.id,
        basketId: orderForEmail.id,
        conversationId: attempt.conversationId,
        transactionId: 'iyz-tx-email-async-1',
        price: 350,
        paidPrice: 350,
        currency: 'TRY',
        fraudStatus: 1,
      };

      prisma.paymentAttempt.findUnique.mockResolvedValueOnce(attempt);
      prisma.order.findUnique.mockResolvedValueOnce(orderForEmail);
      tx.order.updateMany.mockResolvedValueOnce({ count: 1 });

      // E-posta henüz tamamlanmadan processVerificationResult dönmeli
      const res = await serviceWithEmail.processVerificationResult(
        verification,
        {
          source: 'callback',
          token: 'tok-email-async-1',
          providerKey: 'iyzico',
          ip: '198.51.100.1',
        },
      );

      expect(res.status).toBe('success');
      expect(emailService.sendOrderConfirmation).toHaveBeenCalledTimes(1);

      // E-posta reject olduğunda unhandled rejection oluşmamalı, warn loglanmalı
      rejectEmail(new Error('SMTP timeout'));
      await new Promise((resolve) => setImmediate(resolve));
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('SMTP timeout'),
      );
    });
  });

  describe('F1d - PaymentSettingsService integration & GET /payments/attempts', () => {
    it('uses PaymentSettingsService.cardPaymentAvailable in getPaymentConfig and rejects initializePayment with 400 when disabled', async () => {
      const paymentSettingsMock = {
        getSettings: jest.fn().mockResolvedValue({
          cardEnabled: false,
          activeProvider: 'iyzico',
          availableProviders: [
            { key: 'iyzico', label: 'iyzico', configured: true },
          ],
          cardPaymentAvailable: false,
        }),
      };

      const gatedService = new PaymentService(
        prisma as unknown as PrismaService,
        new PaymentProviderRegistry([provider]),
        configService as unknown as ConfigService,
        undefined,
        paymentSettingsMock as unknown as PaymentSettingsService,
      );

      await expect(gatedService.getPaymentConfig()).resolves.toEqual({
        cardPaymentEnabled: false,
      });

      await expect(
        gatedService.initializePayment('order-1', '127.0.0.1', {
          id: 'cust-1',
        }),
      ).rejects.toThrow(
        new BadRequestException('Kartla ödeme şu anda kullanılamıyor'),
      );
      expect(prisma.order.findUnique).not.toHaveBeenCalled();
    });

    it('listAttempts defaults to REFUND_REQUIRED + REFUND_IN_PROGRESS, paginates, and strips sensitive fields', async () => {
      const createdAt = new Date('2026-12-06T10:00:00.000Z');
      const updatedAt = new Date('2026-12-06T10:05:00.000Z');
      prisma.paymentAttempt.findMany.mockResolvedValueOnce([
        {
          id: 'att-refund-1',
          provider: 'iyzico',
          status: PaymentAttemptStatus.REFUND_REQUIRED,
          price: '250.50',
          paidPrice: '250.50',
          installment: 3,
          providerPaymentId: 'iyz-pay-77',
          errorMessage: 'Sağlayıcı yanıtı belirsiz',
          createdAt,
          updatedAt,
          rawResponse: { secret: 'must-not-leak' },
          token: 'secret-token',
          itemTransactions: [{ paymentTransactionId: 'tx-1' }],
          order: {
            id: 'ord-1',
            orderNumber: 'PM-20261206-00001',
            totalAmount: '250.50',
            status: OrderStatus.CONFIRMED,
            paymentStatus: PaymentStatus.COMPLETED,
            shippingAddress: null,
            customer: { firstName: 'Ayşe', lastName: 'Yılmaz' },
          },
        },
      ]);
      prisma.paymentAttempt.count.mockResolvedValueOnce(1);

      const res = await controller.listAttempts({ page: 1, limit: 20 });

      expect(prisma.paymentAttempt.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            status: {
              in: [
                PaymentAttemptStatus.REFUND_REQUIRED,
                PaymentAttemptStatus.REFUND_IN_PROGRESS,
              ],
            },
          },
          skip: 0,
          take: 20,
          orderBy: { createdAt: 'desc' },
        }),
      );
      expect(res).toEqual({
        data: [
          {
            id: 'att-refund-1',
            provider: 'iyzico',
            status: PaymentAttemptStatus.REFUND_REQUIRED,
            price: 250.5,
            paidPrice: 250.5,
            installment: 3,
            providerPaymentId: 'iyz-pay-77',
            errorMessage: 'Sağlayıcı yanıtı belirsiz',
            createdAt: createdAt.toISOString(),
            updatedAt: updatedAt.toISOString(),
            order: {
              id: 'ord-1',
              orderNumber: 'PM-20261206-00001',
              totalAmount: 250.5,
              status: OrderStatus.CONFIRMED,
              paymentStatus: PaymentStatus.COMPLETED,
              customerName: 'Ayşe Yılmaz',
            },
          },
        ],
        meta: {
          total: 1,
          page: 1,
          limit: 20,
          totalPages: 1,
          hasNextPage: false,
          hasPreviousPage: false,
        },
      });
      expect((res.data[0] as any).rawResponse).toBeUndefined();
      expect((res.data[0] as any).token).toBeUndefined();
      expect((res.data[0] as any).itemTransactions).toBeUndefined();
    });

    it('listAttempts filters by explicit status and enforces admin/manager roles via RolesGuard', async () => {
      prisma.paymentAttempt.findMany.mockResolvedValueOnce([]);
      prisma.paymentAttempt.count.mockResolvedValueOnce(0);

      await service.listAttempts({
        status: PaymentAttemptStatus.FAILED,
        page: 2,
        limit: 10,
      });

      expect(prisma.paymentAttempt.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { status: PaymentAttemptStatus.FAILED },
          skip: 10,
          take: 10,
        }),
      );

      const pipe = new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      });
      await expect(
        pipe.transform(
          { status: 'NOT_A_REAL_STATUS' },
          { type: 'query', metatype: PaymentAttemptsQueryDto },
        ),
      ).rejects.toThrow(BadRequestException);

      const rolesGuard = new RolesGuard(new Reflector());
      const handler = Object.getOwnPropertyDescriptor(
        PaymentController.prototype,
        'listAttempts',
      )?.value;
      const makeCtx = (roleName: string) =>
        ({
          getHandler: () => handler,
          getClass: () => PaymentController,
          switchToHttp: () => ({
            getRequest: () => ({
              user: { id: 'u1', role: { name: roleName } },
            }),
          }),
        }) as any;

      expect(rolesGuard.canActivate(makeCtx('admin'))).toBe(true);
      expect(rolesGuard.canActivate(makeCtx('manager'))).toBe(true);
      expect(rolesGuard.canActivate(makeCtx('staff'))).toBe(false);
    });
  });

  describe('F3g/F3h - reconcileOpenAttempts late charge recovery for CANCELLED orders with EXPIRED attempts', () => {
    it('(1) CANCELLED order + EXPIRED attempt + provider SUCCESS triggers reversal flow (cancelPayment -> refundPayment -> manual refund fallback) and tracks lateChargesReversed', async () => {
      const warnSpy = jest
        .spyOn((service as any).logger, 'warn')
        .mockImplementation(() => undefined);
      const recentUpdatedAt = new Date(Date.now() - 30 * 60_000);
      const expiredAttempt = {
        id: 'att-f3g-1',
        orderId: 'order-f3g-1',
        provider: 'iyzico',
        token: 'tok-f3g-1',
        conversationId: 'order-f3g-1:att-f3g-1',
        status: PaymentAttemptStatus.EXPIRED,
        price: 520,
        currency: 'TRY',
        expiresAt: new Date(Date.now() - 60_000),
        updatedAt: recentUpdatedAt,
      };
      const cancelledOrder = {
        id: 'order-f3g-1',
        orderNumber: 'PK-F3G-001',
        status: OrderStatus.CANCELLED,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 520,
        paidAmount: 0,
      };
      const successVerification = {
        status: 'SUCCESS' as const,
        paymentStatus: 'SUCCESS',
        orderId: 'order-f3g-1',
        basketId: 'order-f3g-1',
        conversationId: 'order-f3g-1:att-f3g-1',
        transactionId: 'iyz-pay-f3g-1',
        price: 520,
        paidPrice: 520,
        currency: 'TRY',
        itemTransactions: [
          {
            itemId: 'item-f3g-1',
            paymentTransactionId: 'ptx-f3g-1',
            price: 520,
          },
        ],
      };

      // 1a) Aynı gün iptal (cancelPayment) başarılı
      prisma.paymentAttempt.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([expiredAttempt]);
      provider.queryPayment.mockResolvedValueOnce(successVerification);
      prisma.order.findUnique.mockResolvedValueOnce(cancelledOrder);
      provider.cancelPayment.mockResolvedValueOnce({
        status: 'SUCCESS',
        providerRefId: 'cancel-ref-f3g-1',
      });

      const cancelSummary = await service.reconcileOpenAttempts();

      expect(cancelSummary).toEqual({
        scanned: 1,
        confirmed: 0,
        failed: 0,
        pending: 0,
        lateChargesReversed: 1,
      });
      expect(prisma.paymentAttempt.findMany).toHaveBeenNthCalledWith(3, {
        where: {
          status: PaymentAttemptStatus.EXPIRED,
          token: { not: null },
          provider: { in: ['iyzico'] },
          conversationId: { not: '' },
          expiresAt: { gte: expect.any(Date) },
          order: {
            status: OrderStatus.CANCELLED,
          },
        },
        orderBy: { expiresAt: 'asc' },
        take: 100,
      });
      expect(prisma.paymentAttempt.count).not.toHaveBeenCalled();
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('PK-F3G-001'),
      );
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('att-f3g-1'),
      );
      expect(provider.queryPayment).toHaveBeenCalledWith({
        reference: 'tok-f3g-1',
        conversationId: 'order-f3g-1:att-f3g-1',
      });
      expect(prisma.paymentAttempt.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: 'att-f3g-1',
            status: {
              in: [
                PaymentAttemptStatus.INITIALIZED,
                PaymentAttemptStatus.FAILED,
                PaymentAttemptStatus.EXPIRED,
              ],
            },
          },
          data: expect.objectContaining({
            status: PaymentAttemptStatus.REFUND_REQUIRED,
            providerPaymentId: 'iyz-pay-f3g-1',
          }),
        }),
      );
      expect(provider.cancelPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          paymentId: 'iyz-pay-f3g-1',
        }),
      );
      expect(prisma.paymentAttempt.update).toHaveBeenCalledWith({
        where: { id: 'att-f3g-1' },
        data: { status: PaymentAttemptStatus.CANCELLED },
      });
      expect(prisma.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          orderId: 'order-f3g-1',
          status: PaymentStatus.FAILED,
          notes: expect.stringContaining('OTOMATİK İPTAL EDİLDİ'),
        }),
      });
      expect(tx.order.updateMany).not.toHaveBeenCalled();

      // 1b) cancelPayment başarısızsa refundPayment fallback'i çalışır
      warnSpy.mockClear();
      provider.queryPayment.mockClear();
      provider.cancelPayment.mockClear();
      provider.refundPayment.mockClear();
      prisma.paymentAttempt.update.mockClear();
      prisma.payment.create.mockClear();

      prisma.paymentAttempt.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([expiredAttempt]);
      provider.queryPayment.mockResolvedValueOnce(successVerification);
      prisma.order.findUnique.mockResolvedValueOnce(cancelledOrder);
      provider.cancelPayment.mockResolvedValueOnce({
        status: 'FAILURE',
        errorMessage: 'Gün sonu geçti',
      });
      provider.refundPayment.mockResolvedValueOnce({
        status: 'SUCCESS',
        providerRefId: 'refund-ref-f3g-1',
      });

      const refundSummary = await service.reconcileOpenAttempts();

      expect(refundSummary).toEqual({
        scanned: 1,
        confirmed: 0,
        failed: 0,
        pending: 0,
        lateChargesReversed: 1,
      });
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('PK-F3G-001'),
      );
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('att-f3g-1'),
      );
      expect(provider.cancelPayment).toHaveBeenCalledTimes(1);
      expect(provider.refundPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          paymentTransactionId: 'ptx-f3g-1',
          amount: 520,
        }),
      );
      expect(prisma.paymentAttempt.update).toHaveBeenCalledWith({
        where: { id: 'att-f3g-1' },
        data: expect.objectContaining({
          status: PaymentAttemptStatus.REFUNDED,
        }),
      });
      expect(prisma.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          orderId: 'order-f3g-1',
          notes: expect.stringContaining('OTOMATİK İADE EDİLDİ'),
        }),
      });

      // 1c) Hem cancelPayment hem refundPayment başarısızsa MANUEL İADE GEREKLİ kaydı açılır (failed++ ve lateChargesReversed=0)
      provider.cancelPayment.mockClear();
      provider.refundPayment.mockClear();
      prisma.payment.create.mockClear();

      prisma.paymentAttempt.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([expiredAttempt]);
      provider.queryPayment.mockResolvedValueOnce(successVerification);
      prisma.order.findUnique.mockResolvedValueOnce(cancelledOrder);
      provider.cancelPayment.mockResolvedValueOnce({
        status: 'FAILURE',
        errorMessage: 'İptal başarısız',
      });
      provider.refundPayment.mockResolvedValueOnce({
        status: 'FAILURE',
        errorMessage: 'İade başarısız',
      });

      const manualSummary = await service.reconcileOpenAttempts();

      expect(manualSummary).toEqual({
        scanned: 1,
        confirmed: 0,
        failed: 1,
        pending: 0,
        lateChargesReversed: 0,
      });
      expect(prisma.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          orderId: 'order-f3g-1',
          status: PaymentStatus.FAILED,
          reference: 'failed:iyz-pay-f3g-1',
          notes: expect.stringContaining('MANUEL İADE GEREKLİ'),
        }),
      });
      warnSpy.mockRestore();
    });

    it('(2) CANCELLED order + EXPIRED attempt + provider FAILURE leaves attempt and payment records untouched', async () => {
      const expiredAttempt = {
        id: 'att-f3g-fail',
        orderId: 'order-f3g-fail',
        provider: 'iyzico',
        token: 'tok-f3g-fail',
        conversationId: 'order-f3g-fail:att-f3g-fail',
        status: PaymentAttemptStatus.EXPIRED,
        price: 300,
        currency: 'TRY',
        expiresAt: new Date(Date.now() - 60_000),
        updatedAt: new Date(Date.now() - 30 * 60_000),
      };
      const cancelledOrder = {
        id: 'order-f3g-fail',
        status: OrderStatus.CANCELLED,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 300,
        paidAmount: 0,
      };

      // Hem transactionId boş (bulunamadı) hem transactionId dolu (kart reddedildi) durumunda değişiklik olmamalı
      for (const txId of ['', 'iyz-declined-99']) {
        prisma.paymentAttempt.update.mockClear();
        prisma.paymentAttempt.updateMany.mockClear();
        prisma.payment.create.mockClear();
        provider.cancelPayment.mockClear();
        provider.refundPayment.mockClear();
        tx.order.updateMany.mockClear();

        prisma.paymentAttempt.findMany
          .mockResolvedValueOnce([])
          .mockResolvedValueOnce([])
          .mockResolvedValueOnce([expiredAttempt]);
        provider.queryPayment.mockResolvedValueOnce({
          status: 'FAILURE',
          paymentStatus: 'FAILURE',
          orderId: 'order-f3g-fail',
          basketId: 'order-f3g-fail',
          conversationId: 'order-f3g-fail:att-f3g-fail',
          transactionId: txId,
          errorMessage: txId ? 'Kart reddedildi' : 'Ödeme bulunamadı',
        });
        prisma.order.findUnique.mockResolvedValueOnce(cancelledOrder);

        const summary = await service.reconcileOpenAttempts();

        expect(summary).toEqual({
          scanned: 1,
          confirmed: 0,
          failed: 1,
          pending: 0,
          lateChargesReversed: 0,
        });
        expect(prisma.paymentAttempt.update).not.toHaveBeenCalled();
        expect(prisma.paymentAttempt.updateMany).not.toHaveBeenCalled();
        expect(prisma.payment.create).not.toHaveBeenCalled();
        expect(provider.cancelPayment).not.toHaveBeenCalled();
        expect(provider.refundPayment).not.toHaveBeenCalled();
        expect(tx.order.updateMany).not.toHaveBeenCalled();
      }
    });

    it('(3) EXPIRED attempts outside the 2-hour expiresAt grace window (e.g. expiresAt 3h ago) are excluded and not queried at provider', async () => {
      const expiresAt3hAgo = new Date(Date.now() - 3 * 60 * 60_000);
      const expiresAt1hAgo = new Date(Date.now() - 1 * 60 * 60_000);
      const expiresAtFuture = new Date(Date.now() + 20 * 60_000);
      const oldExpiredAttempt = {
        id: 'att-f3h-old',
        orderId: 'order-f3h-old',
        provider: 'iyzico',
        token: 'tok-f3h-old',
        conversationId: 'order-f3h-old:att-f3h-old',
        status: PaymentAttemptStatus.EXPIRED,
        price: 180,
        currency: 'TRY',
        expiresAt: expiresAt3hAgo,
        updatedAt: new Date(Date.now() - 10 * 60_000),
      };

      // DB filtresi simülasyonu: yalnızca expiresAt >= now - 2 saat olan kayıtlar döner
      // (müşteri iptalinde expiresAt gelecekte olsa bile kapsamda kalır)
      prisma.paymentAttempt.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockImplementationOnce(({ where, orderBy }) => {
          const threshold: Date = where.expiresAt.gte;
          expect(orderBy).toEqual({ expiresAt: 'asc' });
          expect(expiresAt3hAgo.getTime()).toBeLessThan(threshold.getTime());
          expect(expiresAt1hAgo.getTime()).toBeGreaterThan(threshold.getTime());
          expect(expiresAtFuture.getTime()).toBeGreaterThan(
            threshold.getTime(),
          );
          return Promise.resolve(
            [oldExpiredAttempt].filter(
              (item) => item.expiresAt.getTime() >= threshold.getTime(),
            ),
          );
        });

      const dbFilteredSummary = await service.reconcileOpenAttempts();
      expect(dbFilteredSummary).toEqual({
        scanned: 0,
        confirmed: 0,
        failed: 0,
        pending: 0,
        lateChargesReversed: 0,
      });
      expect(provider.queryPayment).not.toHaveBeenCalled();

      // Savunma katmanı: pencere dışı kayıt dönse bile sağlayıcı sorgulanmaz
      prisma.paymentAttempt.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([oldExpiredAttempt]);

      const guardSummary = await service.reconcileOpenAttempts();
      expect(guardSummary).toEqual({
        scanned: 0,
        confirmed: 0,
        failed: 0,
        pending: 0,
        lateChargesReversed: 0,
      });
      expect(provider.queryPayment).not.toHaveBeenCalled();
    });

    it('(4) INITIALIZED open attempts reconciliation behavior remains intact alongside CANCELLED+EXPIRED recovery', async () => {
      const openSuccessAttempt = {
        id: 'att-f3g-init-ok',
        orderId: 'order-f3g-init-ok',
        provider: 'iyzico',
        token: 'tok-f3g-init-ok',
        conversationId: 'order-f3g-init-ok:att-f3g-init-ok',
        status: PaymentAttemptStatus.INITIALIZED,
        price: 400,
        currency: 'TRY',
        expiresAt: new Date(Date.now() - 60_000),
      };
      const openFailedAttempt = {
        id: 'att-f3g-init-fail',
        orderId: 'order-f3g-init-fail',
        provider: 'iyzico',
        token: 'tok-f3g-init-fail',
        conversationId: 'order-f3g-init-fail:att-f3g-init-fail',
        status: PaymentAttemptStatus.INITIALIZED,
        price: 250,
        currency: 'TRY',
        expiresAt: new Date(Date.now() - 60_000),
      };
      const cancelledExpiredAttempt = {
        id: 'att-f3g-cancelled-late',
        orderId: 'order-f3g-cancelled-late',
        provider: 'iyzico',
        token: 'tok-f3g-cancelled-late',
        conversationId: 'order-f3g-cancelled-late:att-f3g-cancelled-late',
        status: PaymentAttemptStatus.EXPIRED,
        price: 310,
        currency: 'TRY',
        expiresAt: new Date(Date.now() - 10 * 60_000),
        updatedAt: new Date(Date.now() - 5 * 60_000),
      };

      prisma.paymentAttempt.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([openSuccessAttempt, openFailedAttempt])
        .mockResolvedValueOnce([cancelledExpiredAttempt]);

      provider.queryPayment
        .mockResolvedValueOnce({
          status: 'SUCCESS',
          paymentStatus: 'SUCCESS',
          orderId: 'order-f3g-init-ok',
          basketId: 'order-f3g-init-ok',
          conversationId: 'order-f3g-init-ok:att-f3g-init-ok',
          transactionId: 'iyz-pay-init-ok',
          price: 400,
          paidPrice: 400,
          currency: 'TRY',
        })
        .mockResolvedValueOnce({
          status: 'FAILURE',
          paymentStatus: 'FAILURE',
          orderId: 'order-f3g-init-fail',
          basketId: 'order-f3g-init-fail',
          conversationId: 'order-f3g-init-fail:att-f3g-init-fail',
          transactionId: '',
          errorMessage: 'Ödeme bulunamadı',
        })
        .mockResolvedValueOnce({
          status: 'SUCCESS',
          paymentStatus: 'SUCCESS',
          orderId: 'order-f3g-cancelled-late',
          basketId: 'order-f3g-cancelled-late',
          conversationId: 'order-f3g-cancelled-late:att-f3g-cancelled-late',
          transactionId: 'iyz-pay-cancelled-late',
          price: 310,
          paidPrice: 310,
          currency: 'TRY',
        });

      prisma.order.findUnique
        .mockResolvedValueOnce({
          id: 'order-f3g-init-ok',
          status: OrderStatus.PENDING,
          paymentStatus: PaymentStatus.PENDING,
          totalAmount: 400,
          paidAmount: 0,
        })
        .mockResolvedValueOnce({
          id: 'order-f3g-init-fail',
          status: OrderStatus.PENDING,
          paymentStatus: PaymentStatus.PENDING,
          totalAmount: 250,
          paidAmount: 0,
        })
        .mockResolvedValueOnce({
          id: 'order-f3g-cancelled-late',
          orderNumber: 'PK-F3G-LATE',
          status: OrderStatus.CANCELLED,
          paymentStatus: PaymentStatus.PENDING,
          totalAmount: 310,
          paidAmount: 0,
        });

      provider.cancelPayment.mockResolvedValueOnce({
        status: 'SUCCESS',
        providerRefId: 'cancel-ref-f3g-late',
      });

      const summary = await service.reconcileOpenAttempts();

      expect(summary).toEqual({
        scanned: 3,
        confirmed: 1,
        failed: 1,
        pending: 0,
        lateChargesReversed: 1,
      });
      // INITIALIZED başarılı deneme siparişi onaylar
      expect(tx.order.updateMany).toHaveBeenCalledTimes(1);
      expect(tx.order.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ id: 'order-f3g-init-ok' }),
          data: expect.objectContaining({
            status: OrderStatus.CONFIRMED,
            paymentStatus: PaymentStatus.COMPLETED,
          }),
        }),
      );
      // Süresi dolmuş INITIALIZED başarısız deneme EXPIRED olur
      expect(prisma.paymentAttempt.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: 'att-f3g-init-fail',
            status: PaymentAttemptStatus.INITIALIZED,
          },
          data: expect.objectContaining({
            status: PaymentAttemptStatus.EXPIRED,
          }),
        }),
      );
      // İptal edilmiş siparişteki EXPIRED geç tahsilat otomatik iptal edilir
      expect(provider.cancelPayment).toHaveBeenCalledTimes(1);
      expect(provider.cancelPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          paymentId: 'iyz-pay-cancelled-late',
        }),
      );
    });

    it('(5) CANCELLED order + EXPIRED attempt + provider pending leaves attempt and payment untouched', async () => {
      const expiredAttempt = {
        id: 'att-f3h-pending',
        orderId: 'order-f3h-pending',
        provider: 'iyzico',
        token: 'tok-f3h-pending',
        conversationId: 'order-f3h-pending:att-f3h-pending',
        status: PaymentAttemptStatus.EXPIRED,
        price: 420,
        currency: 'TRY',
        expiresAt: new Date(Date.now() - 15 * 60_000),
        updatedAt: new Date(Date.now() - 15 * 60_000),
      };

      prisma.paymentAttempt.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([expiredAttempt]);
      provider.queryPayment.mockResolvedValueOnce({
        status: 'FAILURE',
        paymentStatus: 'PENDING',
        pending: true,
        orderId: 'order-f3h-pending',
        basketId: 'order-f3h-pending',
        conversationId: 'order-f3h-pending:att-f3h-pending',
        transactionId: 'iyz-pending-tx-1',
        errorMessage: 'Sağlayıcı yanıtı beklemede',
      });

      const summary = await service.reconcileOpenAttempts();

      expect(summary).toEqual({
        scanned: 1,
        confirmed: 0,
        failed: 0,
        pending: 1,
        lateChargesReversed: 0,
      });
      expect(prisma.paymentAttempt.update).not.toHaveBeenCalled();
      expect(prisma.paymentAttempt.updateMany).not.toHaveBeenCalled();
      expect(prisma.payment.create).not.toHaveBeenCalled();
      expect(provider.cancelPayment).not.toHaveBeenCalled();
      expect(provider.refundPayment).not.toHaveBeenCalled();
      expect(tx.order.updateMany).not.toHaveBeenCalled();
    });

    it('(6) claim race loser on EXPIRED late charge does not invoke provider cancelPayment/refundPayment again', async () => {
      const expiredAttempt = {
        id: 'att-f3h-race',
        orderId: 'order-f3h-race',
        provider: 'iyzico',
        token: 'tok-f3h-race',
        conversationId: 'order-f3h-race:att-f3h-race',
        status: PaymentAttemptStatus.EXPIRED,
        price: 610,
        currency: 'TRY',
        expiresAt: new Date(Date.now() - 10 * 60_000),
        updatedAt: new Date(Date.now() - 10 * 60_000),
      };
      const cancelledOrder = {
        id: 'order-f3h-race',
        orderNumber: 'PK-F3H-RACE',
        status: OrderStatus.CANCELLED,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 610,
        paidAmount: 0,
      };
      const successVerification = {
        status: 'SUCCESS' as const,
        paymentStatus: 'SUCCESS',
        orderId: 'order-f3h-race',
        basketId: 'order-f3h-race',
        conversationId: 'order-f3h-race:att-f3h-race',
        transactionId: 'iyz-pay-race-1',
        price: 610,
        paidPrice: 610,
        currency: 'TRY',
      };

      // Kazanan taraf denemeyi zaten REFUND_REQUIRED / CANCELLED olarak devralmış olsun
      for (const winnerStatus of [
        PaymentAttemptStatus.REFUND_REQUIRED,
        PaymentAttemptStatus.CANCELLED,
      ]) {
        provider.cancelPayment.mockClear();
        provider.refundPayment.mockClear();
        prisma.payment.create.mockClear();

        prisma.paymentAttempt.findMany
          .mockResolvedValueOnce([])
          .mockResolvedValueOnce([])
          .mockResolvedValueOnce([expiredAttempt]);
        provider.queryPayment.mockResolvedValueOnce(successVerification);
        prisma.order.findUnique.mockResolvedValueOnce(cancelledOrder);
        // Atomik claim yarışını kaybeder (count: 0)
        prisma.paymentAttempt.updateMany.mockResolvedValueOnce({ count: 0 });
        prisma.paymentAttempt.findUnique.mockResolvedValueOnce({
          ...expiredAttempt,
          status: winnerStatus,
          providerPaymentId: 'iyz-pay-race-1',
        });

        const summary = await service.reconcileOpenAttempts();

        expect(summary).toEqual({
          scanned: 1,
          confirmed: 0,
          failed: 1,
          pending: 0,
          lateChargesReversed: 0,
        });
        expect(provider.cancelPayment).not.toHaveBeenCalled();
        expect(provider.refundPayment).not.toHaveBeenCalled();
        expect(prisma.payment.create).not.toHaveBeenCalled();
      }
    });

    it('(7) logs warning via count query only when late-charge batch is full and total candidates exceed batch size', async () => {
      const warnSpy = jest
        .spyOn((service as any).logger, 'warn')
        .mockImplementation(() => undefined);

      // 100 adaylık dolu batch (token'ı boş bırakarak döngüde hızlıca atlanmasını sağla)
      const fullBatch = Array.from({ length: 100 }, (_, i) => ({
        id: `att-f3h-batch-${i}`,
        orderId: `order-f3h-batch-${i}`,
        provider: 'iyzico',
        token: '',
        conversationId: `order-f3h-batch-${i}:att-f3h-batch-${i}`,
        status: PaymentAttemptStatus.EXPIRED,
        price: 100,
        currency: 'TRY',
        expiresAt: new Date(Date.now() - 5 * 60_000),
      }));

      prisma.paymentAttempt.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce(fullBatch);
      prisma.paymentAttempt.count.mockResolvedValueOnce(125);

      await service.reconcileOpenAttempts();

      expect(prisma.paymentAttempt.count).toHaveBeenCalledTimes(1);
      expect(prisma.paymentAttempt.count).toHaveBeenCalledWith({
        where: {
          status: PaymentAttemptStatus.EXPIRED,
          token: { not: null },
          provider: { in: ['iyzico'] },
          conversationId: { not: '' },
          expiresAt: { gte: expect.any(Date) },
          order: {
            status: OrderStatus.CANCELLED,
          },
        },
      });
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('toplam=125'),
      );
      warnSpy.mockRestore();
    });
  });
});
