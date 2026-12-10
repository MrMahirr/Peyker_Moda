import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import Iyzipay = require('iyzipay');
import { toCents } from '../../../common/utils';
import { sanitizeProviderResponse } from '../payment.types';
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
  PaymentItemTransaction,
} from './payment.provider.interface';

export interface IyzicoProviderConfig {
  apiKey?: string;
  secretKey?: string;
  uri?: string;
  enabledInstallments?: number[];
  timeoutMs?: number;
}

export const IYZICO_PROVIDER_KEY = 'iyzico';
export const DEFAULT_PAYMENT_PROVIDER_TIMEOUT_MS = 20_000;
const DEFAULT_ENABLED_INSTALLMENTS = [1];
const SANDBOX_BASE_URL = 'https://sandbox-api.iyzipay.com';

const TRANSIENT_NETWORK_ERROR_CODES = new Set([
  'ETIMEDOUT',
  'ESOCKETTIMEDOUT',
  'ECONNREFUSED',
  'ECONNRESET',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ENOTFOUND',
  'EAI_AGAIN',
  'EPIPE',
]);

class ProviderTimeoutError extends Error {
  constructor(operation: string, timeoutMs: number) {
    super(
      `Ödeme sağlayıcısı yanıt vermedi (${operation}, zaman aşımı=${timeoutMs}ms)`,
    );
    this.name = 'ProviderTimeoutError';
  }
}

/**
 * İyzico'nun yanıt imza doğrulamasında kullandığı fiyat formatlama kuralı:
 * Sondaki gereksiz sıfırları atar, tam sayılara ".0" eklemez
 * (100 -> "100", "100.00" -> "100", "10.50" -> "10.5").
 */
export function formatIyzicoPrice(
  price: number | string | undefined | null,
): string {
  if (price === undefined || price === null || price === '') {
    return '';
  }
  const numeric = typeof price === 'number' ? price : Number(price);
  if (!Number.isFinite(numeric)) {
    return String(price);
  }
  return parseFloat(String(price)).toString();
}

export function computeIyzicoRetrieveSignature(
  secretKey: string,
  fields: {
    paymentStatus?: string | null;
    paymentId?: string | number | null;
    currency?: string | null;
    basketId?: string | null;
    conversationId?: string | null;
    paidPrice?: number | string | null;
    price?: number | string | null;
    token?: string | null;
  },
): string {
  const payload = [
    String(fields.paymentStatus ?? ''),
    String(fields.paymentId ?? ''),
    String(fields.currency ?? ''),
    String(fields.basketId ?? ''),
    String(fields.conversationId ?? ''),
    formatIyzicoPrice(fields.paidPrice),
    formatIyzicoPrice(fields.price),
    String(fields.token ?? ''),
  ].join(':');

  return crypto.createHmac('sha256', secretKey).update(payload).digest('hex');
}

function toSignaturePart(value: unknown): string {
  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return String(value);
  }
  return '';
}

export function computeIyzicoWebhookSignature(
  secretKey: string,
  payload: {
    iyziEventType?: unknown;
    iyziPaymentId?: unknown;
    token?: unknown;
    paymentConversationId?: unknown;
    status?: unknown;
  },
): string {
  const data =
    secretKey +
    toSignaturePart(payload.iyziEventType) +
    toSignaturePart(payload.iyziPaymentId) +
    toSignaturePart(payload.token) +
    toSignaturePart(payload.paymentConversationId) +
    toSignaturePart(payload.status);

  return crypto.createHmac('sha256', secretKey).update(data).digest('hex');
}

export function safeHexEqual(expected: string, actual: string): boolean {
  const normExpected = expected.trim().toLowerCase();
  const normActual = actual.trim().toLowerCase();
  if (!normExpected || normExpected.length !== normActual.length) {
    return false;
  }
  const bufExpected = Buffer.from(normExpected, 'utf8');
  const bufActual = Buffer.from(normActual, 'utf8');
  if (bufExpected.length !== bufActual.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufExpected, bufActual);
}

