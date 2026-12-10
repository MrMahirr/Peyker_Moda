import {
  BadRequestException,
  HttpStatus,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  OrderStatus,
  PaymentAttemptStatus,
  PaymentStatus,
} from '@prisma/client';
import type { Request, Response } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { PaymentSettingsService } from '../settings/payment-settings.service';
import { PaymentController } from './payment.controller';
import { PaymentService } from './payment.service';
import { IyzicoPaymentProvider } from './providers/iyzico.payment.provider';
import { PaymentProviderRegistry } from './providers/payment-provider.registry';
import type {
  PaymentCallbackVerificationResult,
  PaymentProvider,
} from './providers/payment.provider.interface';

type FakeProvider = jest.Mocked<PaymentProvider>;

function createFakeProvider(
  key: string,
  callbackResponse: PaymentProvider['callbackResponse'] = 'redirect',
): FakeProvider {
  return {
    key,
    label: key,
    callbackResponse,
    callbackRequiresAttemptLookup: key === 'paytr',
    isConfigured: jest.fn().mockReturnValue(true),
    initializePayment: jest.fn().mockResolvedValue({
      status: 'SUCCESS',
      reference: `${key}-ref-1`,
      presentation: { kind: 'redirect', url: `https://pay.example/${key}` },
    }),
    handleCallback: jest.fn(),
    queryPayment: jest.fn(),
    cancelPayment: jest.fn().mockResolvedValue({
      status: 'FAILURE',
      errorMessage: 'NOT_SUPPORTED',
    }),
    refundPayment: jest.fn().mockResolvedValue({
      status: 'SUCCESS',
      providerRefId: 'refund-ref-1',
    }),
    verifyWebhookSignature: jest.fn().mockReturnValue(true),
  };
}

function createResponseMock() {
  return {
    redirect: jest.fn(),
    status: jest.fn().mockReturnThis(),
    json: jest.fn(),
    type: jest.fn().mockReturnThis(),
    send: jest.fn(),
  };
}

const failureVerification = (
  overrides: Partial<PaymentCallbackVerificationResult> = {},
): PaymentCallbackVerificationResult => ({
  status: 'FAILURE',
  orderId: '',
  transactionId: '',
  errorMessage: 'Ödeme başarısız',
  ...overrides,
});

