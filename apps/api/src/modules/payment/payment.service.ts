import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DEFAULT_STOREFRONT_URL } from '../../config/env.validation';
import * as crypto from 'crypto';
import {
  OrderStatus,
  PaymentAttempt,
  PaymentAttemptStatus,
  PaymentKind,
  PaymentMethod,
  PaymentStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  type PaymentProvider,
  type PaymentInitializeParams,
  type PaymentAddressParams,
  type PaymentBuyerParams,
  type PaymentBasketItemParams,
  type PaymentCallbackVerificationResult,
  type PaymentItemTransaction,
  type PaymentPresentation,
} from './providers/payment.provider.interface';
import { PaymentProviderRegistry } from './providers/payment-provider.registry';
import {
  IYZICO_PROVIDER_KEY,
  IyzicoPaymentProvider,
  parseEnabledInstallments,
} from './providers/iyzico.payment.provider';
import { PaymentAttemptsQueryDto } from './dto';
import {
  createPaginatedResult,
  fromCents,
  getPaginationParams,
  normalizeTurkishMobilePhone,
  PaginatedResult,
  toCents,
} from '../../common/utils';
import {
  ADMIN_PAYMENT_ATTEMPT_SELECT,
  AdminPaymentAttemptWithOrderItem,
  resolveAdminOrderCustomerName,
  sanitizeProviderResponse,
  serializeAdminPaymentAttempt,
} from './payment.types';
import { parseFrozenContractSnapshot } from '../legal/legal.types';
import { EmailService } from '../email/email.service';
import {
  DEFAULT_PAYMENT_ACTIVE_PROVIDER,
  PaymentSettingsService,
} from '../settings/payment-settings.service';
import {
  isPaymentSessionActor,
  type PaymentSessionActor,
} from './payment-session-token.service';

const STAFF_ROLES = new Set(['admin', 'manager', 'staff']);
const EXPECTED_CURRENCY = 'TRY';
const MIN_RESERVATION_WINDOW_MS = 5 * 60_000;
const PAYMENT_ATTEMPT_TTL_MS = 35 * 60_000;
const RECONCILE_LOOKAHEAD_MS = 5 * 60_000;
const STALE_ATTEMPT_GRACE_MS = 24 * 60 * 60_000;
/**
 * iyzico Checkout Form token ömrü ~30 dk, PaymentAttempt ömrü 35 dk (PAYMENT_ATTEMPT_TTL_MS) olduğundan
 * expiresAt sonrası tahsilat durumu değişemez. İptal edilmiş siparişlerin EXPIRED denemeleri yalnızca
 * expiresAt + 2 saatlik ek güvenlik penceresi içinde geç tahsilata karşı sorgulanır; bu sorgu
 * [status, expiresAt] indeksini kullanır ve müşteri iptali gibi expiresAt'i henüz dolmamış denemeleri de kapsar.
 */
const LATE_CHARGE_RECONCILE_GRACE_MS = 2 * 60 * 60_000;
const REFUND_LOCK_TTL_MS = 10 * 60_000;
const RECONCILE_BATCH_SIZE = 100;
/**
 * Bireysel e-ticaret ödemelerinde TCKN toplanmadığında iyzico'nun kabul ettiği
 * varsayılan yer tutucu kimlik numarası.
 */
const DEFAULT_IYZICO_IDENTITY_NUMBER = '11111111111';
const BASIC_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UNKNOWN_REFUND_ATTEMPT_NOTE =
  'Sağlayıcı yanıtı belirsiz (zaman aşımı), panelden kontrol edin';
const PROVIDER_UNAVAILABLE_NOTE =
  'Ödeme sağlayıcısı kayıtlı değil veya yapılandırılmamış; otomatik iptal/iade yapılamadı, sağlayıcı panelinden iade edin';
/** Sağlayıcı iptali desteklemiyorsa `cancelPayment` bu hata mesajıyla FAILURE döner; servis iadeye düşer. */
const CANCEL_NOT_SUPPORTED = 'NOT_SUPPORTED';
const toCancelFailureReason = (errorMessage?: string): string | undefined =>
  errorMessage === CANCEL_NOT_SUPPORTED ? undefined : errorMessage;
const buildUnknownRefundUserMessage = (providerLabel: string): string =>
  `İade sonucu belirsiz, ${providerLabel} panelinden kontrol edip 'iade doğrulandı' ile iptal edebilirsiniz`;
/**
 * Çok sağlayıcılı döneme geçmeden önce oluşan, `PaymentAttempt` kaydı olmayan
 * ödemeler yalnızca iyzico ile alınmıştır. Yeni akış her ödemede attempt (ve
 * `attempt.provider`) yazdığından, attempt'siz iade yalnızca bu eski kayıtlara düşer.
 */
const LEGACY_ATTEMPTLESS_PROVIDER_KEY = IYZICO_PROVIDER_KEY;

export type PaymentVerificationSource = 'callback' | 'webhook' | 'reconcile';

export interface StandardPaymentActor {
  kind?: 'customer' | 'staff';
  id: string;
  email?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  roleName?: string;
  role?: { name?: string };
}

export type PaymentActor = StandardPaymentActor | PaymentSessionActor;

export interface CheckoutFormInitResponse {
  /** Denemenin sağlayıcı referansı (iyzico'da Checkout Form tokenı). */
  token: string;
  /** Geriye dönük uyumluluk: yalnız `redirect` sunumunda dolu. */
  paymentPageUrl?: string;
  presentation: PaymentPresentation;
}

export type PaymentCallbackResponseMode = PaymentProvider['callbackResponse'];

export interface PaymentCallbackResponse {
  status: 'success' | 'failure' | 'pending';
  message: string;
  orderId?: string;
  /**
   * Sonuç kesin değil (sağlayıcıya ulaşılamadı, doğrulama hatası, sipariş çözülemedi vb.).
   * Sunucudan sunucuya bildirimlerde (`plain-ok`) sağlayıcının yeniden denemesi için
   * 200 yerine 503 dönülür; tarayıcı/JSON yanıtlarında kullanılmaz.
   */
  retryable?: boolean;
}

export interface ReconcileOpenAttemptsSummary {
  scanned: number;
  confirmed: number;
  failed: number;
  pending: number;
  lateChargesReversed?: number;
}

export interface ReconcileOrderResult {
  orderConfirmed: boolean;
  hasPendingAttempt: boolean;
  reconciledCount: number;
}

export interface OrderCardRefundParams {
  orderId: string;
  providerPaymentId: string;
  attemptId?: string | null;
  /** Ödemenin kaydedildiği sağlayıcı; deneme bulunamazsa iade bu sağlayıcıya gider. */
  provider?: string | null;
  amount: number;
  isPartial?: boolean;
  ip?: string;
}

export interface OrderCardRefundResult {
  status: 'SUCCESS' | 'FAILURE' | 'UNKNOWN';
  action?: 'CANCELLED' | 'REFUNDED';
  provider?: string;
  providerRefId?: string;
  errorMessage?: string;
}

export interface ConfirmManualProviderRefundParams {
  orderId: string;
  providerPaymentId: string;
  attemptId?: string | null;
  userId: string;
}

export interface ConfirmManualProviderRefundResult {
  status: 'SUCCESS';
  action: 'REFUNDED';
  provider: string;
  providerRefId: string;
  attemptId: string;
  note: string;
}

const CLAIMABLE_ATTEMPT_STATUSES: PaymentAttemptStatus[] = [
  PaymentAttemptStatus.INITIALIZED,
  PaymentAttemptStatus.FAILED,
  PaymentAttemptStatus.EXPIRED,
];

const CLAIMABLE_ATTEMPT_STATUS_SET = new Set<PaymentAttemptStatus>(
  CLAIMABLE_ATTEMPT_STATUSES,
);

const TERMINAL_REVERSAL_ATTEMPT_STATUSES = new Set<PaymentAttemptStatus>([
  PaymentAttemptStatus.CANCELLED,
  PaymentAttemptStatus.REFUNDED,
  PaymentAttemptStatus.REFUND_REQUIRED,
]);

const HANDLED_ATTEMPT_STATUS_SET = new Set<PaymentAttemptStatus>([
  PaymentAttemptStatus.CANCELLED,
  PaymentAttemptStatus.REFUNDED,
  PaymentAttemptStatus.REFUND_REQUIRED,
  PaymentAttemptStatus.REFUND_IN_PROGRESS,
  PaymentAttemptStatus.SUCCEEDED,
]);