export function parseEnabledInstallments(
  raw?: string | number[],
  logger?: Logger,
): number[] {
  if (Array.isArray(raw)) {
    const valid = Array.from(
      new Set(raw.filter((n) => Number.isInteger(n) && n >= 1 && n <= 12)),
    );
    return valid.length > 0 ? valid : [...DEFAULT_ENABLED_INSTALLMENTS];
  }

  if (typeof raw !== 'string' || !raw.trim()) {
    return [...DEFAULT_ENABLED_INSTALLMENTS];
  }

  const parts = raw
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length === 0) {
    return [...DEFAULT_ENABLED_INSTALLMENTS];
  }

  const parsed: number[] = [];
  for (const part of parts) {
    if (!/^\d+$/.test(part)) {
      logger?.warn(
        `Geçersiz IYZICO_ENABLED_INSTALLMENTS değeri ("${raw}"); varsayılan [1] kullanılacak`,
      );
      return [...DEFAULT_ENABLED_INSTALLMENTS];
    }
    const num = Number(part);
    if (!Number.isInteger(num) || num < 1 || num > 12) {
      logger?.warn(
        `Geçersiz IYZICO_ENABLED_INSTALLMENTS değeri ("${raw}"); varsayılan [1] kullanılacak`,
      );
      return [...DEFAULT_ENABLED_INSTALLMENTS];
    }
    parsed.push(num);
  }

  const unique = Array.from(new Set(parsed));
  return unique.length > 0 ? unique : [...DEFAULT_ENABLED_INSTALLMENTS];
}

function parseTimeoutMs(raw?: number | string): number {
  const numeric = typeof raw === 'number' ? raw : Number(raw);
  if (Number.isFinite(numeric) && numeric > 0) {
    return Math.floor(numeric);
  }
  return DEFAULT_PAYMENT_PROVIDER_TIMEOUT_MS;
}

function parseFiniteNumber(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : undefined;
}

function isTransientProviderError(error: unknown): boolean {
  if (error instanceof ProviderTimeoutError) {
    return true;
  }
  if (!error || typeof error !== 'object') {
    return false;
  }
  const errObj = error as {
    code?: unknown;
    errno?: unknown;
    statusCode?: unknown;
    message?: unknown;
  };
  if (
    typeof errObj.code === 'string' &&
    TRANSIENT_NETWORK_ERROR_CODES.has(errObj.code.toUpperCase())
  ) {
    return true;
  }
  if (
    typeof errObj.statusCode === 'number' &&
    errObj.statusCode >= 500 &&
    errObj.statusCode < 600
  ) {
    return true;
  }
  if (typeof errObj.message === 'string') {
    const lower = errObj.message.toLowerCase();
    if (
      lower.includes('timeout') ||
      lower.includes('timed out') ||
      lower.includes('econnrefused') ||
      lower.includes('econnreset') ||
      lower.includes('socket hang up')
    ) {
      return true;
    }
  }
  return false;
}

function extractOrderIdFromConversation(conversationId?: string): string {
  if (!conversationId) {
    return '';
  }
  const sepIndex = conversationId.indexOf(':');
  return sepIndex > 0 ? conversationId.slice(0, sepIndex) : conversationId;
}

@Injectable()
export class IyzicoPaymentProvider implements PaymentProvider {
  readonly key = IYZICO_PROVIDER_KEY;
  readonly label = 'iyzico';
  readonly callbackResponse = 'redirect';

  private readonly logger = new Logger(IyzicoPaymentProvider.name);
  private readonly iyzipay: any | null;
  private readonly configured: boolean;
  private readonly secretKey: string;
  private readonly timeoutMs: number;
  private readonly defaultEnabledInstallments: number[];

