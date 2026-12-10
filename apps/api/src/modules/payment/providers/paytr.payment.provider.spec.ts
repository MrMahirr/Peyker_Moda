import * as crypto from 'crypto';
import { Logger } from '@nestjs/common';
import { PaytrPaymentProvider } from './paytr.payment.provider';
import type { PaymentInitializeParams } from './payment.provider.interface';

const config = {
  merchantId: '123456',
  merchantKey: 'merchant-key',
  merchantSalt: 'merchant-salt',
  testMode: true,
  debugOn: false,
  timeoutMs: 30,
  okUrl: 'https://shop.test/odeme/donus',
  failUrl: 'https://shop.test/odeme/donus',
  maxInstallment: 6,
};

function sign(message: string): string {
  return crypto
    .createHmac('sha256', config.merchantKey)
    .update(message)
    .digest('base64');
}

function fetchResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as Response;
}

function initParams(
  overrides: Partial<PaymentInitializeParams> = {},
): PaymentInitializeParams {
  return {
    orderId: 'order-123',
    conversationId: 'order-123:550e8400-e29b-41d4-a716-446655440000',
    price: 10.25,
    paidPrice: 10.25,
    currency: 'TRY',
    callbackUrl: 'https://api.test/api/payments/callback/paytr',
    buyer: {
      id: 'u1',
      name: 'Çağla',
      surname: 'Yılmaz',
      gsmNumber: '+905551234567',
      email: 'cagla@example.com',
      identityNumber: '12345678901',
      registrationAddress: 'İstanbul adres',
      ip: '203.0.113.2',
      city: 'İstanbul',
      country: 'Turkey',
    },
    shippingAddress: {
      contactName: 'Çağla Yılmaz',
      city: 'İstanbul',
      country: 'Turkey',
      address: 'İstanbul adres',
    },
    billingAddress: {
      contactName: 'Çağla Yılmaz',
      city: 'İstanbul',
      country: 'Turkey',
      address: 'İstanbul adres',
    },
    basketItems: [
      { id: 'p1', name: 'Elbise', category1: 'Giyim', price: 10.25 },
    ],
    ...overrides,
  };
}

function formBody(init: RequestInit): URLSearchParams {
  return new URLSearchParams(init.body as string);
}

