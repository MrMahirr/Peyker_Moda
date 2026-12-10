import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { fromCents, toCents } from '../../../common/utils';
import {
  PaymentProvider,
  PaymentInitializeParams,
  PaymentInitializeResult,
  PaymentCallbackParams,
  PaymentQueryParams,
  PaymentCancelParams,
  PaymentRefundParams,
  PaymentRefundResult,
  PaymentCallbackVerificationResult,
} from './payment.provider.interface';

export interface PaytrProviderConfig {
  merchantId?: string;
  merchantKey?: string;
  merchantSalt?: string;
  testMode?: boolean;
  debugOn?: boolean;
  timeoutMs?: number;
  okUrl?: string;
  failUrl?: string;
  maxInstallment?: number;
  noInstallment?: number;
}

export const PAYTR_PROVIDER_KEY = 'paytr';
const PAYTR_BASE_URL = 'https://www.paytr.com';
const DEFAULT_TIMEOUT_MS = 20_000;

type PaytrFetch = typeof fetch;

function parseAmount(value: unknown): number | undefined {
  if (typeof value !== 'string' || !value) return undefined;
  const normalized = value;
  if (!/^\d+([.,]\d{1,2})?$/.test(normalized)) return undefined;
  const parsed = Number(normalized.replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parseCents(value: unknown): number | undefined {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : undefined;
}

function cleanIdentity(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i');
}

function sanitizePaytrResponse(raw: unknown): unknown {
  if (Array.isArray(raw)) return raw.map(sanitizePaytrResponse);
  if (!raw || typeof raw !== 'object') return raw;
  const forbidden = new Set([
    'token',
    'paytr_token',
    'hash',
    'merchant_key',
    'merchant_salt',
    'email',
    'user_email',
    'phone',
    'user_phone',
    'address',
    'user_address',
  ]);
  return Object.fromEntries(
    Object.entries(raw as Record<string, unknown>)
      .filter(([key]) => !forbidden.has(key.toLowerCase()))
      .map(([key, value]) => [key, sanitizePaytrResponse(value)]),
  );
}

function merchantOrderId(params: PaymentInitializeParams): string {
  const attemptId = params.conversationId.split(':').at(-1) || params.orderId;
  const compact = attemptId.replace(/[^a-zA-Z0-9]/g, '');
  return `PM${compact}`.slice(0, 64);
}

function withOrderId(url: string, orderId: string): string {
  const target = new URL(url.trim());
  target.searchParams.set('orderId', orderId);
  return target.toString();
}

@Injectable()
export class PaytrPaymentProvider implements PaymentProvider {
  readonly key = PAYTR_PROVIDER_KEY;
  readonly label = 'PayTR';
  readonly callbackResponse = 'plain-ok';

  private readonly logger = new Logger(PaytrPaymentProvider.name);
  private readonly merchantId: string;
  private readonly merchantKey: string;
  private readonly merchantSalt: string;
  private readonly configured: boolean;
  private readonly timeoutMs: number;
  private readonly fetcher: PaytrFetch;
  private readonly testMode: boolean;
  private readonly debugOn: boolean;
  private readonly okUrl: string;
  private readonly failUrl: string;
  private readonly noInstallment: string;
  private readonly maxInstallment: string;

  constructor(config?: PaytrProviderConfig, fetcher: PaytrFetch = fetch) {
    this.merchantId = (
      config?.merchantId ??
      process.env.PAYTR_MERCHANT_ID ??
      ''
    ).trim();
    this.merchantKey = (
      config?.merchantKey ??
      process.env.PAYTR_MERCHANT_KEY ??
      ''
    ).trim();
    this.merchantSalt = (
      config?.merchantSalt ??
      process.env.PAYTR_MERCHANT_SALT ??
      ''
    ).trim();
    this.configured = Boolean(
      this.merchantId && this.merchantKey && this.merchantSalt,
    );
    const timeout = Number(
      config?.timeoutMs ?? process.env.PAYMENT_PROVIDER_TIMEOUT_MS,
    );
    this.timeoutMs =
      Number.isFinite(timeout) && timeout > 0
        ? Math.floor(timeout)
        : DEFAULT_TIMEOUT_MS;
    this.testMode =
      config?.testMode ??
      parsePaytrBoolean(process.env.PAYTR_TEST_MODE) ??
      process.env.NODE_ENV !== 'production';
    this.debugOn =
      config?.debugOn ?? parsePaytrBoolean(process.env.PAYTR_DEBUG_ON) ?? false;
    const maxInstallment =
      config?.maxInstallment ?? process.env.PAYTR_MAX_INSTALLMENT;
    const parsedMaxInstallment = Number(maxInstallment);
    const hasInstallmentLimit =
      Number.isInteger(parsedMaxInstallment) &&
      parsedMaxInstallment >= 2 &&
      parsedMaxInstallment <= 12;
    this.noInstallment = String(
      config?.noInstallment ?? (hasInstallmentLimit ? 0 : 1),
    );
    this.maxInstallment = hasInstallmentLimit
      ? String(parsedMaxInstallment)
      : '0';
    this.okUrl = config?.okUrl ?? '';
    this.failUrl = config?.failUrl ?? this.okUrl;
    this.fetcher = fetcher;
  }

  isConfigured(): boolean {
    return this.configured;
  }

  /** PayTR'de her uç nokta için aynı HMAC-SHA256/Base64 kuralı kullanılır. */
  private hash(message: string): string {
    return crypto
      .createHmac('sha256', this.merchantKey)
      .update(message)
      .digest('base64');
  }

  private async post(
    url: string,
    fields: Record<string, string>,
  ): Promise<Record<string, any>> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetcher(url, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(fields).toString(),
        signal: controller.signal,
      });
      const body = await response.text();
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const parsed: unknown = JSON.parse(body);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Invalid JSON response');
      }
      return parsed as Record<string, any>;
    } finally {
      clearTimeout(timer);
    }
  }

  private basket(params: PaymentInitializeParams): string {
    const targetCents = toCents(params.price);
    const items = params.basketItems ?? [];
    const valid =
      items.length > 0 &&
      items.every((item) => toCents(item.price) > 0) &&
      items.reduce((sum, item) => sum + toCents(item.price), 0) === targetCents;
    const basket = valid
      ? items.map((item) => [
          item.name,
          fromCents(toCents(item.price)).toFixed(2),
          1,
        ])
      : [['Sipariş', fromCents(targetCents).toFixed(2), 1]];
    return Buffer.from(JSON.stringify(basket)).toString('base64');
  }

  async initializePayment(
    params: PaymentInitializeParams,
  ): Promise<PaymentInitializeResult> {
    if (!this.isConfigured())
      throw new ServiceUnavailableException(
        'Ödeme sağlayıcısı yapılandırılmamış',
      );
    const oid = merchantOrderId(params);
    const paymentAmount = String(toCents(params.price));
    const userBasket = this.basket(params);
    const noInstallment = this.noInstallment;
    const maxInstallment = this.maxInstallment;
    const testMode = this.testMode ? '1' : '0';
    const hashStr = [
      this.merchantId,
      params.buyer.ip,
      oid,
      cleanIdentity(params.buyer.email).slice(0, 100),
      paymentAmount,
      userBasket,
      noInstallment,
      maxInstallment,
      'TL',
      testMode,
    ].join('');
    const buyerName = cleanIdentity(
      `${params.buyer.name} ${params.buyer.surname}`,
    )
      .replace(/\s+/g, ' ')
      .trim();
    const address =
      params.billingAddress.address || params.buyer.registrationAddress;
    const form: Record<string, string> = {
      merchant_id: this.merchantId,
      user_ip: params.buyer.ip,
      merchant_oid: oid,
      email: cleanIdentity(params.buyer.email).slice(0, 100),
      payment_amount: paymentAmount,
      paytr_token: this.hash(hashStr + this.merchantSalt),
      user_basket: userBasket,
      debug_on: this.debugOn ? '1' : '0',
      no_installment: noInstallment,
      max_installment: maxInstallment,
      user_name: buyerName.slice(0, 60),
      user_address: cleanIdentity(address).slice(0, 400),
      user_phone: params.buyer.gsmNumber.slice(0, 20),
      merchant_ok_url: withOrderId(this.okUrl, params.orderId),
      merchant_fail_url: withOrderId(this.failUrl, params.orderId),
      // PayTR form süresi 30 dk; attempt TTL 35 dk olduğundan mutabakat için pay bırakır.
      timeout_limit: '30',
      currency: 'TL',
      test_mode: testMode,
      lang: 'tr',
    };
    try {
      const result = await this.post(
        `${PAYTR_BASE_URL}/odeme/api/get-token`,
        form,
      );
      if (
        result.status === 'success' &&
        typeof result.token === 'string' &&
        result.token
      ) {
        return {
          status: 'SUCCESS',
          reference: oid,
          presentation: {
            kind: 'iframe',
            url: `${PAYTR_BASE_URL}/odeme/guvenli/${encodeURIComponent(result.token)}`,
          },
          rawResponse: sanitizePaytrResponse(result),
        };
      }
      return {
        status: 'FAILURE',
        errorMessage: String(
          result.reason || 'PayTR ödeme formu başlatılamadı',
        ),
        rawResponse: sanitizePaytrResponse(result),
      };
    } catch (error) {
      this.logger.warn(
        `PayTR ödeme formu başlatılamadı: ${error instanceof Error ? error.message : 'ağ hatası'}`,
      );
      return {
        status: 'FAILURE',
        errorMessage: 'PayTR ödeme formu başlatılamadı',
      };
    }
  }

  async handleCallback(
    params: PaymentCallbackParams,
  ): Promise<PaymentCallbackVerificationResult> {
    const payload = params.payload ?? {};
    const oid = payload.merchant_oid || '';
    const rawStatus = payload.status || '';
    const status = rawStatus.toLowerCase();
    const totalAmount = payload.total_amount || '';
    const signature = payload.hash || '';
    const paymentAmount = parseCents(payload.payment_amount);
    if (
      !oid ||
      !status ||
      !totalAmount ||
      !signature ||
      !payload.currency ||
      paymentAmount === undefined
    ) {
      return {
        status: 'FAILURE',
        invalidRequest: true,
        orderId: '',
        transactionId: '',
        errorMessage: 'PayTR bildirimi zorunlu alanları içermiyor',
      };
    }
    const expected = this.hash(
      oid + this.merchantSalt + rawStatus + totalAmount,
    );
    if (!safeBase64Equal(expected, signature)) {
      return {
        status: 'FAILURE',
        invalidRequest: true,
        orderId: '',
        transactionId: '',
        errorMessage: 'PayTR bildirimi imzası geçersiz',
      };
    }
    if (!/^\d+$/.test(totalAmount)) {
      return {
        status: 'FAILURE',
        invalidRequest: true,
        orderId: '',
        transactionId: '',
        errorMessage: 'PayTR bildirimi tutarı geçersiz',
      };
    }
    if (!this.testMode && payload.test_mode === '1') {
      this.logger.error(
        `ALARM: Canlı PayTR sağlayıcısına test ödemesi bildirildi (merchant_oid=${oid})`,
      );
      return {
        status: 'FAILURE',
        invalidRequest: true,
        orderId: '',
        transactionId: '',
        errorMessage: 'Canlı ödeme sağlayıcısında test ödemesi reddedildi',
      };
    }
    const paidPrice = Number(totalAmount);
    const success = status === 'success' && paidPrice !== undefined;
    return {
      status: success ? 'SUCCESS' : 'FAILURE',
      paymentStatus: success ? 'SUCCESS' : 'FAILURE',
      reference: oid,
      orderId: '',
      transactionId: oid,
      price: paymentAmount / 100,
      paidPrice: paidPrice === undefined ? undefined : paidPrice / 100,
      currency: normalizeCurrency(payload.currency),
      itemTransactions: success
        // Taksitli tam iadede return_amount total_amount mı payment_amount mı — PayTR test modunda doğrulanmalı.
        ? [{ itemId: oid, paymentTransactionId: oid, price: paidPrice / 100 }]
        : undefined,
      errorMessage: success
        ? undefined
        : [payload.failed_reason_code, payload.failed_reason_msg]
            .filter(Boolean)
            .join(': ') || 'PayTR ödemesi başarısız',
      rawResponse: sanitizePaytrResponse(payload),
    };
  }

  async queryPayment(
    params: PaymentQueryParams,
  ): Promise<PaymentCallbackVerificationResult> {
    const oid = params.reference?.trim() || '';
    if (!oid) return pendingResult('', 'PayTR merchant_oid eksik');
    const form = {
      merchant_id: this.merchantId,
      merchant_oid: oid,
      paytr_token: this.hash(this.merchantId + oid + this.merchantSalt),
    };
    try {
      const result = await this.post(
        `${PAYTR_BASE_URL}/odeme/durum-sorgu`,
        form,
      );
      if (result.status === 'success') {
        const price = parseAmount(result.payment_amount);
        const paidPrice = parseAmount(result.payment_total);
        if (price === undefined || paidPrice === undefined) {
          return pendingResult(
            oid,
            'PayTR ödeme tutarı ayrıştırılamadı',
            sanitizePaytrResponse(result),
          );
        }
        // Durum sorgusu yanıtındaki payment_amount ve payment_total birimi TL kabul edilmiştir; PayTR test modunda doğrulanmalı.
        if (Array.isArray(result.returns) && result.returns.length > 0) {
          this.logger.warn(
            `PayTR durum sorgusunda iade kaydı bulundu; ödeme onaylanmadı (merchant_oid=${oid})`,
          );
          return pendingResult(
            oid,
            'PayTR ödemesinde iade bulundu; tutar mutabakatı gerekli',
            sanitizePaytrResponse(result),
          );
        }
        return {
          status: 'SUCCESS',
          paymentStatus: 'SUCCESS',
          reference: oid,
          orderId: '',
          transactionId: oid,
          price,
          paidPrice,
          currency: normalizeCurrency(result.currency),
          itemTransactions: [
            { itemId: oid, paymentTransactionId: oid, price: paidPrice },
          ],
          rawResponse: sanitizePaytrResponse(result),
        };
      }
      if (result.status === 'error' && String(result.err_no) === '004') {
        return {
          status: 'FAILURE',
          paymentStatus: 'FAILURE',
          reference: oid,
          orderId: '',
          transactionId: '',
          errorMessage: String(
            result.err_msg || 'PayTR başarılı ödeme bulamadı',
          ),
          rawResponse: sanitizePaytrResponse(result),
        };
      }
      return pendingResult(
        oid,
        'PayTR ödeme durumu belirsiz',
        sanitizePaytrResponse(result),
      );
    } catch (error) {
      this.logger.warn(
        `PayTR ödeme sorgusu başarısız: ${error instanceof Error ? error.message : 'ağ hatası'}`,
      );
      return pendingResult(oid, 'PayTR ödeme durumu şu anda doğrulanamıyor');
    }
  }

  async cancelPayment(
    params: PaymentCancelParams,
  ): Promise<PaymentRefundResult> {
    void params;
    return { status: 'FAILURE', errorMessage: 'NOT_SUPPORTED' };
  }

  async refundPayment(
    params: PaymentRefundParams,
  ): Promise<PaymentRefundResult> {
    const merchantOid = params.paymentTransactionId;
    const returnAmount = fromCents(toCents(params.amount)).toFixed(2);
    const referenceNo =
      params.conversationId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 64) ||
      'PMREFUND';
    const form = {
      merchant_id: this.merchantId,
      merchant_oid: merchantOid,
      return_amount: returnAmount,
      paytr_token: this.hash(
        this.merchantId + merchantOid + returnAmount + this.merchantSalt,
      ),
      reference_no: referenceNo,
    };
    try {
      const result = await this.post(`${PAYTR_BASE_URL}/odeme/iade`, form);
      if (result.status === 'success')
        return {
          status: 'SUCCESS',
          providerRefId: referenceNo,
          rawResponse: sanitizePaytrResponse(result),
        };
      return {
        status: 'FAILURE',
        errorMessage: `${result.err_no || result.status || 'error'}: ${result.err_msg || result.reason || 'PayTR iadesi başarısız'}`,
        rawResponse: sanitizePaytrResponse(result),
      };
    } catch (error) {
      this.logger.warn(
        `PayTR iade sonucu belirsiz: ${error instanceof Error ? error.message : 'ağ hatası'}`,
      );
      return {
        status: 'UNKNOWN',
        errorMessage: 'PayTR iade sonucu doğrulanamıyor',
      };
    }
  }

  verifyWebhookSignature(): boolean {
    return false;
  }
}

function safeBase64Equal(expected: string, actual: string): boolean {
  const left = Buffer.from(expected);
  const right = Buffer.from(actual);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function parsePaytrBoolean(value?: string): boolean | undefined {
  if (value === undefined) return undefined;
  switch (value.trim().toLowerCase()) {
    case '1':
    case 'true':
      return true;
    case '0':
    case 'false':
      return false;
    default:
      return undefined;
  }
}

function normalizeCurrency(currency?: string): string {
  return !currency || currency.toUpperCase() === 'TL'
    ? 'TRY'
    : currency.toUpperCase();
}

function pendingResult(
  reference: string,
  errorMessage: string,
  rawResponse?: unknown,
): PaymentCallbackVerificationResult {
  return {
    status: 'FAILURE',
    pending: true,
    reference,
    orderId: '',
    transactionId: '',
    errorMessage,
    rawResponse,
  };
}