  constructor(config?: IyzicoProviderConfig, iyzipayClient?: any) {
    this.secretKey = (
      config?.secretKey ??
      process.env.IYZICO_SECRET_KEY ??
      ''
    ).trim();
    this.timeoutMs = parseTimeoutMs(
      config?.timeoutMs ?? process.env.PAYMENT_PROVIDER_TIMEOUT_MS,
    );
    this.defaultEnabledInstallments = parseEnabledInstallments(
      config?.enabledInstallments ?? process.env.IYZICO_ENABLED_INSTALLMENTS,
      this.logger,
    );

    if (iyzipayClient) {
      this.iyzipay = iyzipayClient;
      this.configured = true;
      return;
    }

    const apiKey = (config?.apiKey ?? process.env.IYZICO_API_KEY ?? '').trim();
    const uri = (
      config?.uri?.trim() ||
      process.env.IYZICO_BASE_URL?.trim() ||
      SANDBOX_BASE_URL
    ).trim();

    if (!apiKey || !this.secretKey || !uri) {
      this.iyzipay = null;
      this.configured = false;
      return;
    }

    this.warnIfEnvironmentMismatch(apiKey, uri);

    this.iyzipay = new Iyzipay({
      apiKey,
      secretKey: this.secretKey,
      uri,
    });
    this.configured = true;
  }

  private warnIfEnvironmentMismatch(apiKey: string, uri: string): void {
    const isSandboxKey = apiKey.toLowerCase().startsWith('sandbox-');
    const isSandboxUrl = uri.toLowerCase().includes('sandbox');

    if (isSandboxKey && !isSandboxUrl) {
      this.logger.warn(
        'İyzico yapılandırma uyarısı: Sandbox API anahtarı (sandbox-*) ile production IYZICO_BASE_URL kullanılıyor',
      );
    } else if (!isSandboxKey && isSandboxUrl) {
      this.logger.warn(
        'İyzico yapılandırma uyarısı: Production API anahtarı ile sandbox IYZICO_BASE_URL kullanılıyor',
      );
    }
  }

  isConfigured(): boolean {
    return this.configured && this.iyzipay !== null;
  }

  private assertConfigured(): any {
    if (!this.isConfigured() || !this.iyzipay) {
      throw new ServiceUnavailableException(
        'Ödeme sağlayıcısı yapılandırılmamış',
      );
    }
    return this.iyzipay;
  }