describe('PaytrPaymentProvider', () => {
  it.each([
    ['okUrl', ''],
    ['okUrl', 'not a url'],
    ['failUrl', ''],
    ['failUrl', 'not a url'],
  ])('is unconfigured when %s is invalid', (field, value) => {
    const provider = new PaytrPaymentProvider({
      ...config,
      [field]: value,
    });
    expect(provider.isConfigured()).toBe(false);
  });

  it.each([0, 1])(
    'treats maxInstallment=%i as single payment',
    async (limit) => {
      const fetcher = jest
        .fn()
        .mockResolvedValue(fetchResponse({ status: 'success', token: 't' }));
      await new PaytrPaymentProvider(
        { ...config, maxInstallment: limit },
        fetcher as unknown as typeof fetch,
      ).initializePayment(initParams());
      const form = formBody(fetcher.mock.calls[0][1] as RequestInit);
      expect(form.get('no_installment')).toBe('1');
      expect(form.get('max_installment')).toBe('0');
    },
  );

  it('creates token with the official hash order, basket format, cents, and compact merchant_oid', async () => {
    const fetcher = jest
      .fn()
      .mockResolvedValue(
        fetchResponse({ status: 'success', token: 'iframe-token' }),
      );
    const provider = new PaytrPaymentProvider(
      config,
      fetcher as unknown as typeof fetch,
    );
    const result = await provider.initializePayment(initParams());
    const [url, init] = fetcher.mock.calls[0] as [string, RequestInit];
    const form = formBody(init);
    const oid = 'PM550e8400e29b41d4a716446655440000';
    const basket = Buffer.from(
      JSON.stringify([['Elbise', '10.25', 1]]),
    ).toString('base64');
    const message = [
      '123456',
      '203.0.113.2',
      oid,
      'cagla@example.com',
      '1025',
      basket,
      '0',
      '6',
      'TL',
      '1',
      'merchant-salt',
    ].join('');
    expect(url).toBe('https://www.paytr.com/odeme/api/get-token');
    expect(form.get('paytr_token')).toBe(sign(message));
    expect(form.get('merchant_oid')).toBe(oid);
    expect(oid).toMatch(/^[A-Za-z0-9]{1,64}$/);
    expect(
      JSON.parse(Buffer.from(form.get('user_basket')!, 'base64').toString()),
    ).toEqual([['Elbise', '10.25', 1]]);
    expect(form.get('payment_amount')).toBe('1025');
    expect(form.get('merchant_ok_url')).toBe(
      'https://shop.test/odeme/donus?orderId=order-123',
    );
    expect(form.get('merchant_fail_url')).toBe(
      'https://shop.test/odeme/donus?orderId=order-123',
    );
    expect(result).toEqual({
      status: 'SUCCESS',
      reference: oid,
      presentation: {
        kind: 'iframe',
        url: 'https://www.paytr.com/odeme/guvenli/iframe-token',
      },
      rawResponse: { status: 'success' },
    });
    expect(JSON.stringify(init)).not.toContain('merchant-key');
    expect(JSON.stringify(result.rawResponse)).not.toContain('iframe-token');
  });

  it('uses a single fallback basket when provided line totals do not match the order', async () => {
    const fetcher = jest
      .fn()
      .mockResolvedValue(fetchResponse({ status: 'success', token: 't' }));
    await new PaytrPaymentProvider(
      config,
      fetcher as unknown as typeof fetch,
    ).initializePayment(
      initParams({
        basketItems: [{ id: 'p', name: 'Yanlış', category1: 'X', price: 1 }],
      }),
    );
    const form = formBody(fetcher.mock.calls[0][1] as RequestInit);
    expect(
      JSON.parse(Buffer.from(form.get('user_basket')!, 'base64').toString()),
    ).toEqual([['Sipariş', '10.25', 1]]);
  });

  it('verifies callback hash and maps installment total to paidPrice', async () => {
    const provider = new PaytrPaymentProvider(config);
    const oid = 'PM550e8400e29b41d4a716446655440000';
    const payload = {
      merchant_oid: oid,
      status: 'success',
      total_amount: '1100',
      payment_amount: '1025',
      currency: 'TL',
      hash: sign(oid + 'merchant-salt' + 'success' + '1100'),
      payment_type: 'card',
      test_mode: '1',
    };
    const result = await provider.handleCallback({ payload, headers: {} });
    expect(result).toMatchObject({
      status: 'SUCCESS',
      paymentStatus: 'SUCCESS',
      reference: oid,
      transactionId: oid,
      price: 10.25,
      paidPrice: 11,
      currency: 'TRY',
      itemTransactions: [{ itemId: oid, paymentTransactionId: oid, price: 11 }],
    });
    expect(
      (
        await provider.handleCallback({
          payload: { ...payload, hash: 'invalid' },
          headers: {},
        })
      ).invalidRequest,
    ).toBe(true);
    expect(
      (
        await provider.handleCallback({
          payload: { merchant_oid: oid },
          headers: {},
        })
      ).invalidRequest,
    ).toBe(true);
  });

  it('rejects malformed kuruş amounts, missing currency, and live callbacks marked as test', async () => {
    const liveProvider = new PaytrPaymentProvider({
      ...config,
      testMode: false,
    });
    const alarmSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const oid = 'PM123';
    const payload = {
      merchant_oid: oid,
      status: 'success',
      total_amount: '1025',
      payment_amount: '1025',
      currency: 'TL',
      test_mode: '1',
      hash: sign(oid + 'merchant-salt' + 'success' + '1025'),
    };
    await expect(
      liveProvider.handleCallback({ payload, headers: {} }),
    ).resolves.toMatchObject({ status: 'FAILURE', invalidRequest: true });
    expect(alarmSpy).toHaveBeenCalledWith(
      expect.stringContaining(
        'ALARM: Canlı PayTR sağlayıcısına test ödemesi bildirildi',
      ),
    );
    await expect(
      liveProvider.handleCallback({
        payload: { ...payload, test_mode: '0', payment_amount: '10.250' },
        headers: {},
      }),
    ).resolves.toMatchObject({ status: 'FAILURE', invalidRequest: true });
    await expect(
      liveProvider.handleCallback({
        payload: { ...payload, test_mode: '0', currency: undefined as never },
        headers: {},
      }),
    ).resolves.toMatchObject({ status: 'FAILURE', invalidRequest: true });
  });

  it('treats all signed failed callbacks, including reason 6, as failures', async () => {
    const provider = new PaytrPaymentProvider(config);
    const oid = 'PM123';
    const payload = {
      merchant_oid: oid,
      status: 'failed',
      total_amount: '0',
      payment_amount: '1025',
      currency: 'TL',
      failed_reason_code: '6',
      failed_reason_msg: 'cancelled',
      hash: sign(oid + 'merchant-salt' + 'failed' + '0'),
    };
    expect(
      await provider.handleCallback({ payload, headers: {} }),
    ).toMatchObject({
      status: 'FAILURE',
      paymentStatus: 'FAILURE',
      errorMessage: '6: cancelled',
    });
  });

  it('queries status with the documented hash and parses comma-decimal payment_total', async () => {
    const fetcher = jest.fn().mockResolvedValue(
      fetchResponse({
        status: 'success',
        payment_amount: '10,25',
        payment_total: '10,8',
        returns: [],
      }),
    );
    const provider = new PaytrPaymentProvider(
      config,
      fetcher as unknown as typeof fetch,
    );
    const result = await provider.queryPayment({ reference: 'PM123' });
    const form = formBody(fetcher.mock.calls[0][1] as RequestInit);
    expect(form.get('paytr_token')).toBe(sign('123456PM123merchant-salt'));
    expect(result).toMatchObject({
      status: 'SUCCESS',
      paymentStatus: 'SUCCESS',
      price: 10.25,
      paidPrice: 10.8,
      rawResponse: { returns: [] },
    });
  });

  it('keeps malformed query amounts pending and treats a returned payment as pending', async () => {
    const fetcher = jest
      .fn()
      .mockResolvedValueOnce(
        fetchResponse({
          status: 'success',
          payment_amount: '1,234',
          payment_total: '10.25',
        }),
      )
      .mockResolvedValueOnce(
        fetchResponse({
          status: 'success',
          payment_amount: '10.25',
          payment_total: '10.25',
          returns: [{ status: 'success' }],
        }),
      );
    const provider = new PaytrPaymentProvider(
      config,
      fetcher as unknown as typeof fetch,
    );
    await expect(
      provider.queryPayment({ reference: 'PM1' }),
    ).resolves.toMatchObject({
      pending: true,
      status: 'FAILURE',
    });
    await expect(
      provider.queryPayment({ reference: 'PM2' }),
    ).resolves.toMatchObject({
      pending: true,
      status: 'FAILURE',
    });
  });

  it('returns failure for status query 004 and pending for other errors or unparseable amounts', async () => {
    const fetcher = jest
      .fn()
      .mockResolvedValueOnce(
        fetchResponse({ status: 'error', err_no: '004', err_msg: 'not paid' }),
      )
      .mockResolvedValueOnce(fetchResponse({ status: 'error', err_no: '002' }))
      .mockResolvedValueOnce(
        fetchResponse({
          status: 'success',
          payment_amount: '10.25',
          payment_total: 'unknown',
        }),
      );
    const provider = new PaytrPaymentProvider(
      config,
      fetcher as unknown as typeof fetch,
    );
    expect(await provider.queryPayment({ reference: 'PM1' })).toMatchObject({
      status: 'FAILURE',
      errorMessage: 'not paid',
      transactionId: '',
    });
    expect(await provider.queryPayment({ reference: 'PM2' })).toMatchObject({
      status: 'FAILURE',
      pending: true,
    });
    expect(await provider.queryPayment({ reference: 'PM3' })).toMatchObject({
      status: 'FAILURE',
      pending: true,
    });
  });

  it('defaults to single payment and enables installments only for a 2-12 limit', async () => {
    const fetcher = jest
      .fn()
      .mockResolvedValue(fetchResponse({ status: 'success', token: 't' }));
    const singlePayProvider = new PaytrPaymentProvider(
      { ...config, maxInstallment: undefined },
      fetcher as unknown as typeof fetch,
    );
    await singlePayProvider.initializePayment(initParams());
    let form = formBody(fetcher.mock.calls[0][1] as RequestInit);
    expect(form.get('no_installment')).toBe('1');
    expect(form.get('max_installment')).toBe('0');

    const installmentProvider = new PaytrPaymentProvider(
      config,
      fetcher as unknown as typeof fetch,
    );
    await installmentProvider.initializePayment(initParams());
    form = formBody(fetcher.mock.calls[1][1] as RequestInit);
    expect(form.get('no_installment')).toBe('0');
    expect(form.get('max_installment')).toBe('6');
  });

  it('refunds using dot-decimal TL, stable reference_no, and the documented hash', async () => {
    const fetcher = jest
      .fn()
      .mockResolvedValue(fetchResponse({ status: 'success' }));
    const provider = new PaytrPaymentProvider(
      config,
      fetcher as unknown as typeof fetch,
    );
    const result = await provider.refundPayment({
      paymentTransactionId: 'PM123',
      amount: 10.25,
      conversationId: 'order-1:refund-abc',
      ip: '127.0.0.1',
    });
    const form = formBody(fetcher.mock.calls[0][1] as RequestInit);
    expect(form.get('return_amount')).toBe('10.25');
    expect(form.get('reference_no')).toBe('order1refundabc');
    expect(form.get('paytr_token')).toBe(sign('123456PM12310.25merchant-salt'));
    expect(result).toMatchObject({
      status: 'SUCCESS',
      providerRefId: 'order1refundabc',
    });
  });

  it('maps refund rejection to FAILURE and timeout or invalid JSON to UNKNOWN', async () => {
    const failing = jest
      .fn()
      .mockResolvedValueOnce(
        fetchResponse({ status: 'error', err_no: '006', err_msg: 'too much' }),
      )
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () => 'not-json',
      });
    const provider = new PaytrPaymentProvider(
      config,
      failing as unknown as typeof fetch,
    );
    expect(
      await provider.refundPayment({
        paymentTransactionId: 'PM1',
        amount: 1,
        conversationId: 'ref-1',
        ip: '',
      }),
    ).toMatchObject({
      status: 'FAILURE',
      errorMessage: expect.stringContaining('006'),
    });
    expect(
      await provider.refundPayment({
        paymentTransactionId: 'PM1',
        amount: 1,
        conversationId: 'ref-1',
        ip: '',
      }),
    ).toMatchObject({ status: 'UNKNOWN' });
    const timeoutFetch = jest.fn(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(new Error('aborted')),
          );
        }),
    );
    const timeoutProvider = new PaytrPaymentProvider(
      { ...config, timeoutMs: 5 },
      timeoutFetch as unknown as typeof fetch,
    );
    expect(
      await timeoutProvider.refundPayment({
        paymentTransactionId: 'PM1',
        amount: 1,
        conversationId: 'ref-1',
        ip: '',
      }),
    ).toMatchObject({ status: 'UNKNOWN' });
  });

  it('declares cancel unsupported and webhook signature absent', async () => {
    const provider = new PaytrPaymentProvider(config);
    expect(
      await provider.cancelPayment({
        paymentId: 'PM1',
        conversationId: 'x',
        ip: '',
      }),
    ).toEqual({ status: 'FAILURE', errorMessage: 'NOT_SUPPORTED' });
    expect(provider.verifyWebhookSignature()).toBe(false);
  });
});