describe('PaymentService & PaymentController — çok sağlayıcılı altyapı (Faz 7a)', () => {
  let iyzico: FakeProvider;
  let paytr: FakeProvider;
  let registry: PaymentProviderRegistry;
  let service: PaymentService;
  let controller: PaymentController;
  let settingsMock: { getSettings: jest.Mock };
  let errorSpy: jest.SpyInstance;
  let prisma: {
    order: { findUnique: jest.Mock; update: jest.Mock };
    payment: { create: jest.Mock; findFirst: jest.Mock };
    paymentAttempt: {
      create: jest.Mock;
      findUnique: jest.Mock;
      findFirst: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
      groupBy: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    $transaction: jest.Mock;
  };

  const ownerOrder = () => ({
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
  const owner = {
    id: 'cust-owner',
    email: 'owner@example.com',
    firstName: 'Ayşe',
    lastName: 'Yılmaz',
  };

  const setActiveProvider = (key: string) =>
    settingsMock.getSettings.mockResolvedValue({
      cardEnabled: true,
      activeProvider: key,
      availableProviders: [],
      cardPaymentAvailable: true,
    });

  beforeEach(() => {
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
        groupBy: jest.fn().mockResolvedValue([]),
        update: jest.fn().mockResolvedValue({}),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: jest.fn(),
    };

    iyzico = createFakeProvider('iyzico');
    paytr = createFakeProvider('paytr', 'plain-ok');
    registry = new PaymentProviderRegistry([iyzico, paytr]);

    settingsMock = { getSettings: jest.fn() };
    setActiveProvider('iyzico');

    const configService = {
      get: jest.fn((key: string) => {
        if (key === 'app.apiPublicUrl') return 'https://api.peykermoda.com';
        if (key === 'app.apiPrefix') return 'api';
        if (key === 'app.storefrontUrl') return 'https://peykermoda.com';
        return undefined;
      }),
    };

    service = new PaymentService(
      prisma as unknown as PrismaService,
      registry,
      configService as unknown as ConfigService,
      undefined,
      settingsMock as unknown as PaymentSettingsService,
    );
    controller = new PaymentController(service);

    errorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('initializePayment — aktif sağlayıcı', () => {
    it('uses the active provider from settings: attempt.provider, token=reference and backward-compatible paymentPageUrl for redirect', async () => {
      prisma.order.findUnique.mockResolvedValue(ownerOrder());

      const res = await service.initializePayment('order-1', '10.0.0.1', owner);

      expect(iyzico.initializePayment).toHaveBeenCalledTimes(1);
      expect(paytr.initializePayment).not.toHaveBeenCalled();
      expect(prisma.paymentAttempt.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ provider: 'iyzico' }),
      });
      expect(prisma.paymentAttempt.update).toHaveBeenCalledWith({
        where: { id: expect.any(String) },
        data: expect.objectContaining({ token: 'iyzico-ref-1' }),
      });
      expect(res).toEqual({
        token: 'iyzico-ref-1',
        paymentPageUrl: 'https://pay.example/iyzico',
        presentation: { kind: 'redirect', url: 'https://pay.example/iyzico' },
      });
    });

    it('does not expose paymentPageUrl for non-redirect presentations and does not send installments to non-iyzico providers', async () => {
      setActiveProvider('paytr');
      paytr.initializePayment.mockResolvedValue({
        status: 'SUCCESS',
        reference: 'paytr-ref-9',
        presentation: { kind: 'iframe', url: 'https://pay.example/iframe/9' },
      });
      prisma.order.findUnique.mockResolvedValue(ownerOrder());

      const res = await service.initializePayment('order-1', '10.0.0.1', owner);

      expect(prisma.paymentAttempt.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ provider: 'paytr' }),
      });
      expect(paytr.initializePayment).toHaveBeenCalledWith(
        expect.objectContaining({ enabledInstallments: undefined }),
      );
      expect(res.token).toBe('paytr-ref-9');
      expect(res.paymentPageUrl).toBeUndefined();
      expect(res.presentation).toEqual({
        kind: 'iframe',
        url: 'https://pay.example/iframe/9',
      });
    });

    it('sends enabledInstallments only to iyzico', async () => {
      prisma.order.findUnique.mockResolvedValue(ownerOrder());

      await service.initializePayment('order-1', '10.0.0.1', owner);

      expect(iyzico.initializePayment).toHaveBeenCalledWith(
        expect.objectContaining({ enabledInstallments: [1] }),
      );
    });

    it('PayTR callback marks the order paid once and accepts installment total above payment_amount', async () => {
      const merchantOid = 'PM550e8400e29b41d4a716446655440000';
      const attempt = {
        id: 'att-paytr-1',
        orderId: 'order-1',
        provider: 'paytr',
        token: merchantOid,
        conversationId: 'order-1:att-paytr-1',
        status: PaymentAttemptStatus.INITIALIZED,
        expiresAt: new Date(Date.now() + 20 * 60_000),
      };
      paytr.handleCallback.mockResolvedValue({
        status: 'SUCCESS',
        paymentStatus: 'SUCCESS',
        reference: merchantOid,
        orderId: '',
        transactionId: merchantOid,
        price: 200,
        paidPrice: 220,
        currency: 'TRY',
        itemTransactions: [
          {
            itemId: merchantOid,
            paymentTransactionId: merchantOid,
            price: 220,
          },
        ],
      });
      prisma.paymentAttempt.findUnique.mockResolvedValue(attempt);
      prisma.order.findUnique
        .mockResolvedValueOnce(ownerOrder())
        .mockResolvedValueOnce({
          ...ownerOrder(),
          status: OrderStatus.CONFIRMED,
          paymentStatus: PaymentStatus.COMPLETED,
        });

      const tx = {
        order: {
          updateMany: jest
            .fn()
            .mockResolvedValueOnce({ count: 1 })
            .mockResolvedValueOnce({ count: 0 }),
        },
        payment: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ id: 'payment-paytr-1' }),
          update: jest.fn(),
        },
        paymentAttempt: {
          updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        },
      };
      prisma.$transaction.mockImplementation(
        (callback: (transaction: typeof tx) => unknown) => callback(tx),
      );
      prisma.payment.findFirst.mockResolvedValue({ id: 'payment-paytr-1' });

      const first = await service.processCallback(
        'paytr',
        { merchant_oid: merchantOid },
        {},
        '203.0.113.5',
      );
      const replay = await service.processCallback(
        'paytr',
        { merchant_oid: merchantOid },
        {},
        '203.0.113.5',
      );

      expect(first).toMatchObject({ status: 'success', orderId: 'order-1' });
      expect(replay).toMatchObject({ status: 'success', orderId: 'order-1' });
      expect(tx.order.updateMany).toHaveBeenCalledTimes(2);
      expect(tx.payment.create).toHaveBeenCalledTimes(1);
      expect(tx.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          amount: 200,
          paidPrice: 220,
          provider: 'paytr',
        }),
      });
    });

    it('marks the attempt FAILED when the provider returns SUCCESS without reference or presentation', async () => {
      prisma.order.findUnique.mockResolvedValue(ownerOrder());
      iyzico.initializePayment.mockResolvedValue({
        status: 'SUCCESS',
        reference: 'iyzico-ref-only',
      });

      await expect(
        service.initializePayment('order-1', '10.0.0.1', owner),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.paymentAttempt.update).toHaveBeenCalledWith({
        where: { id: expect.any(String) },
        data: expect.objectContaining({ status: PaymentAttemptStatus.FAILED }),
      });
    });

    it('throws ServiceUnavailableException when the active provider is not configured, without creating an attempt', async () => {
      iyzico.isConfigured.mockReturnValue(false);
      prisma.order.findUnique.mockResolvedValue(ownerOrder());

      await expect(
        service.initializePayment('order-1', '10.0.0.1', owner),
      ).rejects.toThrow(
        new ServiceUnavailableException('Ödeme sağlayıcısı yapılandırılmamış'),
      );
      expect(prisma.paymentAttempt.create).not.toHaveBeenCalled();
      expect(iyzico.initializePayment).not.toHaveBeenCalled();
    });

    it('routes new attempts to the new provider after the active provider changes, while refunding the old attempt via the old provider', async () => {
      prisma.order.findUnique.mockResolvedValue(ownerOrder());

      await service.initializePayment('order-1', '10.0.0.1', owner);
      setActiveProvider('paytr');
      await service.initializePayment('order-1', '10.0.0.1', owner);

      expect(iyzico.initializePayment).toHaveBeenCalledTimes(1);
      expect(paytr.initializePayment).toHaveBeenCalledTimes(1);
      expect(prisma.paymentAttempt.create).toHaveBeenNthCalledWith(1, {
        data: expect.objectContaining({ provider: 'iyzico' }),
      });
      expect(prisma.paymentAttempt.create).toHaveBeenNthCalledWith(2, {
        data: expect.objectContaining({ provider: 'paytr' }),
      });

      // Aktif sağlayıcı artık paytr; eski (iyzico) denemenin iadesi iyzico'ya gitmeli
      prisma.paymentAttempt.findUnique.mockResolvedValueOnce({
        id: 'att-old-iyzico',
        orderId: 'order-1',
        provider: 'iyzico',
        status: PaymentAttemptStatus.SUCCEEDED,
        providerPaymentId: 'iyz-pay-1',
        refundedTransactionIds: null,
        itemTransactions: null,
      });
      iyzico.cancelPayment.mockResolvedValueOnce({
        status: 'SUCCESS',
        providerRefId: 'iyz-cancel-1',
      });

      const refund = await service.refundOrderCardPayment({
        orderId: 'order-1',
        providerPaymentId: 'iyz-pay-1',
        attemptId: 'att-old-iyzico',
        amount: 200,
      });

      expect(refund).toEqual({
        status: 'SUCCESS',
        action: 'CANCELLED',
        provider: 'iyzico',
        providerRefId: 'iyz-cancel-1',
      });
      expect(iyzico.cancelPayment).toHaveBeenCalledTimes(1);
      expect(paytr.cancelPayment).not.toHaveBeenCalled();
      expect(paytr.refundPayment).not.toHaveBeenCalled();
    });
  });

  describe('kayıtlı olmayan / yapılandırılmamış attempt.provider — başka sağlayıcıya GİTMEZ', () => {
    const alarmCalls = () =>
      errorSpy.mock.calls.filter(
        ([message]) =>
          typeof message === 'string' && message.startsWith('ALARM'),
      );

    it.each([
      ['kayıtlı değil', 'ghost'],
      ['yapılandırılmamış', 'paytr'],
    ])(
      'reconcileOpenAttempts skips an attempt whose provider is %s, logs ALARM and never queries another provider',
      async (_label, providerKey) => {
        paytr.isConfigured.mockReturnValue(false);
        prisma.paymentAttempt.findMany
          .mockResolvedValueOnce([])
          .mockResolvedValueOnce([
            {
              id: 'att-orphan',
              orderId: 'order-1',
              provider: providerKey,
              token: 'tok-orphan',
              conversationId: 'order-1:att-orphan',
              status: PaymentAttemptStatus.INITIALIZED,
              expiresAt: new Date(Date.now() - 60_000),
            },
          ])
          .mockResolvedValueOnce([]);

        const summary = await service.reconcileOpenAttempts();

        expect(summary).toEqual({
          scanned: 1,
          confirmed: 0,
          failed: 0,
          pending: 1,
          lateChargesReversed: 0,
        });
        expect(iyzico.queryPayment).not.toHaveBeenCalled();
        expect(paytr.queryPayment).not.toHaveBeenCalled();
        expect(alarmCalls()).toHaveLength(1);
        expect(alarmCalls()[0][0]).toContain('att-orphan');
        expect(alarmCalls()[0][0]).toContain(`provider=${providerKey}`);
      },
    );

    it('stale (>24h) attempts of an unavailable provider are NOT marked REFUND_REQUIRED and no manual-refund row is written', async () => {
      paytr.isConfigured.mockReturnValue(false);
      prisma.paymentAttempt.findMany
        .mockResolvedValueOnce([
          {
            id: 'att-stale-paytr',
            orderId: 'order-1',
            provider: 'paytr',
            token: 'tok-stale',
            status: PaymentAttemptStatus.INITIALIZED,
            expiresAt: new Date(Date.now() - 30 * 60 * 60_000),
            order: {
              status: OrderStatus.PENDING,
              paymentStatus: PaymentStatus.PENDING,
            },
          },
        ])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      const summary = await service.reconcileOpenAttempts();

      expect(summary.failed).toBe(0);
      expect(summary.pending).toBe(1);
      expect(prisma.paymentAttempt.updateMany).not.toHaveBeenCalled();
      expect(prisma.payment.create).not.toHaveBeenCalled();
      expect(alarmCalls()).toHaveLength(0);
      expect(Logger.prototype.warn).toHaveBeenCalledWith(
        expect.stringContaining('provider=paytr'),
      );
    });

    it('processVerificationResult refuses to process an attempt that belongs to a different provider than the verifier (ALARM, nothing changed)', async () => {
      const res = await service.processVerificationResult(
        {
          status: 'SUCCESS',
          paymentStatus: 'SUCCESS',
          reference: 'tok-x',
          orderId: 'order-1',
          basketId: 'order-1',
          conversationId: 'order-1:att-x',
          transactionId: 'pay-x',
          price: 200,
          paidPrice: 200,
          currency: 'TRY',
        },
        {
          source: 'callback',
          token: 'tok-x',
          providerKey: 'paytr',
          attempt: {
            id: 'att-x',
            orderId: 'order-1',
            provider: 'iyzico',
            token: 'tok-x',
            status: PaymentAttemptStatus.INITIALIZED,
          } as never,
        },
      );

      expect(res.status).toBe('failure');
      expect(res.retryable).toBeUndefined();
      expect(alarmCalls()).toHaveLength(1);
      expect(alarmCalls()[0][0]).toContain('att-x');
      expect(prisma.order.findUnique).not.toHaveBeenCalled();
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.paymentAttempt.updateMany).not.toHaveBeenCalled();
      // Onaylı tahsilat için kalıcı manuel iade kaydı bırakılır (doğrulayan sağlayıcıyla)
      expect(prisma.payment.create).toHaveBeenCalledTimes(1);
      expect(prisma.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          orderId: 'order-1',
          provider: 'paytr',
          status: PaymentStatus.FAILED,
          notes: expect.stringContaining('MANUEL İADE GEREKLİ'),
        }),
      });
      for (const provider of [iyzico, paytr]) {
        expect(provider.cancelPayment).not.toHaveBeenCalled();
        expect(provider.refundPayment).not.toHaveBeenCalled();
      }
    });

    it('provider mismatch on a NON-charge verification writes no manual-refund record', async () => {
      const res = await service.processVerificationResult(
        failureVerification({ reference: 'tok-x', orderId: 'order-1' }),
        {
          source: 'callback',
          token: 'tok-x',
          providerKey: 'paytr',
          attempt: {
            id: 'att-x',
            orderId: 'order-1',
            provider: 'iyzico',
            token: 'tok-x',
            status: PaymentAttemptStatus.INITIALIZED,
          } as never,
        },
      );

      expect(res.status).toBe('failure');
      expect(alarmCalls()).toHaveLength(1);
      expect(prisma.payment.create).not.toHaveBeenCalled();
    });

    it('reconcileOpenAttempts restricts all three queries to usable providers (tokenless rows still expire) so an unavailable provider cannot starve others', async () => {
      paytr.isConfigured.mockReturnValue(false);
      prisma.paymentAttempt.groupBy.mockResolvedValue([
        { provider: 'paytr', _count: { _all: 250 } },
      ]);

      await service.reconcileOpenAttempts();

      const usable = { in: ['iyzico'] };
      const [stale, open, late] = prisma.paymentAttempt.findMany.mock.calls.map(
        ([arg]) => arg.where,
      );
      for (const where of [stale, open]) {
        expect(where.OR).toEqual([{ token: null }, { provider: usable }]);
      }
      expect(late.provider).toEqual(usable);
      expect(prisma.paymentAttempt.groupBy).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            provider: { notIn: ['iyzico'] },
            token: { not: null },
          }),
        }),
      );
      expect(Logger.prototype.warn).toHaveBeenCalledWith(
        expect.stringMatching(/250 .*provider=paytr/),
      );
    });

    it('stale attempt of a usable provider is still capped to REFUND_REQUIRED when another provider is unavailable', async () => {
      paytr.isConfigured.mockReturnValue(false);
      prisma.paymentAttempt.findMany
        .mockResolvedValueOnce([
          {
            id: 'att-stale-iyz',
            orderId: 'order-1',
            provider: 'iyzico',
            token: 'tok-stale-iyz',
            status: PaymentAttemptStatus.INITIALIZED,
            expiresAt: new Date(Date.now() - 30 * 60 * 60_000),
            order: {
              status: OrderStatus.PENDING,
              paymentStatus: PaymentStatus.PENDING,
            },
          },
        ])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      const summary = await service.reconcileOpenAttempts();

      expect(summary.failed).toBe(1);
      expect(prisma.paymentAttempt.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ id: 'att-stale-iyz' }),
          data: expect.objectContaining({
            status: PaymentAttemptStatus.REFUND_REQUIRED,
          }),
        }),
      );
    });

    it('refundOrderCardPayment without an attempt uses params.provider (payment record), never the legacy default', async () => {
      const res = await service.refundOrderCardPayment({
        orderId: 'order-1',
        providerPaymentId: 'pay-5',
        provider: 'paytr',
        amount: 50,
        isPartial: false,
      });

      // Sahte paytr iptali desteklemez ve kalem kırılımı yoktur; önemli olan çağrının paytr'ye gitmesidir
      expect(res.status).toBe('FAILURE');
      expect(paytr.cancelPayment).toHaveBeenCalledTimes(1);
      expect(iyzico.cancelPayment).not.toHaveBeenCalled();
      expect(iyzico.refundPayment).not.toHaveBeenCalled();
    });

    it('reconcileOpenAttempts still reconciles attempts of healthy providers when another provider is unavailable', async () => {
      paytr.isConfigured.mockReturnValue(false);
      iyzico.queryPayment.mockResolvedValue(
        failureVerification({
          reference: 'tok-iyz',
          orderId: 'order-2',
        }),
      );
      prisma.order.findUnique.mockResolvedValue({
        id: 'order-2',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 100,
      });
      const base = {
        orderId: 'order-2',
        conversationId: 'order-2:att',
        status: PaymentAttemptStatus.INITIALIZED,
        expiresAt: new Date(Date.now() - 60_000),
      };
      prisma.paymentAttempt.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          { ...base, id: 'att-paytr', provider: 'paytr', token: 'tok-paytr' },
          { ...base, id: 'att-iyz', provider: 'iyzico', token: 'tok-iyz' },
        ])
        .mockResolvedValueOnce([]);

      const summary = await service.reconcileOpenAttempts();

      expect(summary.scanned).toBe(2);
      expect(iyzico.queryPayment).toHaveBeenCalledTimes(1);
      expect(iyzico.queryPayment).toHaveBeenCalledWith({
        reference: 'tok-iyz',
        conversationId: 'order-2:att',
      });
      expect(paytr.queryPayment).not.toHaveBeenCalled();
      expect(alarmCalls()).toHaveLength(1);
    });

    it('reconcileOrder skips unavailable providers and reports a pending attempt without counting it as reconciled', async () => {
      prisma.paymentAttempt.findMany.mockResolvedValueOnce([
        {
          id: 'att-orphan',
          orderId: 'order-1',
          provider: 'ghost',
          token: 'tok-orphan',
          conversationId: 'order-1:att-orphan',
          status: PaymentAttemptStatus.INITIALIZED,
        },
      ]);

      const result = await service.reconcileOrder('order-1');

      expect(result).toEqual({
        orderConfirmed: false,
        hasPendingAttempt: true,
        reconciledCount: 0,
      });
      expect(iyzico.queryPayment).not.toHaveBeenCalled();
      expect(paytr.queryPayment).not.toHaveBeenCalled();
      expect(alarmCalls()).toHaveLength(1);
    });

    it.each([
      ['kayıtlı değil', 'ghost'],
      ['yapılandırılmamış', 'paytr'],
    ])(
      'refundOrderCardPayment fails closed when the attempt provider is %s: no provider call, attempt untouched, ALARM logged',
      async (_label, providerKey) => {
        paytr.isConfigured.mockReturnValue(false);
        prisma.paymentAttempt.findUnique.mockResolvedValueOnce({
          id: 'att-orphan',
          orderId: 'order-1',
          provider: providerKey,
          status: PaymentAttemptStatus.SUCCEEDED,
          providerPaymentId: 'pay-orphan',
          refundedTransactionIds: null,
          itemTransactions: [
            { itemId: 'i-1', paymentTransactionId: 'tx-1', price: 100 },
          ],
        });

        const res = await service.refundOrderCardPayment({
          orderId: 'order-1',
          providerPaymentId: 'pay-orphan',
          attemptId: 'att-orphan',
          amount: 100,
        });

        expect(res.status).toBe('FAILURE');
        expect(res.errorMessage).toMatch(/yapılandırılmamış/);
        for (const provider of [iyzico, paytr]) {
          expect(provider.cancelPayment).not.toHaveBeenCalled();
          expect(provider.refundPayment).not.toHaveBeenCalled();
        }
        expect(prisma.paymentAttempt.updateMany).not.toHaveBeenCalled();
        expect(alarmCalls()).toHaveLength(1);
      },
    );

    it('auto-reversal of a charge verified by an unavailable provider records a manual refund with that provider and calls no provider', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'order-3',
        status: OrderStatus.CANCELLED,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 100,
        paidAmount: 0,
      });
      paytr.isConfigured.mockReturnValue(false);

      const res = await service.processVerificationResult(
        {
          status: 'SUCCESS',
          paymentStatus: 'SUCCESS',
          reference: 'ref-no-attempt',
          orderId: 'order-3',
          basketId: 'order-3',
          conversationId: 'order-3',
          transactionId: 'pay-3',
          price: 100,
          paidPrice: 100,
          currency: 'TRY',
        },
        { source: 'callback', token: 'ref-no-attempt', providerKey: 'paytr' },
      );

      expect(res.status).toBe('failure');
      for (const provider of [iyzico, paytr]) {
        expect(provider.cancelPayment).not.toHaveBeenCalled();
        expect(provider.refundPayment).not.toHaveBeenCalled();
      }
      expect(prisma.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          orderId: 'order-3',
          provider: 'paytr',
          status: PaymentStatus.FAILED,
          notes: expect.stringContaining('MANUEL İADE GEREKLİ'),
        }),
      });
      expect(alarmCalls()).toHaveLength(1);
    });
  });

  describe('deneme bulunamayan doğrulamada iade, doğrulamayı yapan sağlayıcıyla yapılır', () => {
    it('falls back from NOT_SUPPORTED cancel to a single-item refund on the verifying provider (never the other provider)', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'order-4',
        status: OrderStatus.CANCELLED,
        paymentStatus: PaymentStatus.PENDING,
        totalAmount: 100,
        paidAmount: 0,
      });

      const res = await service.processVerificationResult(
        {
          status: 'SUCCESS',
          paymentStatus: 'SUCCESS',
          reference: 'ref-4',
          orderId: 'order-4',
          basketId: 'order-4',
          conversationId: 'order-4',
          transactionId: 'pay-4',
          price: 100,
          paidPrice: 100,
          currency: 'TRY',
          itemTransactions: [
            { itemId: '', paymentTransactionId: 'pay-4', price: 100 },
          ],
        },
        {
          source: 'callback',
          token: 'ref-4',
          providerKey: 'paytr',
          ip: '1.1.1.1',
        },
      );

      expect(res.status).toBe('failure');
      expect(paytr.cancelPayment).toHaveBeenCalledTimes(1);
      expect(paytr.refundPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          paymentTransactionId: 'pay-4',
          amount: 100,
          ip: '1.1.1.1',
        }),
      );
      expect(iyzico.cancelPayment).not.toHaveBeenCalled();
      expect(iyzico.refundPayment).not.toHaveBeenCalled();
      expect(prisma.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          provider: 'paytr',
          notes: expect.stringContaining('OTOMATİK İADE EDİLDİ'),
        }),
      });
    });
  });

  describe('processCallback & handleWebhook', () => {
    it('throws NotFoundException for unknown providers and ServiceUnavailableException for unconfigured ones', async () => {
      await expect(
        service.processCallback('ghost', {}, {}),
      ).rejects.toBeInstanceOf(NotFoundException);

      paytr.isConfigured.mockReturnValue(false);
      await expect(
        service.processCallback('paytr', {}, {}),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(paytr.handleCallback).not.toHaveBeenCalled();
    });

    it('forwards payload and headers untouched to the selected provider and looks up the attempt by verification.reference', async () => {
      paytr.handleCallback.mockResolvedValue(
        failureVerification({ reference: 'paytr-merchant-oid' }),
      );
      const headers = { 'x-custom': 'abc' };

      await service.processCallback(
        'paytr',
        { merchant_oid: ' paytr-merchant-oid ', hash: 'h' },
        headers,
        '9.9.9.9',
      );

      expect(paytr.handleCallback).toHaveBeenCalledWith({
        payload: { merchant_oid: ' paytr-merchant-oid ', hash: 'h' },
        headers,
      });
      expect(iyzico.handleCallback).not.toHaveBeenCalled();
      expect(prisma.paymentAttempt.findUnique).toHaveBeenCalledWith({
        where: { token: 'paytr-merchant-oid' },
      });
    });

    it('acknowledges an unknown PayTR merchant reference as a final result', async () => {
      paytr.handleCallback.mockResolvedValue(
        failureVerification({ reference: 'PM-unknown-ref' }),
      );

      const result = await service.processCallback(
        'paytr',
        { merchant_oid: 'PM-unknown-ref' },
        {},
      );

      expect(result).toMatchObject({ status: 'failure' });
      expect(result.retryable).toBeUndefined();
      expect(prisma.paymentAttempt.findUnique).toHaveBeenCalledWith({
        where: { token: 'PM-unknown-ref' },
      });
      expect(prisma.order.findUnique).not.toHaveBeenCalled();
      expect(prisma.payment.create).not.toHaveBeenCalled();
      expect(Logger.prototype.warn).toHaveBeenCalledWith(
        expect.stringContaining('PayTR bildirimi bilinmeyen ödeme denemesi'),
      );

      const response = createResponseMock();
      await controller.handleProviderCallback(
        'paytr',
        { merchant_oid: 'PM-unknown-ref' },
        { headers: { accept: '' }, ip: '203.0.113.1' } as unknown as Request,
        response as unknown as Response,
      );
      expect(response.send).toHaveBeenCalledWith('OK');
      expect(response.status).not.toHaveBeenCalledWith(
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    });

    it('rejects an iyzico conversationId mismatch even when reference matches the attempt token', async () => {
      const result = (service as any).validateProviderVerification(
        ownerOrder(),
        {
          status: 'SUCCESS',
          paymentStatus: 'SUCCESS',
          reference: 'iyzico-token',
          conversationId: 'another-order:attempt',
          transactionId: 'iyzico-payment',
          price: 200,
          paidPrice: 200,
          currency: 'TRY',
        },
        {
          token: 'iyzico-token',
          conversationId: 'order-1:attempt',
        },
      );

      expect(result).toContain('eşleşmiyor');
    });

    it('rejects a PayTR callback whose payment_amount differs from the expected order total', async () => {
      const result = (service as any).validateProviderVerification(
        ownerOrder(),
        {
          status: 'SUCCESS',
          paymentStatus: 'SUCCESS',
          reference: 'PM-callback',
          transactionId: 'PM-callback',
          price: 199.99,
          paidPrice: 219.99,
          currency: 'TRY',
        },
        {
          token: 'PM-callback',
          conversationId: 'order-1:attempt',
        },
      );

      expect(result).toContain('tutar');
    });

    it('turns an invalidRequest verification into a 400 with the provider message', async () => {
      iyzico.handleCallback.mockResolvedValue(
        failureVerification({
          invalidRequest: true,
          errorMessage: 'Ödeme doğrulama tokenı zorunludur',
        }),
      );

      const rejection = service.processCallback('iyzico', {}, {});

      await expect(rejection).rejects.toBeInstanceOf(BadRequestException);
      await expect(rejection).rejects.toThrow(
        'Ödeme doğrulama tokenı zorunludur',
      );
    });

    it('handleWebhook is iyzico-specific: uses the iyzico provider and queries with { reference, conversationId }', async () => {
      iyzico.queryPayment.mockResolvedValue(
        failureVerification({ reference: 'wh-token' }),
      );

      await expect(
        service.handleWebhook(
          { 'x-iyz-signature-v3': 'sig' },
          { token: ' wh-token ', paymentConversationId: 'order-1:att-1' },
          '7.7.7.7',
        ),
      ).resolves.toEqual({ received: true });

      expect(iyzico.verifyWebhookSignature).toHaveBeenCalled();
      expect(paytr.verifyWebhookSignature).not.toHaveBeenCalled();
      expect(iyzico.queryPayment).toHaveBeenCalledWith({
        reference: 'wh-token',
        conversationId: 'order-1:att-1',
      });
    });
  });

  it('reconciliation leaves an unexpired PayTR 004 attempt INITIALIZED without writing a failed payment', async () => {
    const attempt = {
      id: 'att-paytr-004',
      orderId: 'order-1',
      provider: 'paytr',
      token: 'PM004',
      conversationId: 'order-1:att-paytr-004',
      status: PaymentAttemptStatus.INITIALIZED,
      expiresAt: new Date(Date.now() + 10 * 60_000),
    };
    prisma.paymentAttempt.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([attempt])
      .mockResolvedValueOnce([]);
    paytr.queryPayment.mockResolvedValue(
      failureVerification({
        reference: 'PM004',
        transactionId: '',
        errorMessage: 'Ödeme bulunamadı',
      }),
    );
    prisma.order.findUnique.mockResolvedValue(ownerOrder());

    const summary = await service.reconcileOpenAttempts();

    expect(summary).toMatchObject({
      scanned: 1,
      confirmed: 0,
      failed: 0,
      pending: 1,
    });
    expect(paytr.queryPayment).toHaveBeenCalledWith({
      reference: 'PM004',
      conversationId: 'order-1:att-paytr-004',
    });
    expect(prisma.paymentAttempt.updateMany).not.toHaveBeenCalled();
    expect(prisma.payment.create).not.toHaveBeenCalled();
  });

  describe('PaymentController callback uçları', () => {
    const req = (accept: string) =>
      ({
        headers: { accept, 'x-test': 'h' },
        ip: '8.8.8.8',
      }) as unknown as Request;

    it('POST /callback is handled as iyzico (same handler as /callback/iyzico) and redirects the browser', async () => {
      iyzico.handleCallback.mockResolvedValue(
        failureVerification({ reference: 'tok-legacy' }),
      );
      const legacyRes = createResponseMock();
      const explicitRes = createResponseMock();

      await controller.handleCallback(
        { token: 'tok-legacy' },
        req('text/html'),
        legacyRes as unknown as Response,
      );
      await controller.handleProviderCallback(
        'iyzico',
        { token: 'tok-legacy' },
        req('text/html'),
        explicitRes as unknown as Response,
      );

      expect(iyzico.handleCallback).toHaveBeenCalledTimes(2);
      expect(iyzico.handleCallback).toHaveBeenNthCalledWith(1, {
        payload: { token: 'tok-legacy' },
        headers: { accept: 'text/html', 'x-test': 'h' },
      });
      expect(iyzico.handleCallback.mock.calls[1]).toEqual(
        iyzico.handleCallback.mock.calls[0],
      );
      for (const res of [legacyRes, explicitRes]) {
        expect(res.redirect).toHaveBeenCalledWith(
          HttpStatus.FOUND,
          expect.stringContaining('https://peykermoda.com/odeme/sonuc?'),
        );
      }
    });

    it('keeps only string body values and does not trim them (hash safety)', async () => {
      iyzico.handleCallback.mockResolvedValue(failureVerification());

      await controller.handleCallback(
        {
          token: '  spaced-token  ',
          count: 5,
          nested: { a: '1' },
          list: ['x'],
          empty: '',
        },
        req('application/json'),
        createResponseMock() as unknown as Response,
      );

      expect(iyzico.handleCallback).toHaveBeenCalledWith(
        expect.objectContaining({
          payload: { token: '  spaced-token  ', empty: '' },
        }),
      );
    });

    it('unknown provider: JSON requests get 404 JSON, browsers get the failure redirect', async () => {
      const jsonRes = createResponseMock();
      await controller.handleProviderCallback(
        'ghost',
        {},
        req('application/json'),
        jsonRes as unknown as Response,
      );
      expect(jsonRes.status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
      expect(jsonRes.json).toHaveBeenCalledWith({
        status: 'failure',
        statusCode: HttpStatus.NOT_FOUND,
        message: 'Bilinmeyen ödeme sağlayıcısı',
      });

      const browserRes = createResponseMock();
      await controller.handleProviderCallback(
        'ghost',
        {},
        req('text/html'),
        browserRes as unknown as Response,
      );
      expect(browserRes.redirect).toHaveBeenCalledWith(
        HttpStatus.FOUND,
        expect.stringContaining(
          'https://peykermoda.com/odeme/sonuc?status=failure&message=',
        ),
      );
      expect(browserRes.json).not.toHaveBeenCalled();
    });

    describe("callbackResponse 'plain-ok'", () => {
      let plain: FakeProvider;

      beforeEach(() => {
        plain = createFakeProvider('plainpay', 'plain-ok');
        service = new PaymentService(
          prisma as unknown as PrismaService,
          new PaymentProviderRegistry([iyzico, plain]),
        );
        controller = new PaymentController(service);
      });

      it('answers plain text OK (200) once the notification was processed, even when the payment result is a failure', async () => {
        plain.handleCallback.mockResolvedValue(
          failureVerification({ reference: 'oid-1', orderId: 'order-1' }),
        );
        prisma.paymentAttempt.findUnique.mockResolvedValue({
          id: 'att-plain',
          orderId: 'order-1',
          provider: 'plainpay',
          token: 'oid-1',
          status: PaymentAttemptStatus.INITIALIZED,
          expiresAt: new Date(Date.now() - 60_000),
        });
        prisma.order.findUnique.mockResolvedValue(ownerOrder());
        const res = createResponseMock();

        await controller.handleProviderCallback(
          'plainpay',
          { merchant_oid: 'oid-1', status: 'failed' },
          req('text/html'),
          res as unknown as Response,
        );

        expect(plain.handleCallback).toHaveBeenCalledWith({
          payload: { merchant_oid: 'oid-1', status: 'failed' },
          headers: { accept: 'text/html', 'x-test': 'h' },
        });
        expect(res.status).toHaveBeenCalledWith(HttpStatus.OK);
        expect(res.type).toHaveBeenCalledWith('text/plain');
        expect(res.send).toHaveBeenCalledWith('OK');
        expect(res.redirect).not.toHaveBeenCalled();
        expect(res.json).not.toHaveBeenCalled();
      });

      const callPlain = async (
        verificationOrError: PaymentCallbackVerificationResult | Error,
      ) => {
        if (verificationOrError instanceof Error) {
          plain.handleCallback.mockRejectedValue(verificationOrError);
        } else {
          plain.handleCallback.mockResolvedValue(verificationOrError);
        }
        const res = createResponseMock();
        await controller.handleProviderCallback(
          'plainpay',
          { merchant_oid: 'oid-1' },
          req('text/html'),
          res as unknown as Response,
        );
        return res;
      };

      it.each([
        ['sağlayıcı hata fırlattı', () => new Error('bağlantı koptu')],
        [
          'doğrulama beklemede (pending)',
          () =>
            failureVerification({
              pending: true,
              reference: 'oid-1',
              orderId: 'order-1',
              errorMessage: 'beklemede',
            }),
        ],
        [
          'sipariş çözülemedi',
          () => failureVerification({ reference: 'oid-1', orderId: '' }),
        ],
      ])(
        'answers 503 (provider retries) instead of OK when %s',
        async (_label, build) => {
          const res = await callPlain(build());

          expect(res.status).toHaveBeenCalledWith(
            HttpStatus.SERVICE_UNAVAILABLE,
          );
          expect(res.type).toHaveBeenCalledWith('text/plain');
          expect(res.send).not.toHaveBeenCalledWith('OK');
          expect(res.redirect).not.toHaveBeenCalled();
        },
      );

      it('does not leak the internal retryable flag in iyzico JSON responses', async () => {
        iyzico.handleCallback.mockRejectedValue(new Error('x'));
        const res = createResponseMock();

        await controller.handleCallback(
          { token: 'tok-1' },
          req('application/json'),
          res as unknown as Response,
        );

        expect(res.status).toHaveBeenCalledWith(HttpStatus.OK);
        expect(res.json).toHaveBeenCalledWith({
          status: 'failure',
          message: 'Ödeme doğrulaması başarısız oldu',
        });
      });

      it('answers 400 plain text when verification/signature is rejected (invalidRequest)', async () => {
        plain.handleCallback.mockResolvedValue(
          failureVerification({
            invalidRequest: true,
            errorMessage: 'Geçersiz imza',
          }),
        );
        const res = createResponseMock();

        await controller.handleProviderCallback(
          'plainpay',
          { merchant_oid: 'oid-1', hash: 'bad' },
          req('application/json'),
          res as unknown as Response,
        );

        expect(res.status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
        expect(res.type).toHaveBeenCalledWith('text/plain');
        expect(res.send).toHaveBeenCalledWith('Geçersiz imza');
        expect(res.redirect).not.toHaveBeenCalled();
        expect(res.json).not.toHaveBeenCalled();
      });
    });
  });
});

describe('IyzicoPaymentProvider — genelleştirilmiş sözleşme', () => {
  it('declares label and redirect callback response', () => {
    const provider = new IyzicoPaymentProvider(undefined, {});

    expect(provider.key).toBe('iyzico');
    expect(provider.label).toBe('iyzico');
    expect(provider.callbackResponse).toBe('redirect');
  });

  it('returns an invalidRequest FAILURE (no exception, no provider call) when payload.token is missing or blank', async () => {
    const retrieve = jest.fn();
    const provider = new IyzicoPaymentProvider(undefined, {
      checkoutForm: { retrieve },
    });

    for (const payload of [{}, { token: '' }, { token: '   ' }] as Record<
      string,
      string
    >[]) {
      await expect(
        provider.handleCallback({ payload, headers: {} }),
      ).resolves.toEqual({
        status: 'FAILURE',
        invalidRequest: true,
        orderId: '',
        transactionId: '',
        errorMessage: 'Ödeme doğrulama tokenı zorunludur',
      });
    }
    expect(retrieve).not.toHaveBeenCalled();
  });

  it('trims payload.token, ignores forged body fields and returns the token as reference', async () => {
    const retrieve = jest.fn((_req, cb) =>
      cb(null, {
        status: 'success',
        paymentStatus: 'SUCCESS',
        basketId: 'order-1',
        conversationId: 'order-1:att-1',
        paymentId: 'iyz-pay-1',
        price: '100.00',
        paidPrice: '100.00',
        currency: 'TRY',
        itemTransactions: [
          { itemId: 'i-1', paymentTransactionId: 'tx-1', price: 100 },
        ],
      }),
    );
    const provider = new IyzicoPaymentProvider(undefined, {
      checkoutForm: { retrieve },
    });

    const result = await provider.handleCallback({
      payload: {
        token: '  tok-1  ',
        conversationId: 'forged',
        status: 'success',
      },
      headers: {},
    });

    expect(retrieve).toHaveBeenCalledWith(
      { locale: 'tr', token: 'tok-1' },
      expect.any(Function),
    );
    expect(result).toMatchObject({
      status: 'SUCCESS',
      reference: 'tok-1',
      transactionId: 'iyz-pay-1',
    });
  });

  it('queryPayment uses params.reference as the Checkout Form token', async () => {
    const retrieve = jest.fn((_req, cb) =>
      cb(null, { status: 'failure', errorMessage: 'bulunamadı' }),
    );
    const provider = new IyzicoPaymentProvider(undefined, {
      checkoutForm: { retrieve },
    });

    const result = await provider.queryPayment({
      reference: 'tok-q',
      conversationId: 'order-1:att-1',
    });

    expect(retrieve).toHaveBeenCalledWith(
      { locale: 'tr', token: 'tok-q', conversationId: 'order-1:att-1' },
      expect.any(Function),
    );
    expect(result).toMatchObject({ status: 'FAILURE', reference: 'tok-q' });
  });

  it('initializePayment returns reference + redirect presentation and drops legacy fields', async () => {
    const create = jest.fn((_req, cb) =>
      cb(null, {
        status: 'success',
        token: 'cf-tok',
        paymentPageUrl: 'https://sandbox-cpp.iyzipay.com?token=cf-tok',
        checkoutFormContent: '<script></script>',
      }),
    );
    const provider = new IyzicoPaymentProvider(undefined, {
      checkoutFormInitialize: { create },
    });

    const result = await provider.initializePayment({
      orderId: 'order-1',
      conversationId: 'order-1:att-1',
      price: 100,
      paidPrice: 100,
      currency: 'TRY',
      callbackUrl: 'https://api.example/api/payments/callback',
      buyer: {
        id: 'c-1',
        name: 'A',
        surname: 'B',
        gsmNumber: '+905551112233',
        email: 'a@b.co',
        identityNumber: '11111111111',
        registrationAddress: 'Adres',
        ip: '1.2.3.4',
        city: 'Istanbul',
        country: 'Turkey',
      },
      shippingAddress: {
        contactName: 'A B',
        city: 'Istanbul',
        country: 'Turkey',
        address: 'Adres',
      },
      billingAddress: {
        contactName: 'A B',
        city: 'Istanbul',
        country: 'Turkey',
        address: 'Adres',
      },
    });

    expect(result).toEqual({
      status: 'SUCCESS',
      reference: 'cf-tok',
      presentation: {
        kind: 'redirect',
        url: 'https://sandbox-cpp.iyzipay.com?token=cf-tok',
      },
      rawResponse: expect.anything(),
    });
    expect(result).not.toHaveProperty('token');
    expect(result).not.toHaveProperty('paymentPageUrl');
    expect(result).not.toHaveProperty('checkoutFormContent');
  });
});