  private withTimeout<T>(
    operation: string,
    executor: (
      resolve: (value: T) => void,
      reject: (reason?: unknown) => void,
    ) => void,
  ): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) {
          return;
        }
        settled = true;
        reject(new ProviderTimeoutError(operation, this.timeoutMs));
      }, this.timeoutMs);

      const safeResolve = (value: T) => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        resolve(value);
      };

      const safeReject = (reason?: unknown) => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        reject(reason);
      };

      try {
        executor(safeResolve, safeReject);
      } catch (err) {
        safeReject(err);
      }
    });
  }

  private buildBasketItems(params: PaymentInitializeParams) {
    const targetCents = toCents(params.price);
    const provided = params.basketItems ?? [];
    const providedValid =
      provided.length > 0 &&
      provided.every((item) => toCents(item.price) > 0) &&
      provided.reduce((sum, item) => sum + toCents(item.price), 0) ===
        targetCents;

    if (providedValid) {
      return provided.map((item) => ({
        id: item.id,
        name: item.name,
        category1: item.category1 || 'Giyim',
        itemType: Iyzipay.BASKET_ITEM_TYPE.PHYSICAL,
        price: item.price.toFixed(2),
      }));
    }

    return [
      {
        id: params.orderId,
        name: 'Sipariş Sepeti',
        category1: 'Giyim',
        itemType: Iyzipay.BASKET_ITEM_TYPE.PHYSICAL,
        price: params.price.toFixed(2),
      },
    ];
  }

  async initializePayment(
    params: PaymentInitializeParams,
  ): Promise<PaymentInitializeResult> {
    const client = this.assertConfigured();
    const enabledInstallments =
      params.enabledInstallments && params.enabledInstallments.length > 0
        ? parseEnabledInstallments(params.enabledInstallments, this.logger)
        : this.defaultEnabledInstallments;

    return this.withTimeout<PaymentInitializeResult>(
      'checkoutFormInitialize.create',
      (resolve, reject) => {
        const request = {
          locale: Iyzipay.LOCALE.TR,
          conversationId: params.conversationId,
          price: params.price.toFixed(2),
          paidPrice: params.paidPrice.toFixed(2),
          currency: params.currency || Iyzipay.CURRENCY.TRY,
          basketId: params.orderId,
          paymentGroup: Iyzipay.PAYMENT_GROUP.PRODUCT,
          callbackUrl: params.callbackUrl,
          enabledInstallments,
          buyer: {
            id: params.buyer.id,
            name: params.buyer.name,
            surname: params.buyer.surname,
            gsmNumber: params.buyer.gsmNumber,
            email: params.buyer.email,
            identityNumber: params.buyer.identityNumber,
            registrationAddress: params.buyer.registrationAddress,
            ip: params.buyer.ip,
            city: params.buyer.city,
            country: params.buyer.country,
            zipCode: params.buyer.zipCode || '34000',
          },
          shippingAddress: {
            contactName: params.shippingAddress.contactName,
            city: params.shippingAddress.city,
            country: params.shippingAddress.country,
            address: params.shippingAddress.address,
            zipCode: params.shippingAddress.zipCode || '34000',
          },
          billingAddress: {
            contactName: params.billingAddress.contactName,
            city: params.billingAddress.city,
            country: params.billingAddress.country,
            address: params.billingAddress.address,
            zipCode: params.billingAddress.zipCode || '34000',
          },
          basketItems: this.buildBasketItems(params),
        };

        client.checkoutFormInitialize.create(
          request,
          (err: unknown, result: any) => {
            if (err) {
              return reject(err);
            }

            const token =
              typeof result?.token === 'string' && result.token.trim()
                ? result.token.trim()
                : undefined;
            const paymentPageUrl =
              typeof result?.paymentPageUrl === 'string' &&
              result.paymentPageUrl.trim()
                ? result.paymentPageUrl.trim()
                : undefined;
            const sanitizedRaw = sanitizeProviderResponse(result);

            if (result?.status === 'success' && token && paymentPageUrl) {
              resolve({
                status: 'SUCCESS',
                reference: token,
                presentation: { kind: 'redirect', url: paymentPageUrl },
                rawResponse: sanitizedRaw,
              });
            } else {
              resolve({
                status: 'FAILURE',
                errorMessage:
                  result?.errorMessage || 'Ödeme formu başlatılamadı',
                rawResponse: sanitizedRaw,
              });
            }
          },
        );
      },
    );
  }

  private parseItemTransactions(
    rawItems: unknown,
  ): PaymentItemTransaction[] | undefined {
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      return undefined;
    }

    const mapped: PaymentItemTransaction[] = [];
    for (const item of rawItems) {
      if (!item || typeof item !== 'object') {
        continue;
      }
      const record = item as Record<string, unknown>;
      const paymentTransactionId =
        typeof record.paymentTransactionId === 'string'
          ? record.paymentTransactionId.trim()
          : '';
      if (!paymentTransactionId) {
        continue;
      }
      const itemId =
        typeof record.itemId === 'string' ? record.itemId.trim() : '';
      const parsedPrice =
        parseFiniteNumber(record.price) ??
        parseFiniteNumber(record.paidPrice) ??
        0;
      mapped.push({
        itemId,
        paymentTransactionId,
        price: parsedPrice,
      });
    }

    return mapped.length > 0 ? mapped : undefined;
  }

  private verifyRetrieveSignature(result: any, requestToken: string): boolean {
    const signature =
      typeof result?.signature === 'string' ? result.signature.trim() : '';

    if (!signature) {
      if (result?.status === 'success') {
        this.logger.warn(
          'İyzico checkout form yanıtında imza (signature) alanı bulunamadı; geriye dönük uyumluluk için kabul edildi',
        );
      }
      return true;
    }

    if (!this.secretKey) {
      this.logger.error(
        'İyzico yanıt imzası doğrulanamadı: gizli anahtar (secretKey) tanımlı değil',
      );
      return false;
    }

    const expected = computeIyzicoRetrieveSignature(this.secretKey, {
      paymentStatus: result?.paymentStatus,
      paymentId: result?.paymentId,
      currency: result?.currency,
      basketId: result?.basketId,
      conversationId: result?.conversationId,
      paidPrice: result?.paidPrice,
      price: result?.price,
      token: result?.token ?? requestToken,
    });

    const isValid = safeHexEqual(expected, signature);
    if (!isValid) {
      this.logger.error('İyzico checkout form yanıt imzası doğrulanamadı');
    }
    return isValid;
  }

  private async retrieveCheckoutForm(
    params: PaymentQueryParams,
  ): Promise<PaymentCallbackVerificationResult> {
    const client = this.assertConfigured();
    const token = params.reference?.trim();

    if (!token) {
      return {
        status: 'FAILURE',
        orderId: '',
        transactionId: '',
        errorMessage: 'Ödeme doğrulama tokenı eksik',
      };
    }

    try {
      return await this.withTimeout<PaymentCallbackVerificationResult>(
        'checkoutForm.retrieve',
        (resolve, reject) => {
          const request: Record<string, string> = {
            locale: Iyzipay.LOCALE.TR,
            token,
          };
          if (params.conversationId?.trim()) {
            request.conversationId = params.conversationId.trim();
          }

          client.checkoutForm.retrieve(request, (err: unknown, result: any) => {
            if (err) {
              return reject(err);
            }

            const basketId =
              typeof result?.basketId === 'string' && result.basketId.trim()
                ? result.basketId.trim()
                : undefined;
            const conversationId =
              typeof result?.conversationId === 'string' &&
              result.conversationId.trim()
                ? result.conversationId.trim()
                : undefined;
            const orderId =
              basketId || extractOrderIdFromConversation(conversationId) || '';
            const price = parseFiniteNumber(result?.price);
            const paidPrice = parseFiniteNumber(result?.paidPrice);
            const installmentRaw = parseFiniteNumber(result?.installment);
            const installment =
              installmentRaw !== undefined && Number.isInteger(installmentRaw)
                ? installmentRaw
                : undefined;
            const fraudStatusRaw = parseFiniteNumber(result?.fraudStatus);
            const fraudStatus =
              fraudStatusRaw !== undefined && Number.isInteger(fraudStatusRaw)
                ? fraudStatusRaw
                : undefined;
            const paymentStatus =
              typeof result?.paymentStatus === 'string'
                ? result.paymentStatus.toUpperCase()
                : undefined;
            const itemTransactions = this.parseItemTransactions(
              result?.itemTransactions,
            );
            const sanitizedRaw = sanitizeProviderResponse(result);

            const signatureValid = this.verifyRetrieveSignature(result, token);
            if (!signatureValid) {
              const paymentId =
                typeof result?.paymentId === 'string' ? result.paymentId : '';
              const normalizedCurrency =
                typeof result?.currency === 'string'
                  ? result.currency.toUpperCase()
                  : undefined;

              if (paymentStatus === 'SUCCESS') {
                this.logger.error(
                  `İMZA UYUŞMAZLIĞI - manuel inceleme (orderId=${orderId || 'bilinmiyor'}, paymentId=${paymentId || 'yok'}, token=${token})`,
                );
                return resolve({
                  status: 'FAILURE',
                  pending: true,
                  reference: token,
                  paymentStatus,
                  orderId,
                  basketId,
                  conversationId,
                  transactionId: paymentId,
                  price,
                  paidPrice,
                  currency: normalizedCurrency,
                  installment,
                  fraudStatus,
                  itemTransactions,
                  errorMessage:
                    'Ödeme sağlayıcı yanıt imzası uyuşmadı; manuel inceleme gereklidir',
                  rawResponse: sanitizedRaw,
                });
              }

              return resolve({
                status: 'FAILURE',
                reference: token,
                paymentStatus,
                orderId,
                basketId,
                conversationId,
                transactionId: paymentId,
                price,
                paidPrice,
                currency: normalizedCurrency,
                installment,
                fraudStatus,
                itemTransactions,
                errorMessage: 'Ödeme sağlayıcı yanıt imzası geçersiz',
                rawResponse: sanitizedRaw,
              });
            }

            const isVerifiedSuccess =
              result?.status === 'success' && paymentStatus === 'SUCCESS';

            resolve({
              status: isVerifiedSuccess ? 'SUCCESS' : 'FAILURE',
              reference: token,
              paymentStatus,
              orderId,
              basketId,
              conversationId,
              transactionId:
                typeof result?.paymentId === 'string' ? result.paymentId : '',
              price,
              paidPrice,
              currency:
                typeof result?.currency === 'string'
                  ? result.currency.toUpperCase()
                  : undefined,
              installment,
              fraudStatus,
              itemTransactions,
              errorMessage: result?.errorMessage,
              rawResponse: sanitizedRaw,
            });
          });
        },
      );
    } catch (error: unknown) {
      if (isTransientProviderError(error)) {
        const message =
          error instanceof Error
            ? error.message
            : 'Ödeme sağlayıcısına ulaşılamadı';
        this.logger.warn(
          `İyzico sorgusu zaman aşımı/erişim hatası: ${message}`,
        );
        return {
          status: 'FAILURE',
          pending: true,
          reference: token,
          orderId: '',
          conversationId: params.conversationId,
          transactionId: '',
          errorMessage:
            'Ödeme sağlayıcısına ulaşılamadı veya zaman aşımı oluştu',
        };
      }
      throw error;
    }
  }

  async handleCallback(
    params: PaymentCallbackParams,
  ): Promise<PaymentCallbackVerificationResult> {
    // Gövdeden yalnızca token kullanılır; status/conversationId gibi alanlara asla güvenilmez
    const reference = params.payload?.token?.trim();
    if (!reference) {
      return {
        status: 'FAILURE',
        invalidRequest: true,
        orderId: '',
        transactionId: '',
        errorMessage: 'Ödeme doğrulama tokenı zorunludur',
      };
    }
    return this.retrieveCheckoutForm({ reference });
  }

  async queryPayment(
    params: PaymentQueryParams,
  ): Promise<PaymentCallbackVerificationResult> {
    return this.retrieveCheckoutForm(params);
  }

  async cancelPayment(
    params: PaymentCancelParams,
  ): Promise<PaymentRefundResult> {
    const client = this.assertConfigured();

    try {
      return await this.withTimeout<PaymentRefundResult>(
        'cancel.create',
        (resolve, reject) => {
          client.cancel.create(
            {
              locale: Iyzipay.LOCALE.TR,
              conversationId: params.conversationId,
              paymentId: params.paymentId,
              ip: params.ip,
            },
            (err: unknown, result: any) => {
              if (err) {
                return reject(err);
              }
              const sanitizedRaw = sanitizeProviderResponse(result);
              if (result?.status === 'success') {
                resolve({
                  status: 'SUCCESS',
                  providerRefId:
                    typeof result?.paymentId === 'string'
                      ? result.paymentId
                      : params.paymentId,
                  rawResponse: sanitizedRaw,
                });
              } else {
                resolve({
                  status: 'FAILURE',
                  errorMessage:
                    result?.errorMessage ||
                    'Ödeme iptal işlemi sağlayıcı tarafından reddedildi',
                  rawResponse: sanitizedRaw,
                });
              }
            },
          );
        },
      );
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : typeof (error as { message?: unknown })?.message === 'string'
            ? (error as { message: string }).message
            : 'Ödeme iptal işlemi sırasında hata oluştu';
      if (isTransientProviderError(error)) {
        this.logger.error(
          `İyzico cancelPayment zaman aşımı/bağlantı hatası (sonuç belirsiz): ${message}`,
        );
        return {
          status: 'UNKNOWN',
          errorMessage: message,
        };
      }
      this.logger.error(`İyzico cancelPayment hatası: ${message}`);
      return {
        status: 'FAILURE',
        errorMessage: message,
      };
    }
  }

  async refundPayment(
    params: PaymentRefundParams,
  ): Promise<PaymentRefundResult> {
    const client = this.assertConfigured();

    try {
      return await this.withTimeout<PaymentRefundResult>(
        'refund.create',
        (resolve, reject) => {
          client.refund.create(
            {
              locale: Iyzipay.LOCALE.TR,
              conversationId: params.conversationId,
              paymentTransactionId: params.paymentTransactionId,
              price: params.amount.toFixed(2),
              currency: Iyzipay.CURRENCY.TRY,
              ip: params.ip,
            },
            (err: unknown, result: any) => {
              if (err) {
                return reject(err);
              }
              const sanitizedRaw = sanitizeProviderResponse(result);
              if (result?.status === 'success') {
                resolve({
                  status: 'SUCCESS',
                  providerRefId:
                    typeof result?.paymentTransactionId === 'string'
                      ? result.paymentTransactionId
                      : typeof result?.paymentId === 'string'
                        ? result.paymentId
                        : params.paymentTransactionId,
                  rawResponse: sanitizedRaw,
                });
              } else {
                resolve({
                  status: 'FAILURE',
                  errorMessage:
                    result?.errorMessage ||
                    'Ödeme iade işlemi sağlayıcı tarafından reddedildi',
                  rawResponse: sanitizedRaw,
                });
              }
            },
          );
        },
      );
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : typeof (error as { message?: unknown })?.message === 'string'
            ? (error as { message: string }).message
            : 'Ödeme iade işlemi sırasında hata oluştu';
      if (isTransientProviderError(error)) {
        this.logger.error(
          `İyzico refundPayment zaman aşımı/bağlantı hatası (sonuç belirsiz): ${message}`,
        );
        return {
          status: 'UNKNOWN',
          errorMessage: message,
        };
      }
      this.logger.error(`İyzico refundPayment hatası: ${message}`);
      return {
        status: 'FAILURE',
        errorMessage: message,
      };
    }
  }

  verifyWebhookSignature(
    headers: Record<string, string | string[] | undefined>,
    body: unknown,
  ): boolean {
    if (!this.secretKey || !headers || !body || typeof body !== 'object') {
      return false;
    }

    let rawSignature: string | string[] | undefined;
    for (const [headerName, headerValue] of Object.entries(headers)) {
      if (headerName.toLowerCase() === 'x-iyz-signature-v3') {
        rawSignature = headerValue;
        break;
      }
    }

    const signature = Array.isArray(rawSignature)
      ? rawSignature[0]?.trim()
      : typeof rawSignature === 'string'
        ? rawSignature.trim()
        : '';

    if (!signature) {
      return false;
    }

    const payload = body as Record<string, unknown>;
    const expected = computeIyzicoWebhookSignature(this.secretKey, {
      iyziEventType: payload.iyziEventType,
      iyziPaymentId: payload.iyziPaymentId,
      token: payload.token,
      paymentConversationId: payload.paymentConversationId,
      status: payload.status,
    });

    return safeHexEqual(expected, signature);
  }
}
