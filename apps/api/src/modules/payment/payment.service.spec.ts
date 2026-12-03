import {
  BadRequestException,
  ForbiddenException,
  HttpStatus,
  ServiceUnavailableException,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OrderStatus, PaymentMethod, PaymentStatus } from '@prisma/client';
import type { Request, Response } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { InitializePaymentDto, PaymentCallbackDto } from './dto';
import { PaymentController } from './payment.controller';
import { PaymentService } from './payment.service';
import { PaymentCallbackExceptionFilter } from './filters/payment-callback-exception.filter';
import { IyzicoPaymentProvider } from './providers/iyzico.payment.provider';
import { PaymentProvider } from './providers/payment.provider.interface';
import { validate as validateEnv } from '../../config/env.validation';

describe('PaymentService, PaymentController & IyzicoPaymentProvider (C1, L5, D2)', () => {
  let service: PaymentService;
  let controller: PaymentController;
  let provider: jest.Mocked<PaymentProvider>;
  let configService: { get: jest.Mock };
  let tx: {
    order: { updateMany: jest.Mock };
    payment: { findFirst: jest.Mock; update: jest.Mock; create: jest.Mock };
  };
  let prisma: {
    order: { findUnique: jest.Mock; update: jest.Mock };
    payment: { create: jest.Mock; findFirst: jest.Mock };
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
    };

    prisma = {
      order: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      payment: {
        create: jest.fn().mockResolvedValue({ id: 'pay-failed-1' }),
        findFirst: jest.fn().mockResolvedValue(null),
      },
      $transaction: jest.fn((cb: (client: typeof tx) => Promise<unknown>) =>
        cb(tx),
      ),
    };

    provider = {
      isConfigured: jest.fn().mockReturnValue(true),
      initializePayment: jest.fn().mockResolvedValue({
        status: 'SUCCESS',
        token: 'iyz-cf-token-1',
        paymentPageUrl:
          'https://sandbox-cpp.iyzipay.com?token=iyz-cf-token-1',
      }),
      handleCallback: jest.fn(),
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
      provider,
      configService as unknown as ConfigService,
    );
    controller = new PaymentController(service);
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
        unconfigured.handleCallback({ token: 'tok-1' }),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);
    });

    it('initializes Checkout Form via checkoutFormInitialize.create (no direct card payment.create)', async () => {
      const mockClient = {
        checkoutFormInitialize: {
          create: jest.fn((_req, cb) =>
            cb(null, {
              status: 'success',
              token: 'cf-tok-123',
              paymentPageUrl: 'https://sandbox-cpp.iyzipay.com?token=cf-tok-123',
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
        price: 250.5,
        paidPrice: 250.5,
        currency: 'TRY',
        callbackUrl: 'https://api.peykermoda.com/api/payments/callback',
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
          conversationId: 'order-cf-1',
          basketId: 'order-cf-1',
          price: '250.50',
          paidPrice: '250.50',
          currency: 'TRY',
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
        token: 'cf-tok-123',
        paymentPageUrl: 'https://sandbox-cpp.iyzipay.com?token=cf-tok-123',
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
        token: 'tok-valid',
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
        service.processCallback({ token: 'tok-1' }),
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

      const res = await service.processCallback({
        token: 'tok-123',
        // İstemcinin sahte conversationId / status göndermesi dikkate alınmaz
        conversationId: 'forged-other-order',
        status: 'failure',
      });

      expect(provider.handleCallback).toHaveBeenCalledWith({
        token: 'tok-123',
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

      const res = await service.processCallback({ token: 'tok-dup' });

      expect(res.status).toBe('success');
      expect(prisma.payment.findFirst).toHaveBeenCalledWith({
        where: {
          orderId: 'order-1',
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

      const res = await service.processCallback({ token: 'tok-other' });

      expect(res.status).toBe('failure');
      expect(res.message).toMatch(/manuel iade/i);
      expect(prisma.payment.findFirst).toHaveBeenCalledWith({
        where: {
          orderId: 'order-paid-other',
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
          reference: 'iyz-tx-new',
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

      const res = await service.processCallback({ token: 'tok-low' });

      expect(res.status).toBe('failure');
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.order.update).not.toHaveBeenCalled();
      expect(prisma.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          orderId: 'order-1',
          status: PaymentStatus.FAILED,
          method: PaymentMethod.CREDIT_CARD,
          reference: 'iyz-tx-low',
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

      const res = await service.processCallback({ token: 'tok-usd' });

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

      const res = await service.processCallback({ token: 'tok-mis' });

      expect(res.status).toBe('failure');
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.order.update).not.toHaveBeenCalled();
    });

    it('never cancels the order when provider reports FAILURE', async () => {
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

      const res = await service.processCallback({ token: 'tok-fail' });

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
      });
      expect(provider.initializePayment).toHaveBeenCalledWith(
        expect.objectContaining({
          orderId: 'order-1',
          price: 200,
          paidPrice: 200,
          currency: 'TRY',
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
        items: [],
      });

      const res = await service.initializePayment('order-1', '127.0.0.1', {
        id: 'staff-1',
        email: 'staff@peyker.com',
        roleName: 'staff',
      });

      expect(res).toEqual({
        token: 'iyz-cf-token-1',
        paymentPageUrl: 'https://sandbox-cpp.iyzipay.com?token=iyz-cf-token-1',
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
        items: [],
      });
      provider.initializePayment.mockResolvedValue({
        status: 'FAILURE',
        errorMessage: 'İyzico hata verdi',
      });

      await expect(
        service.initializePayment('order-1', '127.0.0.1', {
          id: 'cust-owner',
        }),
      ).rejects.toThrow('İyzico hata verdi');
    });
  });

  describe('#3, #5, #8 - payment config, concurrent cancel refund guard & callback redirects', () => {
    it('GET /payments/config reports cardPaymentEnabled based on provider configuration', () => {
      provider.isConfigured.mockReturnValue(true);
      expect(controller.getConfig()).toEqual({ cardPaymentEnabled: true });

      provider.isConfigured.mockReturnValue(false);
      expect(controller.getConfig()).toEqual({ cardPaymentEnabled: false });
    });

    it('env validation allows empty strings for API_PUBLIC_URL and STOREFRONT_URL (docker-compose optional vars)', () => {
      const validated = validateEnv({
        NODE_ENV: 'development',
        JWT_SECRET: 'a'.repeat(64),
        DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
        API_PUBLIC_URL: '',
        STOREFRONT_URL: '',
      });
      expect(validated.API_PUBLIC_URL).toBeUndefined();
      expect(validated.STOREFRONT_URL).toBeUndefined();
    });

    it('#5 - cannot revive concurrently cancelled order; logs and records manual refund needed payment row', async () => {
      provider.handleCallback.mockResolvedValue({
        status: 'SUCCESS',
        paymentStatus: 'SUCCESS',
        orderId: 'order-race-1',
        basketId: 'order-race-1',
        conversationId: 'order-race-1',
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

      const res = await service.processCallback({ token: 'tok-race' });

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
          reference: 'iyz-tx-race',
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

      const res = await service.processCallback({ token: 'tok-can' });

      expect(res.status).toBe('failure');
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          orderId: 'order-can-1',
          amount: 180,
          status: PaymentStatus.FAILED,
          reference: 'iyz-tx-can',
          notes: expect.stringMatching(/MANUEL İADE GEREKLİ/i),
        }),
      });
    });

    it('D5 - replay on CANCELLED order with existing payment row for same provider reference skips creating a new row', async () => {
      provider.handleCallback.mockResolvedValue({
        status: 'SUCCESS',
        paymentStatus: 'SUCCESS',
        orderId: 'order-can-replay',
        basketId: 'order-can-replay',
        conversationId: 'order-can-replay',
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
      prisma.payment.findFirst.mockResolvedValue({
        id: 'pay-existing-1',
        orderId: 'order-can-replay',
        status: PaymentStatus.FAILED,
        reference: 'iyz-tx-can-replay',
      });

      const res = await service.processCallback({ token: 'tok-can-replay' });

      expect(res.status).toBe('failure');
      expect(res.message).toMatch(/manuel iade/i);
      expect(res.orderId).toBe('order-can-replay');
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.payment.findFirst).toHaveBeenCalledWith({
        where: {
          orderId: 'order-can-replay',
          reference: 'iyz-tx-can-replay',
        },
      });
      expect(prisma.payment.create).not.toHaveBeenCalled();
    });

    it('D5 - replay on REFUNDED order with existing payment row for same provider reference skips creating a new row', async () => {
      provider.handleCallback.mockResolvedValue({
        status: 'SUCCESS',
        paymentStatus: 'SUCCESS',
        orderId: 'order-ref-replay',
        basketId: 'order-ref-replay',
        conversationId: 'order-ref-replay',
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
      prisma.payment.findFirst.mockResolvedValue({
        id: 'pay-refunded-1',
        orderId: 'order-ref-replay',
        status: PaymentStatus.REFUNDED,
        reference: 'iyz-tx-ref-replay',
      });

      const res = await service.processCallback({ token: 'tok-ref-replay' });

      expect(res.status).toBe('failure');
      expect(res.message).toMatch(/manuel iade/i);
      expect(res.orderId).toBe('order-ref-replay');
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.payment.create).not.toHaveBeenCalled();
    });

    it('D5 - replay after concurrent race (!txResult.updated) skips creating duplicate manual refund row when reference already exists', async () => {
      provider.handleCallback.mockResolvedValue({
        status: 'SUCCESS',
        paymentStatus: 'SUCCESS',
        orderId: 'order-race-replay',
        basketId: 'order-race-replay',
        conversationId: 'order-race-replay',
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
      prisma.payment.findFirst.mockResolvedValue({
        id: 'pay-existing-race',
        orderId: 'order-race-replay',
        status: PaymentStatus.FAILED,
        reference: 'iyz-tx-race-replay',
      });

      const res = await service.processCallback({ token: 'tok-race-replay' });

      expect(res.status).toBe('failure');
      expect(res.message).toMatch(/manuel iade/i);
      expect(prisma.payment.create).not.toHaveBeenCalled();
    });

    it('#8 - browser callback redirects 302 on missing token and unconfigured provider; JSON Accept gets JSON error', async () => {
      // Missing token -> browser gets 302 redirect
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
});