@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name);
  private readonly providers: PaymentProviderRegistry;

  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    providers?: PaymentProviderRegistry,
    @Optional()
    private readonly configService?: ConfigService,
    @Optional()
    private readonly emailService?: EmailService,
    @Optional()
    private readonly paymentSettingsService?: PaymentSettingsService,
  ) {
    this.providers =
      providers ?? new PaymentProviderRegistry([new IyzicoPaymentProvider()]);
  }

  async getPaymentConfig(): Promise<{ cardPaymentEnabled: boolean }> {
    const { cardPaymentEnabled } = await this.getCardPaymentState();
    return { cardPaymentEnabled };
  }

  /**
   * Kartla ödeme kullanılabilirliği ve yeni ödemeler için aktif sağlayıcı key'i.
   * Ayar servisi yoksa varsayılan sağlayıcının yapılandırılmış olmasına bakılır.
   */
  private async getCardPaymentState(): Promise<{
    cardPaymentEnabled: boolean;
    activeProviderKey: string;
  }> {
    if (this.paymentSettingsService) {
      const settings = await this.paymentSettingsService.getSettings();
      return {
        cardPaymentEnabled: settings.cardPaymentAvailable,
        activeProviderKey:
          settings.activeProvider ?? DEFAULT_PAYMENT_ACTIVE_PROVIDER,
      };
    }

    return {
      cardPaymentEnabled: this.providers.isConfigured(
        DEFAULT_PAYMENT_ACTIVE_PROVIDER,
      ),
      activeProviderKey: DEFAULT_PAYMENT_ACTIVE_PROVIDER,
    };
  }

  async listAttempts(
    query: PaymentAttemptsQueryDto,
  ): Promise<PaginatedResult<AdminPaymentAttemptWithOrderItem>> {
    const { page, limit, skip } = getPaginationParams({
      page: query.page,
      limit: query.limit ?? 20,
    });

    const where: Prisma.PaymentAttemptWhereInput = query.status
      ? { status: query.status }
      : {
          status: {
            in: [
              PaymentAttemptStatus.REFUND_REQUIRED,
              PaymentAttemptStatus.REFUND_IN_PROGRESS,
            ],
          },
        };

    const [attempts, total] = await Promise.all([
      this.prisma.paymentAttempt.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          ...ADMIN_PAYMENT_ATTEMPT_SELECT,
          order: {
            select: {
              id: true,
              orderNumber: true,
              totalAmount: true,
              status: true,
              paymentStatus: true,
              shippingAddress: true,
              customer: {
                select: {
                  firstName: true,
                  lastName: true,
                },
              },
            },
          },
        },
      }),
      this.prisma.paymentAttempt.count({ where }),
    ]);

    const data: AdminPaymentAttemptWithOrderItem[] = attempts.map(
      (attempt) => ({
        ...serializeAdminPaymentAttempt(attempt),
        order: {
          id: attempt.order.id,
          orderNumber: attempt.order.orderNumber,
          totalAmount: Number(attempt.order.totalAmount),
          status: attempt.order.status,
          paymentStatus: attempt.order.paymentStatus,
          customerName: resolveAdminOrderCustomerName(attempt.order),
        },
      }),
    );

    return createPaginatedResult(data, total, page, limit);
  }

  /**
   * Mevcut bir işlem için sağlayıcıyı key ile çözer. Sağlayıcı kayıtlı değil veya
   * yapılandırılmamışsa ALARM loglanır ve `null` döner; çağıran taraf işlemi atlar
   * veya manuel takibe alır. İşlem ASLA başka bir sağlayıcıya yönlendirilmez.
   */
  private resolveUsableProvider(
    providerKey: string | null | undefined,
    context: string,
  ): PaymentProvider | null {
    const provider = providerKey ? this.providers.get(providerKey) : undefined;
    if (provider?.isConfigured()) {
      return provider;
    }
    this.logger.error(
      `ALARM: Ödeme sağlayıcısı kayıtlı değil veya yapılandırılmamış; işlem başka sağlayıcıya yönlendirilmedi (provider=${providerKey || 'yok'}, ${context})`,
    );
    return null;
  }

  private getProviderLabel(providerKey: string): string {
    return this.providers.get(providerKey)?.label ?? providerKey;
  }

  private isStaffActor(actor: PaymentActor | undefined): boolean {
    if (!actor || isPaymentSessionActor(actor)) {
      return false;
    }
    const roleName = actor.role?.name || actor.roleName;
    return Boolean(roleName && STAFF_ROLES.has(roleName.toLowerCase()));
  }

  private getEnabledInstallments(): number[] {
    const raw =
      this.configService?.get<string>('IYZICO_ENABLED_INSTALLMENTS') ??
      process.env.IYZICO_ENABLED_INSTALLMENTS;
    return parseEnabledInstallments(raw, this.logger);
  }

  getCallbackUrl(): string {
    const baseUrl = (
      this.configService?.get<string>('app.apiPublicUrl') ||
      process.env.API_PUBLIC_URL ||
      `http://localhost:${process.env.PORT || '3000'}`
    ).replace(/\/+$/, '');
    const apiPrefix = (
      this.configService?.get<string>('app.apiPrefix') ||
      process.env.API_PREFIX ||
      'api'
    ).replace(/^\/+|\/+$/g, '');

    return `${baseUrl}/${apiPrefix}/payments/callback`;
  }

  private getStorefrontUrl(): string {
    return (
      this.configService?.get<string>('app.storefrontUrl') ||
      process.env.STOREFRONT_URL ||
      DEFAULT_STOREFRONT_URL
    ).replace(/\/+$/, '');
  }

  buildCallbackRedirectUrl(result: PaymentCallbackResponse): string {
    const storefrontUrl = this.getStorefrontUrl();
    const url = new URL('/odeme/sonuc', `${storefrontUrl}/`);
    url.searchParams.set('status', result.status);
    if (result.orderId) {
      url.searchParams.set('orderId', result.orderId);
    }
    if (result.message) {
      url.searchParams.set('message', result.message);
    }
    return url.toString();
  }

  private extractBuyerAndAddress(
    order: {
      id: string;
      customerId?: string | null;
      shippingAddress?: any;
      customer?: {
        id?: string;
        firstName?: string | null;
        lastName?: string | null;
        email?: string | null;
        phone?: string | null;
        address?: string | null;
        city?: string | null;
        district?: string | null;
        postalCode?: string | null;
      } | null;
    },
    actor: PaymentActor | undefined,
    ip: string | undefined,
  ): {
    buyer: PaymentBuyerParams;
    shippingAddress: PaymentAddressParams;
    billingAddress: PaymentAddressParams;
  } {
    const shipping =
      order.shippingAddress &&
      typeof order.shippingAddress === 'object' &&
      !Array.isArray(order.shippingAddress)
        ? (order.shippingAddress as Record<string, any>)
        : {};

    const standardActor =
      actor && !isPaymentSessionActor(actor) ? actor : undefined;

    const rawFullName =
      (typeof shipping.fullName === 'string' && shipping.fullName.trim()) ||
      [order.customer?.firstName, order.customer?.lastName]
        .filter(Boolean)
        .join(' ')
        .trim() ||
      [standardActor?.firstName, standardActor?.lastName]
        .filter(Boolean)
        .join(' ')
        .trim() ||
      'Misafir Müşteri';

    const nameParts = rawFullName.split(/\s+/).filter(Boolean);
    const firstName =
      order.customer?.firstName?.trim() || nameParts[0] || 'Misafir';
    const lastName =
      order.customer?.lastName?.trim() ||
      nameParts.slice(1).join(' ').trim() ||
      'Müşteri';

    const email =
      (typeof shipping.email === 'string' && shipping.email.trim()) ||
      order.customer?.email?.trim() ||
      '';
    if (!email || !BASIC_EMAIL_REGEX.test(email)) {
      throw new BadRequestException('Geçerli bir e-posta adresi gerekli');
    }

    const shippingPhone =
      typeof shipping.phone === 'string' ? shipping.phone.trim() : '';
    const customerPhone = order.customer?.phone?.trim() || '';
    const gsmNumber =
      normalizeTurkishMobilePhone(shippingPhone) ??
      normalizeTurkishMobilePhone(customerPhone);
    if (!gsmNumber) {
      throw new BadRequestException(
        'Geçerli bir cep telefonu numarası gerekli',
      );
    }

    const normalizedIp =
      typeof ip === 'string' ? ip.trim().replace(/^::ffff:/i, '') : '';
    if (!normalizedIp) {
      throw new BadRequestException('İstemci IP adresi belirlenemedi');
    }

    const city =
      (typeof shipping.city === 'string' && shipping.city.trim()) ||
      order.customer?.city?.trim() ||
      'Istanbul';

    const streetAddress =
      (typeof shipping.address === 'string' && shipping.address.trim()) ||
      order.customer?.address?.trim() ||
      '';
    const district =
      (typeof shipping.district === 'string' && shipping.district.trim()) ||
      order.customer?.district?.trim() ||
      '';
    const fullAddress =
      [streetAddress, district].filter(Boolean).join(', ') || 'Türkiye';

    const zipCode =
      (typeof shipping.postalCode === 'string' && shipping.postalCode.trim()) ||
      order.customer?.postalCode?.trim() ||
      '34000';

    const buyer: PaymentBuyerParams = {
      id:
        order.customerId || order.customer?.id || standardActor?.id || order.id,
      name: firstName,
      surname: lastName,
      gsmNumber,
      email,
      identityNumber: DEFAULT_IYZICO_IDENTITY_NUMBER,
      registrationAddress: fullAddress,
      ip: normalizedIp,
      city,
      country: 'Turkey',
      zipCode,
    };

    const addressPayload: PaymentAddressParams = {
      contactName: rawFullName,
      city,
      country: 'Turkey',
      address: fullAddress,
      zipCode,
    };

    return {
      buyer,
      shippingAddress: addressPayload,
      billingAddress: addressPayload,
    };
  }

  private buildBasketItems(
    order: {
      id: string;
      totalAmount: any;
      items?: Array<{
        id: string;
        total: any;
        variant?: {
          product?: {
            name?: string | null;
            category?: { name?: string | null } | null;
          } | null;
        } | null;
      }>;
    },
    totalAmount: number,
  ): PaymentBasketItemParams[] {
    const items = order.items ?? [];
    const mapped = items.map((item) => ({
      id: item.id,
      name: item.variant?.product?.name || 'Ürün',
      category1: item.variant?.product?.category?.name || 'Giyim',
      price: fromCents(toCents(Number(item.total ?? 0))),
    }));

    const mappedSumCents = mapped.reduce(
      (sum, item) => sum + toCents(item.price),
      0,
    );

    if (
      mapped.length > 0 &&
      mapped.every((item) => toCents(item.price) > 0) &&
      mappedSumCents === toCents(totalAmount)
    ) {
      return mapped;
    }

    return [
      {
        id: order.id,
        name: 'Sipariş Sepeti',
        category1: 'Giyim',
        price: fromCents(toCents(totalAmount)),
      },
    ];
  }

  async initializePayment(
    orderId: string,
    ip: string,
    actor: PaymentActor,
  ): Promise<CheckoutFormInitResponse> {
    const { cardPaymentEnabled, activeProviderKey } =
      await this.getCardPaymentState();
    if (!cardPaymentEnabled) {
      throw new BadRequestException('Kartla ödeme şu anda kullanılamıyor');
    }

    // Yeni ödemeler her zaman ayarlardaki aktif sağlayıcı ile başlatılır
    const provider = this.providers.get(activeProviderKey);
    if (!provider || !provider.isConfigured()) {
      throw new ServiceUnavailableException(
        'Ödeme sağlayıcısı yapılandırılmamış',
      );
    }

    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: {
          include: {
            variant: {
              include: {
                product: {
                  select: {
                    name: true,
                    category: { select: { name: true } },
                  },
                },
              },
            },
          },
        },
        customer: true,
      },
    });

    if (!order) {
      throw new NotFoundException('Sipariş bulunamadı');
    }

    if (isPaymentSessionActor(actor)) {
      const isGuestCustomer =
        Boolean(order.customer) &&
        order.customer!.password === null &&
        order.customer!.googleId === null;
      if (order.id !== actor.orderId || !isGuestCustomer) {
        throw new ForbiddenException(
          'Bu sipariş için ödeme başlatma yetkiniz bulunmamaktadır',
        );
      }
    } else if (!this.isStaffActor(actor)) {
      if (!actor?.id || order.customerId !== actor.id) {
        throw new ForbiddenException(
          'Bu sipariş için ödeme başlatma yetkiniz bulunmamaktadır',
        );
      }
    }

    if (
      order.status !== OrderStatus.PENDING ||
      order.paymentStatus !== PaymentStatus.PENDING ||
      toCents(Number(order.paidAmount ?? 0)) > 0
    ) {
      throw new BadRequestException(
        'Yalnızca ödenmemiş ve bekleyen siparişler için ödeme başlatılabilir',
      );
    }

    const now = new Date();
    const minValidUntilMs = now.getTime() + MIN_RESERVATION_WINDOW_MS;
    const reservationExpiresAt = order.reservationExpiresAt
      ? new Date(order.reservationExpiresAt)
      : null;

    if (
      !reservationExpiresAt ||
      Number.isNaN(reservationExpiresAt.getTime()) ||
      reservationExpiresAt.getTime() <= minValidUntilMs
    ) {
      throw new ConflictException('Sipariş rezervasyon süresi doldu');
    }

    const totalAmount = fromCents(toCents(Number(order.totalAmount)));
    if (!Number.isFinite(totalAmount) || toCents(totalAmount) <= 0) {
      throw new BadRequestException('Sipariş tutarı geçersiz');
    }

    // Alıcı ve adres doğrulamasını PaymentAttempt oluşturmadan ve sağlayıcıyı çağırmadan önce yap
    const { buyer, shippingAddress, billingAddress } =
      this.extractBuyerAndAddress(order, actor, ip);

    const attemptExpiresAt = new Date(now.getTime() + PAYMENT_ATTEMPT_TTL_MS);
    if (attemptExpiresAt.getTime() > reservationExpiresAt.getTime()) {
      await this.prisma.order.update({
        where: { id: order.id },
        data: { reservationExpiresAt: attemptExpiresAt },
      });
    }

    const attemptId = crypto.randomUUID();
    const conversationId = `${order.id}:${attemptId}`;

    await this.prisma.paymentAttempt.create({
      data: {
        id: attemptId,
        orderId: order.id,
        provider: provider.key,
        conversationId,
        status: PaymentAttemptStatus.INITIALIZED,
        price: totalAmount,
        currency: EXPECTED_CURRENCY,
        expiresAt: attemptExpiresAt,
      },
    });

    const params: PaymentInitializeParams = {
      orderId: order.id,
      conversationId,
      price: totalAmount,
      paidPrice: totalAmount,
      currency: EXPECTED_CURRENCY,
      callbackUrl: this.getCallbackUrl(),
      // Taksit seçeneği iyzico'ya özgüdür; diğer sağlayıcılara gönderilmez
      enabledInstallments:
        provider.key === IYZICO_PROVIDER_KEY
          ? this.getEnabledInstallments()
          : undefined,
      buyer,
      shippingAddress,
      billingAddress,
      basketItems: this.buildBasketItems(order, totalAmount),
    };

    let result;
    try {
      result = await provider.initializePayment(params);
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Ödeme formu başlatılamadı';
      await this.updateAttemptWithLog(
        attemptId,
        {
          status: PaymentAttemptStatus.FAILED,
          errorMessage,
        },
        'initializePayment exception',
      );
      this.logger.warn(
        `Ödeme formu başlatılamadı (orderId=${order.id}, attemptId=${attemptId}): ${errorMessage}`,
      );
      if (error instanceof HttpException) {
        throw error;
      }
      throw new BadRequestException(errorMessage);
    }

    if (
      result.status !== 'SUCCESS' ||
      !result.reference ||
      !result.presentation
    ) {
      const errorMessage = result.errorMessage || 'Ödeme formu başlatılamadı';
      await this.updateAttemptWithLog(
        attemptId,
        {
          status: PaymentAttemptStatus.FAILED,
          errorMessage,
          rawResponse: sanitizeProviderResponse(result.rawResponse),
        },
        'initializePayment failure',
      );
      this.logger.warn(
        `Ödeme formu başlatılamadı (orderId=${order.id}, attemptId=${attemptId}): ${errorMessage}`,
      );
      throw new BadRequestException(errorMessage);
    }

    await this.prisma.paymentAttempt.update({
      where: { id: attemptId },
      data: {
        token: result.reference,
        rawResponse: sanitizeProviderResponse(result.rawResponse),
      },
    });

    return {
      token: result.reference,
      paymentPageUrl:
        result.presentation.kind === 'redirect'
          ? result.presentation.url
          : undefined,
      presentation: result.presentation,
    };
  }

  /** Geri bildirim uç noktasının yanıt biçimi; bilinmeyen sağlayıcıda 404 fırlatır. */
  getCallbackResponseMode(providerKey: string): PaymentCallbackResponseMode {
    return this.providers.require(providerKey).callbackResponse;
  }

  async processCallback(
    providerKey: string,
    payload: Record<string, string>,
    headers: Record<string, string | string[] | undefined>,
    ip?: string,
  ): Promise<PaymentCallbackResponse> {
    const provider = this.providers.require(providerKey);
    if (!provider.isConfigured()) {
      throw new ServiceUnavailableException(
        'Ödeme sağlayıcısı yapılandırılmamış',
      );
    }

    let verification: PaymentCallbackVerificationResult;
    try {
      // Gövde güvenilmezdir: yalnızca sağlayıcıya iletilir, servis hiçbir alanına güvenmez;
      // ödeme durumu her zaman sağlayıcı tarafında doğrulanır
      verification = await provider.handleCallback({ payload, headers });
    } catch (error: unknown) {
      this.logger.warn(
        `Ödeme sağlayıcı doğrulama hatası: ${error instanceof Error ? error.message : 'Bilinmeyen hata'}`,
      );
      return {
        status: 'failure',
        message: 'Ödeme doğrulaması başarısız oldu',
        retryable: true,
      };
    }

    if (verification.invalidRequest) {
      throw new BadRequestException(
        verification.errorMessage || 'Ödeme bildirimi doğrulanamadı',
      );
    }

    let callbackAttempt: PaymentAttempt | null | undefined;
    if (provider.callbackRequiresAttemptLookup && verification.reference) {
      callbackAttempt = await this.findPaymentAttempt(
        verification.reference,
        verification.conversationId,
      );
      if (!callbackAttempt) {
        this.logger.warn(
          `PayTR bildirimi bilinmeyen ödeme denemesi için kesin sonuç sayıldı (reference=${verification.reference})`,
        );
        return {
          status: 'failure',
          message: 'Ödeme denemesi bulunamadı',
        };
      }
    }

    return this.processVerificationResult(verification, {
      source: 'callback',
      token: verification.reference,
      providerKey: provider.key,
      attempt: callbackAttempt,
      ip,
    });
  }

  async handleWebhook(
    headers: Record<string, string | string[] | undefined>,
    body: unknown,
    ip?: string,
  ): Promise<{ received: true }> {
    // Webhook akışı iyzico'ya özeldir
    const provider = this.providers.require(IYZICO_PROVIDER_KEY);
    if (
      !provider.isConfigured() ||
      !provider.verifyWebhookSignature(headers, body)
    ) {
      this.logger.warn('Geçersiz ödeme webhook imzası reddedildi');
      throw new UnauthorizedException('Geçersiz webhook imzası');
    }

    const payload =
      body && typeof body === 'object' && !Array.isArray(body)
        ? (body as Record<string, unknown>)
        : {};

    const token = typeof payload.token === 'string' ? payload.token.trim() : '';
    const paymentConversationId =
      typeof payload.paymentConversationId === 'string' &&
      payload.paymentConversationId.trim()
        ? payload.paymentConversationId.trim()
        : undefined;

    if (!token) {
      this.logger.warn('Ödeme webhook gövdesinde token bulunamadı; atlandı');
      return { received: true };
    }

    try {
      // Durum ASLA webhook gövdesine güvenilerek kabul edilmez; sağlayıcıdan sorgulanır
      const verification = await provider.queryPayment({
        reference: token,
        conversationId: paymentConversationId,
      });
      await this.processVerificationResult(verification, {
        source: 'webhook',
        token,
        providerKey: provider.key,
        ip,
      });
    } catch (error: unknown) {
      this.logger.error(
        `Ödeme webhook işleme hatası (token=${token}): ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    return { received: true };
  }

  private async findPaymentAttempt(
    reference?: string,
    conversationId?: string,
  ): Promise<PaymentAttempt | null> {
    // Referans `PaymentAttempt.token` kolonunda saklanır (benzersiz)
    if (reference?.trim()) {
      const byReference = await this.prisma.paymentAttempt.findUnique({
        where: { token: reference.trim() },
      });
      if (byReference) {
        return byReference;
      }
    }

    if (conversationId?.trim()) {
      const byConversation = await this.prisma.paymentAttempt.findFirst({
        where: { conversationId: conversationId.trim() },
        orderBy: { createdAt: 'desc' },
      });
      if (byConversation) {
        return byConversation;
      }
    }

    return null;
  }

  async processVerificationResult(
    verification: PaymentCallbackVerificationResult,
    context: {
      source: PaymentVerificationSource;
      /** Sağlayıcı referansı (`PaymentAttempt.token`); iyzico'da Checkout Form tokenı. */
      token?: string;
      /** Doğrulamayı yapan sağlayıcı; iade/iptal ve kayıtlar bu sağlayıcıyla yapılır. */
      providerKey: string;
      attempt?: PaymentAttempt | null;
      ip?: string;
      onReversal?: (
        action: 'CANCELLED' | 'REFUNDED' | 'REFUND_REQUIRED',
        alreadyHandled?: boolean,
      ) => void;
    },
  ): Promise<PaymentCallbackResponse> {
    if (verification.pending) {
      const pendingPaymentId = verification.transactionId?.trim();
      if (pendingPaymentId) {
        const pendingAttempt =
          context.attempt ??
          (await this.findPaymentAttempt(
            context.token,
            verification.conversationId,
          ));
        if (
          pendingAttempt &&
          pendingAttempt.status === PaymentAttemptStatus.INITIALIZED &&
          pendingAttempt.providerPaymentId !== pendingPaymentId
        ) {
          try {
            await this.prisma.paymentAttempt.updateMany({
              where: {
                id: pendingAttempt.id,
                status: PaymentAttemptStatus.INITIALIZED,
              },
              data: {
                providerPaymentId: pendingPaymentId,
              },
            });
          } catch (error: unknown) {
            this.logger.error(
              `Bekleyen ödeme denemesine providerPaymentId yazılamadı (attemptId=${pendingAttempt.id}, paymentId=${pendingPaymentId}): ${error instanceof Error ? error.message : String(error)}`,
            );
          }
        }
      }
      this.logger.warn(
        `Ödeme doğrulaması beklemede (kaynak=${context.source}): ${verification.errorMessage || 'Sağlayıcıya ulaşılamadı'}`,
      );
      return {
        status: 'pending',
        message:
          'Ödeme durumu şu anda doğrulanamıyor, lütfen kısa süre sonra tekrar kontrol edin',
        orderId: context.attempt?.orderId || verification.orderId || undefined,
        retryable: true,
      };
    }

    const attempt =
      context.attempt ??
      (await this.findPaymentAttempt(
        context.token,
        verification.conversationId,
      ));

    // Deneme başka bir sağlayıcıya aitse bu doğrulama onunla işlenmez (yanlış sağlayıcı/sahte bildirim)
    if (attempt && attempt.provider !== context.providerKey) {
      this.logger.error(
        `ALARM: Doğrulamayı yapan sağlayıcı denemenin sağlayıcısıyla uyuşmuyor; işlem yapılmadı (kaynak=${context.source}, verifiedBy=${context.providerKey}, attemptProvider=${attempt.provider}, attemptId=${attempt.id}, orderId=${attempt.orderId})`,
      );
      if (
        verification.status === 'SUCCESS' &&
        verification.paymentStatus === 'SUCCESS'
      ) {
        // Onaylı tahsilat var: kalıcı manuel iade kaydı bırak (otomatik işlem yapılmaz)
        await this.recordManualRefundNeededPayment(
          attempt.orderId,
          fromCents(
            toCents(Number(verification.paidPrice ?? verification.price ?? 0)),
          ),
          verification.transactionId || attempt.providerPaymentId || attempt.id,
          OrderStatus.PENDING,
          PaymentStatus.PENDING,
          {
            provider: context.providerKey,
            providerPaymentId: verification.transactionId || null,
            attemptId: attempt.id,
            extraNote: `Sağlayıcı uyuşmazlığı: deneme sağlayıcısı=${attempt.provider}, doğrulayan=${context.providerKey}`,
          },
        );
      }
      return {
        status: 'failure',
        message: 'Ödeme doğrulanamadı',
      };
    }

    const resolvedOrderId = attempt?.orderId || verification.orderId;
    if (!resolvedOrderId) {
      this.logger.warn(
        `Ödeme doğrulamasında geçerli sipariş kimliği alınamadı (kaynak=${context.source})`,
      );
      return {
        status: 'failure',
        message: 'Ödeme doğrulanamadı',
        retryable: true,
      };
    }

    const order = await this.prisma.order.findUnique({
      where: { id: resolvedOrderId },
      include: {
        customer: {
          select: {
            firstName: true,
            lastName: true,
            email: true,
          },
        },
        items: {
          include: {
            variant: {
              include: {
                product: {
                  select: {
                    name: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!order) {
      this.logger.warn(
        `Ödeme doğrulaması bilinmeyen sipariş kimliği döndürdü (kaynak=${context.source}): ${resolvedOrderId}`,
      );
      return {
        status: 'failure',
        message: 'Ödeme doğrulanamadı',
        retryable: true,
      };
    }

    const providerCharged =
      verification.status === 'SUCCESS' &&
      verification.paymentStatus === 'SUCCESS';

    if (!providerCharged) {
      const failureReason =
        verification.errorMessage ||
        `Sağlayıcı ödeme durumu başarısız (${verification.paymentStatus || verification.status})`;

      if (
        context.source === 'reconcile' &&
        attempt?.status === PaymentAttemptStatus.EXPIRED
      ) {
        this.logger.debug(
          `İptal edilmiş siparişe ait süresi dolmuş ödeme denemesi sağlayıcıda başarısız/bulunamadı; denemeye dokunulmadı (orderId=${order.id}, attemptId=${attempt.id}): ${failureReason}`,
        );
        return {
          status: 'failure',
          message: 'Ödeme doğrulanamadı',
          orderId: order.id,
        };
      }

      this.logger.warn(
        `Ödeme doğrulaması başarısız (kaynak=${context.source}, orderId=${order.id}): ${failureReason}`,
      );

      const attemptTransitioned = await this.markAttemptFailedOrExpired(
        attempt,
        verification,
        failureReason,
        context.source,
      );

      if (context.source !== 'reconcile' || verification.transactionId) {
        await this.recordFailedPaymentAttempt(
          context.providerKey,
          order.id,
          verification.price ??
            verification.paidPrice ??
            Number(order.totalAmount),
          verification.transactionId || context.token || attempt?.id || '',
          failureReason,
          attempt?.id,
        );
      }

      if (
        context.source === 'reconcile' &&
        attempt &&
        attempt.status === PaymentAttemptStatus.INITIALIZED &&
        !attemptTransitioned
      ) {
        return {
          status: 'pending',
          message: 'Ödeme denemesi süresi henüz dolmadı',
          orderId: order.id,
        };
      }

      // Başarısız veya doğrulanamayan bildirim siparişi ASLA iptal etmez
      return {
        status: 'failure',
        message: 'Ödeme doğrulanamadı',
        orderId: order.id,
      };
    }

    // Bu noktada sağlayıcı tahsilatı onaylamıştır (status=SUCCESS & paymentStatus=SUCCESS)
    const validationFailure = this.validateProviderVerification(
      order,
      verification,
      attempt,
    );

    if (validationFailure) {
      this.logger.warn(
        `Tahsil edilen ödeme doğrulaması reddedildi (kaynak=${context.source}, orderId=${order.id}): ${validationFailure}`,
      );

      if (verification.transactionId) {
        const reversal = await this.handleChargedButUnacceptablePayment({
          order,
          verification,
          attempt,
          reason: validationFailure,
          manualRefundMessage:
            verification.fraudStatus === -1
              ? 'Ödeme güvenlik kontrolü tarafından reddedildi; tahsil edilen tutar için manuel iade gereklidir'
              : 'Ödeme doğrulanamadı; tahsil edilen tutar için manuel iade gereklidir',
          token: context.token,
          providerKey: context.providerKey,
          ip: context.ip,
        });
        return {
          status: 'failure',
          message:
            reversal.action === 'CANCELLED' || reversal.action === 'REFUNDED'
              ? reversal.message
              : 'Ödeme doğrulanamadı',
          orderId: order.id,
        };
      }

      await this.markAttemptFailedOrExpired(
        attempt,
        verification,
        validationFailure,
        context.source,
      );
      await this.recordFailedPaymentAttempt(
        context.providerKey,
        order.id,
        verification.price ??
          verification.paidPrice ??
          Number(order.totalAmount),
        context.token || attempt?.id || '',
        validationFailure,
        attempt?.id,
      );
      return {
        status: 'failure',
        message: 'Ödeme doğrulanamadı',
        orderId: order.id,
      };
    }

    const orderAmount = fromCents(
      toCents(verification.price ?? verification.paidPrice!),
    );
    const paidPrice = fromCents(toCents(verification.paidPrice ?? orderAmount));
    const providerKey = context.providerKey;
    const isFraudReview = verification.fraudStatus === 0;

    if (
      order.status === OrderStatus.CANCELLED ||
      (order.status !== OrderStatus.PENDING &&
        order.paymentStatus !== PaymentStatus.COMPLETED)
    ) {
      if (
        order.status === OrderStatus.CANCELLED &&
        context.source === 'reconcile' &&
        attempt?.status === PaymentAttemptStatus.EXPIRED
      ) {
        this.logger.warn(
          `İptal edilmiş siparişe ait süresi dolmuş ödeme denemesinde geç tahsilat yakalandı; iptal/iade akışı başlatılıyor (orderId=${order.id}, attemptId=${attempt.id}, paymentId=${verification.transactionId})`,
        );
      }

      const manualRefundMessage =
        order.status === OrderStatus.CANCELLED
          ? 'İptal edilmiş sipariş için ödeme onaylanamaz; tahsil edilen tutar için manuel iade gereklidir'
          : 'Sipariş ödeme onayı için uygun durumda değil; tahsil edilen tutar için manuel iade gereklidir';

      const reversal = await this.handleChargedButUnacceptablePayment({
        order,
        verification,
        attempt,
        reason: `Sipariş ödeme alınabilir durumda değil (durum=${order.status}, ödemeDurumu=${order.paymentStatus})`,
        manualRefundMessage,
        token: context.token,
        providerKey: context.providerKey,
        ip: context.ip,
      });

      context.onReversal?.(reversal.action, reversal.alreadyHandled);
      if (
        context.source === 'reconcile' &&
        !reversal.alreadyHandled &&
        (reversal.action === 'CANCELLED' || reversal.action === 'REFUNDED')
      ) {
        this.logger.warn(
          `Geç tahsilat mutabakatında tahsilat başarıyla ${reversal.action === 'CANCELLED' ? 'iptal' : 'iade'} edildi (orderNumber=${order.orderNumber ?? order.id}, orderId=${order.id}, attemptId=${attempt?.id ?? 'yok'}, action=${reversal.action})`,
        );
      }

      return {
        status: 'failure',
        message: reversal.message,
        orderId: order.id,
      };
    }

    const fraudNoteLine = `[FRAUD İNCELEMESİ] iyzico fraud incelemesinde (paymentId=${verification.transactionId})`;
    const nextOrderNotes = isFraudReview
      ? `${order.notes ? `${order.notes}\n` : ''}${fraudNoteLine}`
      : undefined;
    const paymentNotes = isFraudReview
      ? `${providerKey} ödemesi doğrulandı — iyzico fraud incelemesinde`
      : `${providerKey} ödemesi doğrulandı`;

    const txResult = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.order.updateMany({
        where: {
          id: order.id,
          status: OrderStatus.PENDING,
          paymentStatus: PaymentStatus.PENDING,
        },
        data: {
          status: OrderStatus.CONFIRMED,
          paymentStatus: PaymentStatus.COMPLETED,
          paidAmount: orderAmount,
          reservationExpiresAt: null,
          ...(nextOrderNotes ? { notes: nextOrderNotes } : {}),
        },
      });

      if (updated.count !== 1) {
        return { updated: false };
      }

      const extendedPaymentFields = {
        amount: orderAmount,
        paidPrice,
        installment: verification.installment ?? null,
        provider: providerKey,
        providerPaymentId: verification.transactionId,
        attemptId: attempt?.id ?? null,
        status: PaymentStatus.COMPLETED,
        reference: verification.transactionId,
        notes: paymentNotes,
      };

      const existingByReference = await tx.payment.findFirst({
        where: {
          orderId: order.id,
          reference: verification.transactionId,
        },
      });

      if (existingByReference) {
        await tx.payment.update({
          where: { id: existingByReference.id },
          data: extendedPaymentFields,
        });
      } else {
        const existingPendingPayment = await tx.payment.findFirst({
          where: {
            orderId: order.id,
            status: PaymentStatus.PENDING,
            kind: PaymentKind.CHARGE,
          },
          orderBy: { createdAt: 'desc' },
        });

        if (existingPendingPayment) {
          await tx.payment.update({
            where: { id: existingPendingPayment.id },
            data: extendedPaymentFields,
          });
        } else {
          await tx.payment.create({
            data: {
              orderId: order.id,
              method: PaymentMethod.CREDIT_CARD,
              kind: PaymentKind.CHARGE,
              ...extendedPaymentFields,
            },
          });
        }
      }

      if (attempt) {
        const attemptUpdated = await tx.paymentAttempt.updateMany({
          where: {
            id: attempt.id,
            status: { in: CLAIMABLE_ATTEMPT_STATUSES },
          },
          data: {
            status: PaymentAttemptStatus.SUCCEEDED,
            paidPrice,
            installment: verification.installment ?? null,
            providerPaymentId: verification.transactionId,
            fraudStatus: verification.fraudStatus ?? null,
            itemTransactions:
              (verification.itemTransactions as unknown as Prisma.InputJsonValue) ??
              undefined,
            rawResponse: sanitizeProviderResponse(verification.rawResponse),
          },
        });
        if (attemptUpdated.count !== 1) {
          this.logger.warn(
            `Sipariş onaylandı ancak ödeme denemesi SUCCEEDED yapılamadı (attemptId=${attempt.id}, prevStatus=${attempt.status}, count=${attemptUpdated.count})`,
          );
        }
      }

      return { updated: true };
    });

    if (!txResult.updated) {
      const latestOrder =
        (await this.prisma.order.findUnique({
          where: { id: order.id },
        })) ?? order;

      const matchingCompletedPayment =
        verification.transactionId &&
        latestOrder.paymentStatus === PaymentStatus.COMPLETED &&
        latestOrder.status !== OrderStatus.CANCELLED
          ? await this.prisma.payment.findFirst({
              where: {
                orderId: order.id,
                kind: PaymentKind.CHARGE,
                status: PaymentStatus.COMPLETED,
                reference: verification.transactionId,
              },
            })
          : null;

      if (matchingCompletedPayment) {
        if (attempt && CLAIMABLE_ATTEMPT_STATUS_SET.has(attempt.status)) {
          await this.prisma.paymentAttempt
            .updateMany({
              where: {
                id: attempt.id,
                status: { in: CLAIMABLE_ATTEMPT_STATUSES },
              },
              data: {
                status: PaymentAttemptStatus.SUCCEEDED,
                paidPrice,
                installment: verification.installment ?? null,
                providerPaymentId: verification.transactionId,
                fraudStatus: verification.fraudStatus ?? null,
                itemTransactions:
                  (verification.itemTransactions as unknown as Prisma.InputJsonValue) ??
                  undefined,
                rawResponse: sanitizeProviderResponse(verification.rawResponse),
              },
            })
            .catch((updateErr: unknown) => {
              this.logger.error(
                `Tekrarlayan başarılı ödeme bildiriminde deneme güncellenemedi (attemptId=${attempt.id}): ${updateErr instanceof Error ? updateErr.message : String(updateErr)}`,
              );
            });
        }

        this.logger.log(
          `Tekrarlayan ödeme bildirimi atlandı (idempotent, kaynak=${context.source}, orderId=${order.id}, ref=${verification.transactionId})`,
        );
        return {
          status: 'success',
          message: 'Ödeme zaten onaylanmış',
          orderId: order.id,
        };
      }

      const manualRefundMessage =
        latestOrder.status === OrderStatus.CANCELLED
          ? 'İptal edilmiş sipariş için ödeme onaylanamaz; tahsil edilen tutar için manuel iade gereklidir'
          : latestOrder.paymentStatus === PaymentStatus.COMPLETED
            ? 'Sipariş başka bir ödeme ile zaten ödenmiş; tahsil edilen tutar için manuel iade gereklidir'
            : 'Sipariş ödeme onayı için uygun durumda değil; tahsil edilen tutar için manuel iade gereklidir';

      const reversal = await this.handleChargedButUnacceptablePayment({
        order: latestOrder,
        verification,
        attempt,
        reason: `Sipariş ödeme onayı için uygun değil (durum=${latestOrder.status}, ödemeDurumu=${latestOrder.paymentStatus})`,
        manualRefundMessage,
        token: context.token,
        providerKey: context.providerKey,
        ip: context.ip,
      });

      context.onReversal?.(reversal.action, reversal.alreadyHandled);
      if (
        context.source === 'reconcile' &&
        !reversal.alreadyHandled &&
        (reversal.action === 'CANCELLED' || reversal.action === 'REFUNDED')
      ) {
        this.logger.warn(
          `Geç tahsilat mutabakatında tahsilat başarıyla ${reversal.action === 'CANCELLED' ? 'iptal' : 'iade'} edildi (orderNumber=${latestOrder.orderNumber ?? latestOrder.id}, orderId=${latestOrder.id}, attemptId=${attempt?.id ?? 'yok'}, action=${reversal.action})`,
        );
      }

      return {
        status: 'failure',
        message: reversal.message,
        orderId: order.id,
      };
    }

    if (isFraudReview) {
      this.logger.warn(
        `Ödeme fraud incelemesinde (fraudStatus=0, kaynak=${context.source}): orderId=${order.id}, provider=${providerKey}, ref=${verification.transactionId}`,
      );
    }

    this.logger.log(
      `Ödeme doğrulandı ve tamamlandı (kaynak=${context.source}, provider=${providerKey}): orderId=${order.id}, ref=${verification.transactionId}`,
    );

    // Kart siparişlerinde onay e-postası yalnızca siparişi atomik olarak onaylayan işlem tarafından bir kez gönderilir
    void this.sendOrderConfirmationEmailSafely(order);

    return {
      status: 'success',
      message: 'Ödeme başarılı',
      orderId: order.id,
    };
  }

  private async sendOrderConfirmationEmailSafely(order: {
    id: string;
    orderNumber?: string | null;
    totalAmount: unknown;
    shippingAddress?: unknown;
    contractSnapshot?: unknown;
    customer?: {
      firstName?: string | null;
      lastName?: string | null;
      email?: string | null;
    } | null;
    items?: Array<{
      quantity: number;
      total: unknown;
      variant?: {
        product?: {
          name?: string | null;
        } | null;
      } | null;
    }>;
  }): Promise<void> {
    if (!this.emailService) {
      return;
    }

    try {
      const shipping =
        order.shippingAddress &&
        typeof order.shippingAddress === 'object' &&
        !Array.isArray(order.shippingAddress)
          ? (order.shippingAddress as Record<string, unknown>)
          : {};

      const toEmail =
        (typeof shipping.email === 'string' && shipping.email.trim()) ||
        order.customer?.email?.trim() ||
        '';
      if (!toEmail) {
        return;
      }

      const customerName =
        (typeof shipping.fullName === 'string' && shipping.fullName.trim()) ||
        [order.customer?.firstName, order.customer?.lastName]
          .filter(Boolean)
          .join(' ')
          .trim() ||
        'Değerli Müşterimiz';

      const street =
        typeof shipping.address === 'string' ? shipping.address.trim() : '';
      const district =
        typeof shipping.district === 'string' ? shipping.district.trim() : '';
      const city =
        typeof shipping.city === 'string' ? shipping.city.trim() : '';
      const locality = [district, city].filter(Boolean).join('/');
      const shippingAddress = [street, locality].filter(Boolean).join(', ');

      const contractDocuments = parseFrozenContractSnapshot(
        order.contractSnapshot,
      )?.documents;

      await this.emailService.sendOrderConfirmation(toEmail, {
        orderId: order.id,
        orderNumber: order.orderNumber || order.id,
        customerName,
        items: (order.items ?? []).map((item) => ({
          name: item.variant?.product?.name || 'Ürün',
          quantity: item.quantity,
          price: Number(item.total ?? 0),
        })),
        totalAmount: Number(order.totalAmount ?? 0),
        shippingAddress,
        ...(contractDocuments ? { contractDocuments } : {}),
      });
    } catch (emailError: unknown) {
      this.logger.warn(
        `Ödeme onayı e-postası gönderilemedi (orderId=${order.id}): ${emailError instanceof Error ? emailError.message : String(emailError)}`,
      );
    }
  }

  private async updateAttemptWithLog(
    attemptId: string,
    data: Prisma.PaymentAttemptUpdateInput,
    contextLabel: string,
  ): Promise<void> {
    try {
      await this.prisma.paymentAttempt.update({
        where: { id: attemptId },
        data,
      });
    } catch (error: unknown) {
      this.logger.error(
        `Ödeme denemesi güncellenemedi (${contextLabel}, attemptId=${attemptId}): ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async updateLockedRefundAttemptWithLog(
    attemptId: string,
    data: Prisma.PaymentAttemptUpdateManyMutationInput,
    contextLabel: string,
  ): Promise<void> {
    try {
      const result = await this.prisma.paymentAttempt.updateMany({
        where: {
          id: attemptId,
          status: PaymentAttemptStatus.REFUND_IN_PROGRESS,
        },
        data,
      });
      if (result.count === 0) {
        this.logger.warn(
          `Ödeme denemesi kilitli durumda olmadığı için güncellenemedi (${contextLabel}, attemptId=${attemptId})`,
        );
      }
    } catch (error: unknown) {
      this.logger.error(
        `Ödeme denemesi güncellenemedi (${contextLabel}, attemptId=${attemptId}): ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async markAttemptFailedOrExpired(
    attempt: PaymentAttempt | null,
    verification: PaymentCallbackVerificationResult,
    reason: string,
    source: PaymentVerificationSource,
  ): Promise<boolean> {
    if (!attempt || attempt.status !== PaymentAttemptStatus.INITIALIZED) {
      return false;
    }

    const isExpired = Boolean(
      attempt.expiresAt && new Date(attempt.expiresAt).getTime() <= Date.now(),
    );

    if (source === 'webhook' || source === 'reconcile') {
      if (!isExpired) {
        this.logger.log(
          `Süresi dolmamış ödeme denemesi ${source} FAILURE nedeniyle FAILED yapılmadı; INITIALIZED bırakıldı (attemptId=${attempt.id})`,
        );
        return false;
      }
    }

    const nextStatus =
      source === 'callback'
        ? PaymentAttemptStatus.FAILED
        : PaymentAttemptStatus.EXPIRED;

    try {
      const updated = await this.prisma.paymentAttempt.updateMany({
        where: {
          id: attempt.id,
          status: PaymentAttemptStatus.INITIALIZED,
        },
        data: {
          status: nextStatus,
          errorMessage: reason,
          providerPaymentId: verification.transactionId || undefined,
          fraudStatus: verification.fraudStatus ?? undefined,
          rawResponse: sanitizeProviderResponse(verification.rawResponse),
        },
      });
      return updated.count > 0;
    } catch (error: unknown) {
      this.logger.error(
        `Ödeme denemesi durumu güncellenemedi (attemptId=${attempt.id}): ${error instanceof Error ? error.message : String(error)}`,
      );
      return false;
    }
  }

  private formatFailedPaymentReference(reference: string): string {
    const trimmed = reference.trim();
    if (!trimmed) {
      return '';
    }
    return trimmed.startsWith('failed:') ? trimmed : `failed:${trimmed}`;
  }

  private extractRefundedTransactionIds(raw: unknown): string[] {
    if (!Array.isArray(raw)) {
      return [];
    }
    const seen = new Set<string>();
    const result: string[] = [];
    for (const item of raw) {
      if (typeof item === 'string') {
        const trimmed = item.trim();
        if (trimmed && !seen.has(trimmed)) {
          seen.add(trimmed);
          result.push(trimmed);
        }
      }
    }
    return result;
  }

  private async handleChargedButUnacceptablePayment(params: {
    order: {
      id: string;
      status: OrderStatus;
      paymentStatus: PaymentStatus;
      totalAmount: any;
    };
    verification: PaymentCallbackVerificationResult;
    attempt: PaymentAttempt | null;
    reason: string;
    manualRefundMessage: string;
    token?: string;
    providerKey: string;
    ip?: string;
  }): Promise<{
    action: 'CANCELLED' | 'REFUNDED' | 'REFUND_REQUIRED';
    message: string;
    alreadyHandled?: boolean;
  }> {
    const { order, verification, attempt, reason, manualRefundMessage } =
      params;
    const providerKey = params.providerKey;
    const providerReference =
      verification.transactionId || params.token || attempt?.id || '';
    const orderAmount = fromCents(
      toCents(
        verification.price ??
          verification.paidPrice ??
          Number(order.totalAmount),
      ),
    );
    const paidPrice = fromCents(toCents(verification.paidPrice ?? orderAmount));

    // Aynı attempt için tekrarlı otomatik iade denemesini atomik olarak engelle (idempotent)
    if (attempt) {
      if (TERMINAL_REVERSAL_ATTEMPT_STATUSES.has(attempt.status)) {
        if (
          attempt.providerPaymentId &&
          verification.transactionId &&
          attempt.providerPaymentId !== verification.transactionId
        ) {
          this.logger.error(
            `Ödeme denemesi farklı bir sağlayıcı işlem kimliği ile zaten sonlandırılmış; yeni tahsilat için manuel iade kaydı yazılıyor (attemptId=${attempt.id}, existingPaymentId=${attempt.providerPaymentId}, newPaymentId=${verification.transactionId})`,
          );
          await this.recordManualRefundNeededPayment(
            order.id,
            orderAmount,
            providerReference,
            order.status,
            order.paymentStatus,
            {
              paidPrice,
              installment: verification.installment ?? null,
              provider: providerKey,
              providerPaymentId: verification.transactionId,
              attemptId: attempt.id,
            },
          );
          return {
            action: 'REFUND_REQUIRED',
            message: manualRefundMessage,
          };
        }

        this.logger.log(
          `Ödeme denemesi için iade/iptal işlemi zaten yürütülmüş (idempotent, attemptId=${attempt.id}, status=${attempt.status})`,
        );
        return {
          action: attempt.status as
            | 'CANCELLED'
            | 'REFUNDED'
            | 'REFUND_REQUIRED',
          message:
            attempt.status === PaymentAttemptStatus.REFUND_REQUIRED
              ? manualRefundMessage
              : 'Ödeme kabul edilemediği için tutar otomatik olarak iade/iptal edildi',
          alreadyHandled: true,
        };
      }

      const claimed = await this.prisma.paymentAttempt.updateMany({
        where: {
          id: attempt.id,
          status: { in: CLAIMABLE_ATTEMPT_STATUSES },
        },
        data: {
          status: PaymentAttemptStatus.REFUND_REQUIRED,
          paidPrice,
          installment: verification.installment ?? null,
          providerPaymentId: verification.transactionId || undefined,
          fraudStatus: verification.fraudStatus ?? null,
          itemTransactions:
            (verification.itemTransactions as unknown as Prisma.InputJsonValue) ??
            undefined,
          errorMessage: reason,
          rawResponse: sanitizeProviderResponse(verification.rawResponse),
        },
      });

      if (claimed.count !== 1) {
        const latestAttempt = await this.prisma.paymentAttempt.findUnique({
          where: { id: attempt.id },
        });
        const isHandledStatus = Boolean(
          latestAttempt && HANDLED_ATTEMPT_STATUS_SET.has(latestAttempt.status),
        );
        const hasDifferentProviderPaymentId = Boolean(
          verification.transactionId &&
            (latestAttempt?.providerPaymentId ?? null) !==
              verification.transactionId,
        );

        if (!isHandledStatus || hasDifferentProviderPaymentId) {
          this.logger.error(
            `Ödeme denemesi devralınamadı ancak manuel iade kaydı oluşturuluyor (attemptId=${attempt.id}, latestStatus=${latestAttempt?.status ?? 'YOK'}, latestProviderPaymentId=${latestAttempt?.providerPaymentId ?? 'YOK'}, paymentId=${verification.transactionId})`,
          );
          await this.recordManualRefundNeededPayment(
            order.id,
            orderAmount,
            providerReference,
            order.status,
            order.paymentStatus,
            {
              paidPrice,
              installment: verification.installment ?? null,
              provider: providerKey,
              providerPaymentId: verification.transactionId,
              attemptId: attempt.id,
            },
          );
          return {
            action: 'REFUND_REQUIRED',
            message: manualRefundMessage,
          };
        }

        this.logger.log(
          `Ödeme denemesi başka bir işlem tarafından devralındı (idempotent, attemptId=${attempt.id}, status=${latestAttempt!.status})`,
        );
        return {
          action:
            latestAttempt!.status === PaymentAttemptStatus.CANCELLED ||
            latestAttempt!.status === PaymentAttemptStatus.REFUNDED
              ? latestAttempt!.status
              : 'REFUND_REQUIRED',
          message:
            latestAttempt!.status === PaymentAttemptStatus.CANCELLED ||
            latestAttempt!.status === PaymentAttemptStatus.REFUNDED
              ? 'Ödeme kabul edilemediği için tutar otomatik olarak iade/iptal edildi'
              : manualRefundMessage,
          alreadyHandled: true,
        };
      }
    } else {
      // Attempt bulunamayan (eski token) çağrılarda aynı paymentId için mevcut manuel iade / otomatik iptal kaydını kontrol et
      const failedRef = this.formatFailedPaymentReference(providerReference);
      const refCandidates = Array.from(
        new Set([failedRef, providerReference].filter(Boolean)),
      );
      if (refCandidates.length > 0 || verification.transactionId) {
        const existingReversal = await this.prisma.payment.findFirst({
          where: {
            orderId: order.id,
            status: PaymentStatus.FAILED,
            AND: [
              {
                OR: [
                  ...(refCandidates.length > 0
                    ? [{ reference: { in: refCandidates } }]
                    : []),
                  ...(verification.transactionId
                    ? [{ providerPaymentId: verification.transactionId }]
                    : []),
                ],
              },
              {
                OR: [
                  { notes: { contains: 'MANUEL İADE GEREKLİ' } },
                  { notes: { contains: 'OTOMATİK İPTAL EDİLDİ' } },
                  { notes: { contains: 'OTOMATİK İADE EDİLDİ' } },
                ],
              },
            ],
          },
        });

        if (existingReversal) {
          this.logger.log(
            `Attempt'siz ödeme bildirimi için iptal/manuel iade kaydı zaten mevcut; ikinci sağlayıcı çağrısı atlandı (idempotent, orderId=${order.id}, ref=${providerReference})`,
          );
          if (existingReversal.notes?.includes('OTOMATİK İPTAL EDİLDİ')) {
            return {
              action: 'CANCELLED',
              message:
                'Ödeme kabul edilemediği için tutar otomatik olarak iade/iptal edildi',
              alreadyHandled: true,
            };
          }
          if (existingReversal.notes?.includes('OTOMATİK İADE EDİLDİ')) {
            return {
              action: 'REFUNDED',
              message:
                'Ödeme kabul edilemediği için tutar otomatik olarak iade/iptal edildi',
              alreadyHandled: true,
            };
          }
          return {
            action: 'REFUND_REQUIRED',
            message: manualRefundMessage,
            alreadyHandled: true,
          };
        }
      }
    }

    const conversationId =
      attempt?.conversationId || verification.conversationId || order.id;
    const clientIp = params.ip || '127.0.0.1';

    // Doğrulamayı yapan sağlayıcı kullanılamazsa iptal/iade başka sağlayıcıya gönderilmez;
    // tahsilat manuel iade takibine alınır (attempt yukarıda REFUND_REQUIRED'a alınmıştır)
    const provider = this.resolveUsableProvider(
      providerKey,
      `işlem=otomatik iptal/iade, orderId=${order.id}, attemptId=${attempt?.id ?? 'yok'}, paymentId=${verification.transactionId}`,
    );
    if (!provider) {
      await this.recordManualRefundNeededPayment(
        order.id,
        orderAmount,
        providerReference,
        order.status,
        order.paymentStatus,
        {
          paidPrice,
          installment: verification.installment ?? null,
          provider: providerKey,
          providerPaymentId: verification.transactionId,
          attemptId: attempt?.id ?? null,
          extraNote: PROVIDER_UNAVAILABLE_NOTE,
        },
      );
      return {
        action: 'REFUND_REQUIRED',
        message: manualRefundMessage,
      };
    }

    // 1. Önce aynı gün geçerli olan otomatik iptali (cancelPayment) dene
    const cancelResult = await provider.cancelPayment({
      paymentId: verification.transactionId,
      conversationId: `${conversationId}:cancel`,
      ip: clientIp,
    });

    if (cancelResult.status === 'UNKNOWN') {
      this.logger.error(
        `Otomatik cancelPayment zaman aşımına uğradı; iade adımına geçilmiyor (orderId=${order.id}, paymentId=${verification.transactionId})`,
      );
      if (attempt) {
        await this.updateAttemptWithLog(
          attempt.id,
          {
            status: PaymentAttemptStatus.REFUND_REQUIRED,
            errorMessage: UNKNOWN_REFUND_ATTEMPT_NOTE,
          },
          'otomatik cancelPayment zaman aşımı',
        );
      }

      await this.recordManualRefundNeededPayment(
        order.id,
        orderAmount,
        providerReference,
        order.status,
        order.paymentStatus,
        {
          paidPrice,
          installment: verification.installment ?? null,
          provider: providerKey,
          providerPaymentId: verification.transactionId,
          attemptId: attempt?.id ?? null,
          extraNote: UNKNOWN_REFUND_ATTEMPT_NOTE,
        },
      );

      return {
        action: 'REFUND_REQUIRED',
        message: manualRefundMessage,
      };
    }

    if (cancelResult.status === 'SUCCESS') {
      if (attempt) {
        await this.updateAttemptWithLog(
          attempt.id,
          { status: PaymentAttemptStatus.CANCELLED },
          'otomatik iptal',
        );
      }

      await this.recordAuditFailedPayment({
        orderId: order.id,
        amount: orderAmount,
        paidPrice,
        installment: verification.installment ?? null,
        provider: providerKey,
        providerPaymentId: verification.transactionId,
        attemptId: attempt?.id ?? null,
        reference: providerReference,
        notes: `OTOMATİK İPTAL EDİLDİ: ${reason} (iptalRef=${cancelResult.providerRefId || verification.transactionId})`,
      });

      this.logger.warn(
        `Kabul edilemeyen tahsilat otomatik iptal edildi (orderId=${order.id}, paymentId=${verification.transactionId}, neden=${reason})`,
      );

      return {
        action: 'CANCELLED',
        message:
          'Ödeme kabul edilemediği için tahsil edilen tutar otomatik olarak iptal edildi',
      };
    }

    // 2. İptal başarısızsa her itemTransaction için iade (refundPayment) dene
    const itemTransactions = this.extractAttemptItemTransactions(
      verification.itemTransactions ?? attempt?.itemTransactions,
    );

    if (itemTransactions.length > 0) {
      let allRefunded = true;
      let hitUnknownTimeout = false;
      const alreadyRefundedIds = this.extractRefundedTransactionIds(
        attempt?.refundedTransactionIds,
      );
      const alreadyRefundedSet = new Set(alreadyRefundedIds);
      const refundedIds = [...alreadyRefundedIds];
      const refundRefs: string[] = [];
      let lastRefundError = toCancelFailureReason(cancelResult.errorMessage);

      for (let i = 0; i < itemTransactions.length; i += 1) {
        const itemTx = itemTransactions[i];
        const itemAmount = fromCents(toCents(itemTx.price));
        if (itemAmount <= 0) {
          continue;
        }
        if (alreadyRefundedSet.has(itemTx.paymentTransactionId)) {
          refundRefs.push(itemTx.paymentTransactionId);
          continue;
        }
        const refundResult = await provider.refundPayment({
          paymentTransactionId: itemTx.paymentTransactionId,
          amount: itemAmount,
          conversationId: `${conversationId}:refund:${i}`,
          ip: clientIp,
        });

        if (refundResult.status === 'SUCCESS') {
          alreadyRefundedSet.add(itemTx.paymentTransactionId);
          refundedIds.push(itemTx.paymentTransactionId);
          refundRefs.push(
            refundResult.providerRefId || itemTx.paymentTransactionId,
          );
          if (attempt) {
            await this.updateAttemptWithLog(
              attempt.id,
              { refundedTransactionIds: [...refundedIds] },
              'otomatik kalem iade ilerlemesi',
            );
          }
        } else if (refundResult.status === 'UNKNOWN') {
          allRefunded = false;
          hitUnknownTimeout = true;
          this.logger.error(
            `Otomatik refundPayment zaman aşımına uğradı; sonraki kalemlere geçilmiyor (orderId=${order.id}, paymentTxId=${itemTx.paymentTransactionId})`,
          );
          if (attempt) {
            await this.updateAttemptWithLog(
              attempt.id,
              {
                status: PaymentAttemptStatus.REFUND_REQUIRED,
                errorMessage: UNKNOWN_REFUND_ATTEMPT_NOTE,
                ...(refundedIds.length > 0
                  ? { refundedTransactionIds: [...refundedIds] }
                  : {}),
              },
              'otomatik refundPayment zaman aşımı',
            );
          }
          break;
        } else {
          allRefunded = false;
          lastRefundError = refundResult.errorMessage || lastRefundError;
          break;
        }
      }

      if (allRefunded && refundRefs.length > 0) {
        if (attempt) {
          await this.updateAttemptWithLog(
            attempt.id,
            {
              status: PaymentAttemptStatus.REFUNDED,
              refundedTransactionIds: [...refundedIds],
            },
            'otomatik iade',
          );
        }

        await this.recordAuditFailedPayment({
          orderId: order.id,
          amount: orderAmount,
          paidPrice,
          installment: verification.installment ?? null,
          provider: providerKey,
          providerPaymentId: verification.transactionId,
          attemptId: attempt?.id ?? null,
          reference: providerReference,
          notes: `OTOMATİK İADE EDİLDİ: ${reason} (iadeRef=${refundRefs.join(',')})`,
        });

        this.logger.warn(
          `Kabul edilemeyen tahsilat otomatik iade edildi (orderId=${order.id}, paymentId=${verification.transactionId}, iadeRef=${refundRefs.join(',')})`,
        );

        return {
          action: 'REFUNDED',
          message:
            'Ödeme kabul edilemediği için tahsil edilen tutar otomatik olarak iade edildi',
        };
      }

      if (hitUnknownTimeout) {
        await this.recordManualRefundNeededPayment(
          order.id,
          orderAmount,
          providerReference,
          order.status,
          order.paymentStatus,
          {
            paidPrice,
            installment: verification.installment ?? null,
            provider: providerKey,
            providerPaymentId: verification.transactionId,
            attemptId: attempt?.id ?? null,
            extraNote: UNKNOWN_REFUND_ATTEMPT_NOTE,
          },
        );

        return {
          action: 'REFUND_REQUIRED',
          message: manualRefundMessage,
        };
      }

      if (attempt && lastRefundError) {
        await this.updateAttemptWithLog(
          attempt.id,
          {
            errorMessage: `${reason} | Otomatik iade başarısız: ${lastRefundError}`,
          },
          'otomatik iade hatası',
        );
      }
    }

    // 3. Otomatik iptal ve iade başarısızsa manuel iade kaydı oluştur
    await this.recordManualRefundNeededPayment(
      order.id,
      orderAmount,
      providerReference,
      order.status,
      order.paymentStatus,
      {
        paidPrice,
        installment: verification.installment ?? null,
        provider: providerKey,
        providerPaymentId: verification.transactionId,
        attemptId: attempt?.id ?? null,
      },
    );

    return {
      action: 'REFUND_REQUIRED',
      message: manualRefundMessage,
    };
  }

  private extractAttemptItemTransactions(
    raw: unknown,
  ): PaymentItemTransaction[] {
    if (!Array.isArray(raw)) {
      return [];
    }
    const result: PaymentItemTransaction[] = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object') {
        continue;
      }
      const rec = item as Record<string, unknown>;
      const paymentTransactionId =
        typeof rec.paymentTransactionId === 'string'
          ? rec.paymentTransactionId.trim()
          : '';
      const price = Number(rec.price);
      if (paymentTransactionId && Number.isFinite(price) && price > 0) {
        result.push({
          itemId: typeof rec.itemId === 'string' ? rec.itemId : '',
          paymentTransactionId,
          price,
        });
      }
    }
    return result;
  }

  /**
   * 'skipped': deneme sağlayıcısı kayıtlı değil/yapılandırılmamış; sorgu yapılmadı,
   * deneme olduğu gibi bırakıldı (çağıranlar bunu 'pending' gibi sayıp tekrar dener).
   */
  private async reconcileSingleAttempt(
    attempt: PaymentAttempt,
  ): Promise<'confirmed' | 'failed' | 'pending' | 'reversed' | 'skipped'> {
    if (!attempt.token) {
      const expired =
        attempt.expiresAt &&
        new Date(attempt.expiresAt).getTime() <= Date.now();
      if (expired) {
        await this.prisma.paymentAttempt.updateMany({
          where: {
            id: attempt.id,
            status: PaymentAttemptStatus.INITIALIZED,
          },
          data: {
            status: PaymentAttemptStatus.EXPIRED,
            errorMessage: 'Ödeme tokenı oluşmadan deneme süresi doldu',
          },
        });
        return 'failed';
      }
      return 'pending';
    }

    // Sorgu, denemenin kaydedildiği sağlayıcıya gider; asla başka sağlayıcıya yönlendirilmez
    const provider = this.resolveUsableProvider(
      attempt.provider,
      `işlem=mutabakat, orderId=${attempt.orderId}, attemptId=${attempt.id}`,
    );
    if (!provider) {
      return 'skipped';
    }

    const verification = await provider.queryPayment({
      reference: attempt.token,
      conversationId: attempt.conversationId,
    });

    let reversed = false;
    const outcome = await this.processVerificationResult(verification, {
      source: 'reconcile',
      token: attempt.token,
      providerKey: provider.key,
      attempt,
      onReversal: (action, alreadyHandled) => {
        if (
          !alreadyHandled &&
          (action === 'CANCELLED' || action === 'REFUNDED')
        ) {
          reversed = true;
        }
      },
    });

    if (outcome.status === 'pending') {
      return 'pending';
    }
    if (outcome.status === 'success') {
      return 'confirmed';
    }
    if (reversed) {
      return 'reversed';
    }
    return 'failed';
  }

  /**
   * Sağlayıcısı kullanılamayan, token'lı askıda denemeler sorgudan dışlanır; bunlar için
   * çalışma başına sağlayıcı bazında tek bir uyarı yazılır (hata mutabakatı durdurmaz).
   */
  private async warnExcludedStaleAttempts(
    staleThreshold: Date,
    usableKeys: string[],
  ): Promise<void> {
    try {
      const excluded = await this.prisma.paymentAttempt.groupBy({
        by: ['provider'],
        where: {
          status: PaymentAttemptStatus.INITIALIZED,
          expiresAt: { lte: staleThreshold },
          token: { not: null },
          provider: { notIn: usableKeys },
        },
        _count: { _all: true },
      });
      for (const group of excluded ?? []) {
        this.logger.warn(
          `Askıda kalan ${group._count._all} ödeme denemesi mutabakat dışı bırakıldı: sağlayıcı kayıtlı değil veya yapılandırılmamış (provider=${group.provider}); REFUND_REQUIRED işaretlenmedi`,
        );
      }
    } catch (error: unknown) {
      this.logger.warn(
        `Kullanılamayan sağlayıcıların askıda denemeleri sayılamadı: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async reconcileOpenAttempts(): Promise<ReconcileOpenAttemptsSummary> {
    const nowMs = Date.now();
    const staleThreshold = new Date(nowMs - STALE_ATTEMPT_GRACE_MS);
    const lookaheadThreshold = new Date(nowMs + RECONCILE_LOOKAHEAD_MS);
    const lateChargeWindowThreshold = new Date(
      nowMs - LATE_CHARGE_RECONCILE_GRACE_MS,
    );

    let confirmed = 0;
    let failed = 0;
    let pending = 0;
    let lateChargesReversed = 0;

    // Kullanılabilir (kayıtlı + yapılandırılmış) sağlayıcılar: kullanılamayan sağlayıcının
    // değişmeyen satırları batch'in başında kalıp diğer sağlayıcıları aç bırakmasın diye
    // sorgular bu kümeyle sınırlanır. Token'sız satırlar sağlayıcıdan bağımsız süresi dolar.
    const usableKeys = this.providers
      .list()
      .filter((candidate) => candidate.isConfigured())
      .map((candidate) => candidate.key);
    const usableOrTokenless: Prisma.PaymentAttemptWhereInput = {
      OR: [{ token: null }, { provider: { in: usableKeys } }],
    };

    await this.warnExcludedStaleAttempts(staleThreshold, usableKeys);

    // 1. expiresAt + 24 saat geçmiş askıda kalan denemeleri ayrı sorguyla sonlandır (batch sırası tıkanmasın)
    const staleAttempts = await this.prisma.paymentAttempt.findMany({
      where: {
        status: PaymentAttemptStatus.INITIALIZED,
        expiresAt: { lte: staleThreshold },
        ...usableOrTokenless,
      },
      include: {
        order: {
          select: {
            status: true,
            paymentStatus: true,
          },
        },
      },
      orderBy: { expiresAt: 'asc' },
      take: RECONCILE_BATCH_SIZE,
    });

    // Sağlayıcısı kayıtsız/yapılandırılmamış askıda denemeler REFUND_REQUIRED'a çekilmez, atlanır
    const skippedStaleByProvider = new Map<string, number>();

    for (const attempt of staleAttempts) {
      try {
        if (!attempt.token) {
          await this.prisma.paymentAttempt.updateMany({
            where: {
              id: attempt.id,
              status: PaymentAttemptStatus.INITIALIZED,
            },
            data: {
              status: PaymentAttemptStatus.EXPIRED,
              errorMessage:
                'Ödeme tokenı oluşmadan deneme süresi 24 saat üst sınırını aştı',
            },
          });
          failed += 1;
        } else if (!this.providers.isConfigured(attempt.provider)) {
          skippedStaleByProvider.set(
            attempt.provider,
            (skippedStaleByProvider.get(attempt.provider) ?? 0) + 1,
          );
          pending += 1;
        } else {
          const staleReason =
            'Ödeme denemesi expiresAt + 24 saat sınırını aştı (sağlayıcıdan sürekli pending); manuel kontrol gereklidir';
          const updated = await this.prisma.paymentAttempt.updateMany({
            where: {
              id: attempt.id,
              status: PaymentAttemptStatus.INITIALIZED,
            },
            data: {
              status: PaymentAttemptStatus.REFUND_REQUIRED,
              errorMessage: staleReason,
            },
          });
          if (updated.count > 0) {
            this.logger.error(
              `ALARM: Askıda kalan ödeme denemesi 24 saat üst sınırını aştı ve REFUND_REQUIRED olarak işaretlendi (attemptId=${attempt.id}, orderId=${attempt.orderId}, provider=${attempt.provider}, token=${attempt.token})`,
            );
            await this.recordManualRefundNeededPayment(
              attempt.orderId,
              fromCents(
                toCents(Number(attempt.price ?? attempt.paidPrice ?? 0)),
              ),
              attempt.providerPaymentId || attempt.token || attempt.id,
              attempt.order?.status ?? OrderStatus.PENDING,
              attempt.order?.paymentStatus ?? PaymentStatus.PENDING,
              {
                paidPrice:
                  attempt.paidPrice !== null && attempt.paidPrice !== undefined
                    ? fromCents(toCents(Number(attempt.paidPrice)))
                    : null,
                installment: attempt.installment ?? null,
                provider: attempt.provider,
                providerPaymentId: attempt.providerPaymentId ?? null,
                attemptId: attempt.id,
                extraNote: staleReason,
              },
            );
          }
          failed += 1;
        }
      } catch (error: unknown) {
        pending += 1;
        this.logger.error(
          `Askıda kalan ödeme denemesi sonlandırılamadı (attemptId=${attempt.id}, orderId=${attempt.orderId}): ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    for (const [providerKey, count] of skippedStaleByProvider) {
      this.logger.warn(
        `Askıda kalan ${count} ödeme denemesi atlandı: sağlayıcı kayıtlı değil veya yapılandırılmamış (provider=${providerKey}); REFUND_REQUIRED işaretlenmedi`,
      );
    }

    // 2. Normal açık denemeler (24 saat üst sınırını aşmamış, süresi dolmuş veya dolmak üzere)
    const openAttempts = await this.prisma.paymentAttempt.findMany({
      where: {
        status: PaymentAttemptStatus.INITIALIZED,
        expiresAt: {
          gt: staleThreshold,
          lte: lookaheadThreshold,
        },
        ...usableOrTokenless,
      },
      orderBy: { expiresAt: 'asc' },
      take: RECONCILE_BATCH_SIZE,
    });

    for (const attempt of openAttempts) {
      try {
        const result = await this.reconcileSingleAttempt(attempt);
        if (result === 'confirmed') {
          confirmed += 1;
        } else if (result === 'reversed') {
          lateChargesReversed += 1;
        } else if (result === 'pending' || result === 'skipped') {
          pending += 1;
        } else {
          failed += 1;
        }
      } catch (error: unknown) {
        pending += 1;
        this.logger.error(
          `Ödeme mutabakatı sırasında hata oluştu (attemptId=${attempt.id}, orderId=${attempt.orderId}): ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    // 3. İptal edilmiş siparişlerin expiresAt >= now - LATE_CHARGE_RECONCILE_GRACE_MS (2 saat) penceresindeki
    // EXPIRED ve token'lı denemelerini geç tahsilata (ör. başka sekmede tamamlanan 3DS sonrası gelmeyen callback/webhook)
    // karşı kontrol et. [status, expiresAt] indeksini kullanır; müşteri iptalinde expiresAt gelecekte olsa bile kapsamda kalır.
    // expiresAt asc sıralaması sayesinde süresi dolan adaylar pencereden çıkar ve yeni adaylar aç kalmaz.
    const lateChargeWhere: Prisma.PaymentAttemptWhereInput = {
      status: PaymentAttemptStatus.EXPIRED,
      token: { not: null },
      provider: { in: usableKeys },
      conversationId: { not: '' },
      expiresAt: { gte: lateChargeWindowThreshold },
      order: {
        status: OrderStatus.CANCELLED,
      },
    };
    const cancelledOrderExpiredAttempts =
      await this.prisma.paymentAttempt.findMany({
        where: lateChargeWhere,
        orderBy: { expiresAt: 'asc' },
        take: RECONCILE_BATCH_SIZE,
      });

    if (cancelledOrderExpiredAttempts.length >= RECONCILE_BATCH_SIZE) {
      const totalLateChargeCandidates = await this.prisma.paymentAttempt.count({
        where: lateChargeWhere,
      });
      if (totalLateChargeCandidates > RECONCILE_BATCH_SIZE) {
        this.logger.warn(
          `Geç tahsilat mutabakatında kapsamdaki aday sayısı batch boyutunu aşıyor: toplam=${totalLateChargeCandidates}, batch=${RECONCILE_BATCH_SIZE}`,
        );
      }
    }

    let scannedCancelledExpired = 0;
    for (const attempt of cancelledOrderExpiredAttempts) {
      if (!attempt.token?.trim() || !attempt.conversationId?.trim()) {
        continue;
      }
      if (
        attempt.expiresAt &&
        new Date(attempt.expiresAt).getTime() <
          lateChargeWindowThreshold.getTime()
      ) {
        continue;
      }
      scannedCancelledExpired += 1;
      try {
        const result = await this.reconcileSingleAttempt(attempt);
        if (result === 'confirmed') {
          confirmed += 1;
        } else if (result === 'reversed') {
          lateChargesReversed += 1;
        } else if (result === 'pending' || result === 'skipped') {
          pending += 1;
        } else {
          failed += 1;
        }
      } catch (error: unknown) {
        pending += 1;
        this.logger.error(
          `İptal edilmiş siparişe ait süresi dolmuş ödeme denemesi mutabakatı sırasında hata oluştu (attemptId=${attempt.id}, orderId=${attempt.orderId}): ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    const summary: ReconcileOpenAttemptsSummary = {
      scanned:
        staleAttempts.length + openAttempts.length + scannedCancelledExpired,
      confirmed,
      failed,
      pending,
      lateChargesReversed,
    };

    if (summary.scanned > 0) {
      this.logger.log(
        `Açık ödeme denemeleri mutabakatı tamamlandı: taranan=${summary.scanned}, onaylanan=${summary.confirmed}, başarısız/süresiDolan=${summary.failed}, beklemede=${summary.pending}, geçTahsilatİade=${summary.lateChargesReversed}`,
      );
    }

    return summary;
  }

  async reconcileOrder(orderId: string): Promise<ReconcileOrderResult> {
    const openAttempts = await this.prisma.paymentAttempt.findMany({
      where: {
        orderId,
        status: PaymentAttemptStatus.INITIALIZED,
      },
      orderBy: { createdAt: 'asc' },
    });

    if (openAttempts.length === 0) {
      return {
        orderConfirmed: false,
        hasPendingAttempt: false,
        reconciledCount: 0,
      };
    }

    let orderConfirmed = false;
    let hasPendingAttempt = false;
    let skippedCount = 0;

    // Sağlayıcı kontrolü deneme başına yapılır (reconcileSingleAttempt); kullanılamayan
    // sağlayıcının denemeleri atlanır ve beklemede sayılır
    for (const attempt of openAttempts) {
      try {
        const result = await this.reconcileSingleAttempt(attempt);
        if (result === 'confirmed') {
          orderConfirmed = true;
        } else if (result === 'pending') {
          hasPendingAttempt = true;
        } else if (result === 'skipped') {
          hasPendingAttempt = true;
          skippedCount += 1;
        }
      } catch (error: unknown) {
        hasPendingAttempt = true;
        this.logger.error(
          `Sipariş ödeme mutabakatı hatası (orderId=${orderId}, attemptId=${attempt.id}): ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    return {
      orderConfirmed,
      hasPendingAttempt,
      reconciledCount: openAttempts.length - skippedCount,
    };
  }

  async refundOrderCardPayment(
    params: OrderCardRefundParams,
  ): Promise<OrderCardRefundResult> {
    let attempt: PaymentAttempt | null = null;

    if (params.attemptId) {
      attempt = await this.prisma.paymentAttempt.findUnique({
        where: { id: params.attemptId },
      });
    }
    if (!attempt) {
      attempt = await this.prisma.paymentAttempt.findFirst({
        where: {
          orderId: params.orderId,
          providerPaymentId: params.providerPaymentId,
        },
        orderBy: { createdAt: 'desc' },
      });
    }

    // İade, ödemenin alındığı sağlayıcıya gider (aktif sağlayıcıya değil)
    const providerKey =
      attempt?.provider || params.provider || LEGACY_ATTEMPTLESS_PROVIDER_KEY;

    // Sağlayıcıyı çağırmadan önce attempt zaten CANCELLED veya REFUNDED ise iade yapılmış say (idempotent)
    if (
      attempt &&
      (attempt.status === PaymentAttemptStatus.CANCELLED ||
        attempt.status === PaymentAttemptStatus.REFUNDED)
    ) {
      this.logger.log(
        `Ödeme denemesi sağlayıcıda zaten iptal/iade edilmiş; sağlayıcı çağrısı atlandı (idempotent, orderId=${params.orderId}, attemptId=${attempt.id}, status=${attempt.status})`,
      );
      const alreadyRefundedIds = this.extractRefundedTransactionIds(
        attempt.refundedTransactionIds,
      );
      return {
        status: 'SUCCESS',
        action:
          attempt.status === PaymentAttemptStatus.CANCELLED
            ? 'CANCELLED'
            : 'REFUNDED',
        provider: providerKey,
        providerRefId:
          alreadyRefundedIds.length > 0
            ? alreadyRefundedIds.join(',')
            : attempt.providerPaymentId || params.providerPaymentId,
      };
    }

    const provider = this.resolveUsableProvider(
      providerKey,
      `işlem=admin iade, orderId=${params.orderId}, attemptId=${attempt?.id ?? 'yok'}`,
    );
    if (!provider) {
      return {
        status: 'FAILURE',
        errorMessage:
          'Ödeme sağlayıcısı yapılandırılmamış; kart iadesi yapılamadı',
      };
    }

    // Sağlayıcı çağrısından önce eşzamanlılık kilidi (REFUND_IN_PROGRESS) al
    if (attempt) {
      const now = new Date();
      const staleLockThreshold = new Date(now.getTime() - REFUND_LOCK_TTL_MS);
      const claimed = await this.prisma.paymentAttempt.updateMany({
        where: {
          id: attempt.id,
          OR: [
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
              refundLockedAt: { lt: staleLockThreshold },
            },
          ],
        },
        data: {
          status: PaymentAttemptStatus.REFUND_IN_PROGRESS,
          refundLockedAt: now,
        },
      });

      if (claimed.count === 0) {
        throw new ConflictException(
          'Bu sipariş için iade işlemi zaten sürüyor',
        );
      }
    }

    const alreadyRefundedIds = this.extractRefundedTransactionIds(
      attempt?.refundedTransactionIds,
    );
    const alreadyRefundedSet = new Set(alreadyRefundedIds);
    const conversationId = `${params.orderId}:admin-cancel:${Date.now()}`;
    const clientIp = params.ip || '127.0.0.1';
    let cancelErrorMessage: string | undefined;
    let lockReleased = !attempt;

    try {
      // 1. Tam tutar, aynı gün ve henüz kısmi kalem iadesi başlamadıysa önce cancelPayment dene
      if (!params.isPartial && alreadyRefundedSet.size === 0) {
        const cancelResult = await provider.cancelPayment({
          paymentId: params.providerPaymentId,
          conversationId,
          ip: clientIp,
        });

        if (cancelResult.status === 'UNKNOWN') {
          this.logger.error(
            `Admin iptalinde cancelPayment zaman aşımına/bağlantı hatasına uğradı; iade adımına geçilmiyor (orderId=${params.orderId}, paymentId=${params.providerPaymentId})`,
          );
          if (attempt) {
            await this.updateLockedRefundAttemptWithLog(
              attempt.id,
              {
                status: PaymentAttemptStatus.REFUND_REQUIRED,
                refundLockedAt: null,
                errorMessage: UNKNOWN_REFUND_ATTEMPT_NOTE,
              },
              'admin cancelPayment zaman aşımı',
            );
            lockReleased = true;
          }
          return {
            status: 'UNKNOWN',
            errorMessage: buildUnknownRefundUserMessage(provider.label),
          };
        }

        if (cancelResult.status === 'SUCCESS') {
          if (attempt) {
            await this.updateLockedRefundAttemptWithLog(
              attempt.id,
              {
                status: PaymentAttemptStatus.CANCELLED,
                refundLockedAt: null,
              },
              'admin iptal',
            );
            lockReleased = true;
          }

          return {
            status: 'SUCCESS',
            action: 'CANCELLED',
            provider: providerKey,
            providerRefId:
              cancelResult.providerRefId || params.providerPaymentId,
          };
        }

        cancelErrorMessage = toCancelFailureReason(cancelResult.errorMessage);
      }

      // 2. İptal geçersizse (ör. gün sonu geçmiş veya kısmi iade) itemTransactions ile refundPayment dene
      const itemTransactions = this.extractAttemptItemTransactions(
        attempt?.itemTransactions,
      );

      if (itemTransactions.length === 0) {
        const errorMessage =
          cancelErrorMessage ||
          'Ödeme sağlayıcı iptali başarısız oldu ve iade için işlem kırılımı bulunamadı';
        if (attempt) {
          await this.updateLockedRefundAttemptWithLog(
            attempt.id,
            {
              status: PaymentAttemptStatus.REFUND_REQUIRED,
              refundLockedAt: null,
              errorMessage,
            },
            'admin iade kırılımı eksik',
          );
          lockReleased = true;
        }
        return {
          status: 'FAILURE',
          errorMessage,
        };
      }

      let remainingCents = toCents(params.amount);
      const refundedIds = [...alreadyRefundedIds];
      const refundRefs: string[] = [];

      for (let i = 0; i < itemTransactions.length; i += 1) {
        if (remainingCents <= 0) {
          break;
        }
        const itemTx = itemTransactions[i];
        const itemMaxCents = toCents(itemTx.price);
        const refundCents = params.isPartial
          ? Math.min(itemMaxCents, remainingCents)
          : itemMaxCents;

        if (refundCents <= 0) {
          continue;
        }

        if (alreadyRefundedSet.has(itemTx.paymentTransactionId)) {
          refundRefs.push(itemTx.paymentTransactionId);
          remainingCents -= refundCents;
          continue;
        }

        const refundResult = await provider.refundPayment({
          paymentTransactionId: itemTx.paymentTransactionId,
          amount: fromCents(refundCents),
          conversationId: `${conversationId}:refund:${i}`,
          ip: clientIp,
        });

        if (refundResult.status === 'UNKNOWN') {
          this.logger.error(
            `Admin iptalinde refundPayment zaman aşımına/bağlantı hatasına uğradı; sonraki kalemlere geçilmiyor (orderId=${params.orderId}, paymentTxId=${itemTx.paymentTransactionId})`,
          );
          if (attempt) {
            await this.updateLockedRefundAttemptWithLog(
              attempt.id,
              {
                status: PaymentAttemptStatus.REFUND_REQUIRED,
                refundLockedAt: null,
                errorMessage: UNKNOWN_REFUND_ATTEMPT_NOTE,
                ...(refundedIds.length > 0
                  ? { refundedTransactionIds: [...refundedIds] }
                  : {}),
              },
              'admin refundPayment zaman aşımı',
            );
            lockReleased = true;
          }
          return {
            status: 'UNKNOWN',
            errorMessage: buildUnknownRefundUserMessage(provider.label),
          };
        }

        if (refundResult.status !== 'SUCCESS') {
          const errorMessage =
            refundResult.errorMessage ||
            'Ödeme sağlayıcı iade işlemi başarısız oldu';
          if (attempt) {
            await this.updateLockedRefundAttemptWithLog(
              attempt.id,
              {
                status: PaymentAttemptStatus.REFUND_REQUIRED,
                refundLockedAt: null,
                errorMessage,
                ...(refundedIds.length > 0
                  ? { refundedTransactionIds: [...refundedIds] }
                  : {}),
              },
              'admin kalem iade başarısız',
            );
            lockReleased = true;
          }
          return {
            status: 'FAILURE',
            errorMessage,
          };
        }

        alreadyRefundedSet.add(itemTx.paymentTransactionId);
        refundedIds.push(itemTx.paymentTransactionId);
        refundRefs.push(
          refundResult.providerRefId || itemTx.paymentTransactionId,
        );
        remainingCents -= refundCents;

        if (attempt) {
          await this.updateLockedRefundAttemptWithLog(
            attempt.id,
            { refundedTransactionIds: [...refundedIds] },
            'admin kalem iade ilerlemesi',
          );
        }
      }

      if (refundRefs.length === 0) {
        const errorMessage =
          cancelErrorMessage ||
          'İade edilecek sağlayıcı işlem tutarı bulunamadı';
        if (attempt) {
          await this.updateLockedRefundAttemptWithLog(
            attempt.id,
            {
              status: PaymentAttemptStatus.REFUND_REQUIRED,
              refundLockedAt: null,
              errorMessage,
            },
            'admin iade tutarı bulunamadı',
          );
          lockReleased = true;
        }
        return {
          status: 'FAILURE',
          errorMessage,
        };
      }

      const allItemsRefunded = itemTransactions.every((itemTx) =>
        alreadyRefundedSet.has(itemTx.paymentTransactionId),
      );

      if (attempt) {
        await this.updateLockedRefundAttemptWithLog(
          attempt.id,
          {
            status: allItemsRefunded
              ? PaymentAttemptStatus.REFUNDED
              : PaymentAttemptStatus.REFUND_REQUIRED,
            refundLockedAt: null,
            refundedTransactionIds: [...refundedIds],
          },
          allItemsRefunded
            ? 'admin kalem iade tamamlandı'
            : 'admin kısmi kalem iade tamamlandı',
        );
        lockReleased = true;
      }

      return {
        status: 'SUCCESS',
        action: 'REFUNDED',
        provider: providerKey,
        providerRefId: refundRefs.join(','),
      };
    } catch (error: unknown) {
      if (attempt && !lockReleased) {
        await this.updateLockedRefundAttemptWithLog(
          attempt.id,
          {
            status: PaymentAttemptStatus.REFUND_REQUIRED,
            refundLockedAt: null,
            errorMessage:
              error instanceof Error ? error.message : String(error),
          },
          'admin iade beklenmeyen hata',
        );
        lockReleased = true;
      }
      throw error;
    }
  }

  async confirmManualProviderRefund(
    params: ConfirmManualProviderRefundParams,
  ): Promise<ConfirmManualProviderRefundResult> {
    let attempt: PaymentAttempt | null = null;

    if (params.attemptId) {
      attempt = await this.prisma.paymentAttempt.findUnique({
        where: { id: params.attemptId },
      });
    }
    if (!attempt) {
      attempt = await this.prisma.paymentAttempt.findFirst({
        where: {
          orderId: params.orderId,
          providerPaymentId: params.providerPaymentId,
        },
        orderBy: { createdAt: 'desc' },
      });
    }

    if (!attempt || attempt.status !== PaymentAttemptStatus.REFUND_REQUIRED) {
      throw new BadRequestException(
        'Sağlayıcı iade doğrulaması yalnızca REFUND_REQUIRED durumundaki ödeme denemeleri için yapılabilir',
      );
    }

    const note = `İade ${this.getProviderLabel(attempt.provider)} panelinde yönetici tarafından doğrulandı (${params.userId})`;
    const updated = await this.prisma.paymentAttempt.updateMany({
      where: {
        id: attempt.id,
        status: PaymentAttemptStatus.REFUND_REQUIRED,
      },
      data: {
        status: PaymentAttemptStatus.REFUNDED,
        refundLockedAt: null,
        errorMessage: note,
      },
    });

    if (updated.count !== 1) {
      throw new BadRequestException(
        'Ödeme denemesi durumu değiştiği için iade doğrulaması tamamlanamadı',
      );
    }

    this.logger.log(
      `Sağlayıcı iadesi yönetici tarafından doğrulandı (orderId=${params.orderId}, attemptId=${attempt.id}, userId=${params.userId})`,
    );

    return {
      status: 'SUCCESS',
      action: 'REFUNDED',
      provider: attempt.provider,
      providerRefId: attempt.providerPaymentId || params.providerPaymentId,
      attemptId: attempt.id,
      note,
    };
  }

  private validateProviderVerification(
    order: { id: string; totalAmount: any },
    verification: PaymentCallbackVerificationResult,
    attempt?: PaymentAttempt | null,
  ): string | null {
    if (
      verification.status !== 'SUCCESS' ||
      verification.paymentStatus !== 'SUCCESS'
    ) {
      return (
        verification.errorMessage ||
        `Sağlayıcı ödeme durumu başarısız (${verification.paymentStatus || verification.status})`
      );
    }

    if (verification.currency !== EXPECTED_CURRENCY) {
      return `Geçersiz para birimi: ${verification.currency || 'belirsiz'}`;
    }

    const matchesBasket = verification.basketId === order.id;
    // PayTR merchant_oid, token kolonunda tekil ve imzalı referans olarak tutulur.
    // Başarılı sağlayıcı doğrulaması ve attempt eşleşmesi sipariş bağını kurar.
    const matchesAttemptReference = Boolean(
      attempt?.token &&
        !verification.conversationId &&
        verification.reference === attempt.token,
    );
    const matchesConversation = attempt
      ? verification.conversationId === attempt.conversationId ||
        verification.conversationId === order.id ||
        matchesAttemptReference
      : verification.conversationId === order.id ||
        Boolean(
          verification.conversationId &&
            verification.conversationId.startsWith(`${order.id}:`),
        );

    if (!matchesBasket && !matchesConversation) {
      return 'Sipariş kimliği sağlayıcı yanıtı ile eşleşmiyor';
    }
    if (verification.basketId && verification.basketId !== order.id) {
      return 'Sepet kimliği (basketId) sipariş ile eşleşmiyor';
    }
    if (verification.conversationId && !matchesConversation) {
      return 'Konuşma kimliği (conversationId) sipariş ile eşleşmiyor';
    }

    // Tutar kontrolü: taksitli ödemelerde paidPrice vade farkı içerebilir;
    // sipariş tutarı öncelikle verification.price (yoksa paidPrice) ile kuruş bazında karşılaştırılır.
    const basePrice =
      verification.price !== undefined && Number.isFinite(verification.price)
        ? verification.price
        : verification.paidPrice;

    if (basePrice === undefined || !Number.isFinite(basePrice)) {
      return 'Ödenen tutar bilgisi eksik';
    }

    const expectedCents = toCents(Number(order.totalAmount));
    const basePriceCents = toCents(basePrice);
    if (expectedCents <= 0 || basePriceCents !== expectedCents) {
      return `Ödeme tutarı uyuşmuyor (beklenen: ${fromCents(expectedCents).toFixed(2)} TL, doğrulanan: ${fromCents(basePriceCents).toFixed(2)} TL)`;
    }

    if (verification.paidPrice !== undefined) {
      if (
        !Number.isFinite(verification.paidPrice) ||
        toCents(verification.paidPrice) < expectedCents
      ) {
        return `Tahsil edilen tutar sipariş tutarından düşük (beklenen: ${fromCents(expectedCents).toFixed(2)} TL, ödenen: ${fromCents(toCents(verification.paidPrice)).toFixed(2)} TL)`;
      }
    }

    if (!verification.transactionId) {
      return 'Sağlayıcı işlem referansı eksik';
    }

    if (verification.fraudStatus === -1) {
      return 'İyzico fraud kontrolü reddetti (fraudStatus=-1)';
    }

    return null;
  }

  private isUniqueConstraintError(error: unknown): boolean {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      return error.code === 'P2002';
    }
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: unknown }).code === 'P2002'
    );
  }

  private async recordAuditFailedPayment(params: {
    orderId: string;
    amount: number;
    paidPrice?: number | null;
    installment?: number | null;
    provider?: string | null;
    providerPaymentId?: string | null;
    attemptId?: string | null;
    reference: string;
    notes: string;
  }): Promise<void> {
    const normalizedReference = this.formatFailedPaymentReference(
      params.reference,
    );
    try {
      const safeAmount =
        Number.isFinite(params.amount) && params.amount >= 0
          ? fromCents(toCents(params.amount))
          : 0;
      await this.prisma.payment.create({
        data: {
          orderId: params.orderId,
          amount: safeAmount,
          paidPrice: params.paidPrice ?? undefined,
          installment: params.installment ?? undefined,
          provider: params.provider ?? undefined,
          providerPaymentId: params.providerPaymentId ?? undefined,
          attemptId: params.attemptId ?? undefined,
          method: PaymentMethod.CREDIT_CARD,
          kind: PaymentKind.CHARGE,
          status: PaymentStatus.FAILED,
          reference: normalizedReference || undefined,
          notes: params.notes,
        },
      });
    } catch (error: unknown) {
      if (this.isUniqueConstraintError(error)) {
        this.logger.log(
          `Tekrarlayan başarısız ödeme kaydı atlandı (idempotent, orderId=${params.orderId}, ref=${normalizedReference})`,
        );
        return;
      }
      this.logger.error(
        `Ödeme kaydı oluşturulamadı (orderId=${params.orderId}): ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async recordFailedPaymentAttempt(
    providerKey: string,
    orderId: string,
    amount: number,
    reference: string,
    reason: string,
    attemptId?: string | null,
  ): Promise<void> {
    await this.recordAuditFailedPayment({
      orderId,
      amount,
      provider: providerKey,
      attemptId: attemptId ?? null,
      reference,
      notes: `Doğrulanamayan/başarısız ödeme bildirimi: ${reason}`,
    });
  }

  private async recordManualRefundNeededPayment(
    orderId: string,
    amount: number,
    reference: string,
    orderStatus: OrderStatus,
    paymentStatus: PaymentStatus,
    meta: {
      paidPrice?: number | null;
      installment?: number | null;
      provider: string;
      providerPaymentId?: string | null;
      attemptId?: string | null;
      extraNote?: string;
    },
  ): Promise<void> {
    const normalizedReference = this.formatFailedPaymentReference(reference);
    const notes = meta.extraNote
      ? `MANUEL İADE GEREKLİ: ${meta.extraNote} (durum=${orderStatus}, ödemeDurumu=${paymentStatus}).`
      : `MANUEL İADE GEREKLİ: Ödeme sağlayıcıda tahsil edildi ancak sipariş ödeme alınabilir durumda değil (durum=${orderStatus}, ödemeDurumu=${paymentStatus}). Sağlayıcı panelinden iade yapılmalıdır.`;
    // @@unique([orderId, reference]) kısıtına güvenerek atomik create + P2002 yakalama kullanılır
    // (check-then-create yarışı yoktur).
    try {
      const safeAmount =
        Number.isFinite(amount) && amount >= 0 ? fromCents(toCents(amount)) : 0;
      await this.prisma.payment.create({
        data: {
          orderId,
          amount: safeAmount,
          paidPrice: meta.paidPrice ?? undefined,
          installment: meta.installment ?? undefined,
          provider: meta.provider,
          providerPaymentId: meta.providerPaymentId ?? undefined,
          attemptId: meta.attemptId ?? undefined,
          method: PaymentMethod.CREDIT_CARD,
          kind: PaymentKind.CHARGE,
          status: PaymentStatus.FAILED,
          reference: normalizedReference || undefined,
          notes,
        },
      });
      this.logger.error(
        `MANUEL İADE GEREKLİ: Sağlayıcı ödemeyi doğruladı ancak sipariş ödeme alınabilir durumda değil (orderId=${orderId}, status=${orderStatus}, paymentStatus=${paymentStatus}, amount=${amount.toFixed(2)} TL, ref=${normalizedReference})`,
      );
    } catch (error: unknown) {
      if (this.isUniqueConstraintError(error)) {
        this.logger.log(
          `Tekrarlayan manuel iade kaydı atlandı (idempotent, orderId=${orderId}, ref=${normalizedReference})`,
        );
        return;
      }
      this.logger.error(
        `Manuel iade kaydı oluşturulamadı (orderId=${orderId}): ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
