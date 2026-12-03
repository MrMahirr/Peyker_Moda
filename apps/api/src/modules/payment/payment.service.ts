import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  OrderStatus,
  PaymentKind,
  PaymentMethod,
  PaymentStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  PAYMENT_PROVIDER,
  type PaymentProvider,
  type PaymentInitializeParams,
  type PaymentAddressParams,
  type PaymentBuyerParams,
  type PaymentBasketItemParams,
} from './providers/payment.provider.interface';
import { IyzicoPaymentProvider } from './providers/iyzico.payment.provider';
import { PaymentCallbackDto } from './dto';
import { fromCents, toCents } from '../../common/utils';

const STAFF_ROLES = new Set(['admin', 'manager', 'staff']);
const EXPECTED_CURRENCY = 'TRY';

export interface PaymentActor {
  id: string;
  email?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  roleName?: string;
  role?: { name?: string };
}

export interface CheckoutFormInitResponse {
  token: string;
  paymentPageUrl: string;
}

export interface PaymentCallbackResponse {
  status: 'success' | 'failure';
  message: string;
  orderId?: string;
}

@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name);
  private readonly provider: PaymentProvider;

  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(PAYMENT_PROVIDER)
    provider?: PaymentProvider,
    @Optional()
    private readonly configService?: ConfigService,
  ) {
    this.provider = provider ?? new IyzicoPaymentProvider();
  }

  getPaymentConfig(): { cardPaymentEnabled: boolean } {
    return {
      cardPaymentEnabled: this.provider.isConfigured(),
    };
  }

  private assertProviderConfigured(): void {
    if (!this.provider.isConfigured()) {
      throw new ServiceUnavailableException(
        'Ödeme sağlayıcısı yapılandırılmamış',
      );
    }
  }

  private isStaffActor(actor: PaymentActor | undefined): boolean {
    const roleName = actor?.role?.name || actor?.roleName;
    return Boolean(roleName && STAFF_ROLES.has(roleName.toLowerCase()));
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
      'http://localhost:3500'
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

    const rawFullName =
      (typeof shipping.fullName === 'string' && shipping.fullName.trim()) ||
      [order.customer?.firstName, order.customer?.lastName]
        .filter(Boolean)
        .join(' ')
        .trim() ||
      [actor?.firstName, actor?.lastName].filter(Boolean).join(' ').trim() ||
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
      actor?.email?.trim() ||
      'guest@peykermoda.com';

    const gsmNumber =
      (typeof shipping.phone === 'string' && shipping.phone.trim()) ||
      order.customer?.phone?.trim() ||
      '+905555555555';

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
      id: order.customerId || order.customer?.id || actor?.id || order.id,
      name: firstName,
      surname: lastName,
      gsmNumber,
      email,
      identityNumber: '11111111111',
      registrationAddress: fullAddress,
      ip: ip || '127.0.0.1',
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
    this.assertProviderConfigured();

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

    if (!this.isStaffActor(actor)) {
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

    const totalAmount = fromCents(toCents(Number(order.totalAmount)));
    if (!Number.isFinite(totalAmount) || toCents(totalAmount) <= 0) {
      throw new BadRequestException('Sipariş tutarı geçersiz');
    }

    const { buyer, shippingAddress, billingAddress } =
      this.extractBuyerAndAddress(order, actor, ip);

    const params: PaymentInitializeParams = {
      orderId: order.id,
      price: totalAmount,
      paidPrice: totalAmount,
      currency: EXPECTED_CURRENCY,
      callbackUrl: this.getCallbackUrl(),
      buyer,
      shippingAddress,
      billingAddress,
      basketItems: this.buildBasketItems(order, totalAmount),
    };

    const result = await this.provider.initializePayment(params);

    if (
      result.status !== 'SUCCESS' ||
      !result.token ||
      !result.paymentPageUrl
    ) {
      this.logger.warn(
        `Ödeme formu başlatılamadı (orderId=${order.id}): ${result.errorMessage || 'Sağlayıcı hatası'}`,
      );
      throw new BadRequestException(
        result.errorMessage || 'Ödeme formu başlatılamadı',
      );
    }

    return {
      token: result.token,
      paymentPageUrl: result.paymentPageUrl,
    };
  }

  async processCallback(
    payload: PaymentCallbackDto,
  ): Promise<PaymentCallbackResponse> {
    this.assertProviderConfigured();

    let verification;
    try {
      // Yalnızca token sağlayıcıya gönderilir; istemci gövdesindeki status veya conversationId asla kullanılmaz
      verification = await this.provider.handleCallback({
        token: payload.token,
      });
    } catch (error: any) {
      this.logger.warn(
        `Ödeme sağlayıcı doğrulama hatası: ${error?.message || 'Bilinmeyen hata'}`,
      );
      return {
        status: 'failure',
        message: 'Ödeme doğrulaması başarısız oldu',
      };
    }

    const providerOrderId = verification.orderId;
    if (!providerOrderId) {
      this.logger.warn(
        'Ödeme geri bildiriminde sağlayıcıdan geçerli sipariş kimliği alınamadı',
      );
      return {
        status: 'failure',
        message: 'Ödeme doğrulanamadı',
      };
    }

    const order = await this.prisma.order.findUnique({
      where: { id: providerOrderId },
    });

    if (!order) {
      this.logger.warn(
        `Ödeme geri bildirimi bilinmeyen sipariş kimliği döndürdü: ${providerOrderId}`,
      );
      return {
        status: 'failure',
        message: 'Ödeme doğrulanamadı',
      };
    }

    const failureReason = this.validateProviderVerification(
      order,
      verification,
    );
    if (failureReason) {
      this.logger.warn(
        `Ödeme doğrulaması reddedildi (orderId=${order.id}): ${failureReason}`,
      );
      await this.recordFailedPaymentAttempt(
        order.id,
        verification.paidPrice ?? Number(order.totalAmount),
        verification.transactionId || payload.token,
        failureReason,
      );
      // Başarısız veya doğrulanamayan callback siparişi ASLA iptal etmez ve durumunu değiştirmez
      return {
        status: 'failure',
        message: 'Ödeme doğrulanamadı',
        orderId: order.id,
      };
    }

    const verifiedAmount = fromCents(toCents(verification.paidPrice!));
    const providerReference = verification.transactionId || payload.token;

    if (
      order.status === OrderStatus.CANCELLED ||
      (order.status !== OrderStatus.PENDING &&
        order.paymentStatus !== PaymentStatus.COMPLETED)
    ) {
      await this.recordManualRefundNeededPayment(
        order.id,
        verifiedAmount,
        providerReference,
        order.status,
        order.paymentStatus,
      );
      return {
        status: 'failure',
        message:
          order.status === OrderStatus.CANCELLED
            ? 'İptal edilmiş sipariş için ödeme onaylanamaz; tahsil edilen tutar için manuel iade gereklidir'
            : 'Sipariş ödeme onayı için uygun durumda değil; tahsil edilen tutar için manuel iade gereklidir',
        orderId: order.id,
      };
    }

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
          paidAmount: verifiedAmount,
          reservationExpiresAt: null,
        },
      });

      if (updated.count !== 1) {
        return { updated: false };
      }

      const existingPendingPayment = await tx.payment.findFirst({
        where: {
          orderId: order.id,
          status: PaymentStatus.PENDING,
          kind: PaymentKind.CHARGE,
        },
        orderBy: { createdAt: 'desc' },
      });

      try {
        if (existingPendingPayment) {
          await tx.payment.update({
            where: { id: existingPendingPayment.id },
            data: {
              amount: verifiedAmount,
              status: PaymentStatus.COMPLETED,
              reference: verification.transactionId,
              notes: 'İyzico ödemesi doğrulandı',
            },
          });
        } else {
          await tx.payment.create({
            data: {
              orderId: order.id,
              amount: verifiedAmount,
              method: PaymentMethod.CREDIT_CARD,
              kind: PaymentKind.CHARGE,
              status: PaymentStatus.COMPLETED,
              reference: verification.transactionId,
              notes: 'İyzico ödemesi doğrulandı',
            },
          });
        }
      } catch (error) {
        if (!this.isUniqueConstraintError(error)) {
          throw error;
        }
        this.logger.log(
          `Aynı sağlayıcı referansına sahip ödeme kaydı zaten mevcut (idempotent, orderId=${order.id}, ref=${verification.transactionId})`,
        );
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
        this.logger.log(
          `Tekrarlayan ödeme bildirimi atlandı (idempotent, orderId=${order.id}, ref=${verification.transactionId})`,
        );
        return {
          status: 'success',
          message: 'Ödeme zaten onaylanmış',
          orderId: order.id,
        };
      }

      await this.recordManualRefundNeededPayment(
        order.id,
        verifiedAmount,
        providerReference,
        latestOrder.status,
        latestOrder.paymentStatus,
      );
      return {
        status: 'failure',
        message:
          latestOrder.status === OrderStatus.CANCELLED
            ? 'İptal edilmiş sipariş için ödeme onaylanamaz; tahsil edilen tutar için manuel iade gereklidir'
            : latestOrder.paymentStatus === PaymentStatus.COMPLETED
              ? 'Sipariş başka bir ödeme ile zaten ödenmiş; tahsil edilen tutar için manuel iade gereklidir'
              : 'Sipariş ödeme onayı için uygun durumda değil; tahsil edilen tutar için manuel iade gereklidir',
        orderId: order.id,
      };
    }

    this.logger.log(
      `Ödeme doğrulandı ve tamamlandı: orderId=${order.id}, ref=${verification.transactionId}`,
    );

    return {
      status: 'success',
      message: 'Ödeme başarılı',
      orderId: order.id,
    };
  }

  private validateProviderVerification(
    order: { id: string; totalAmount: any },
    verification: {
      status: 'SUCCESS' | 'FAILURE';
      paymentStatus?: string;
      orderId: string;
      basketId?: string;
      conversationId?: string;
      transactionId: string;
      paidPrice?: number;
      currency?: string;
      errorMessage?: string;
    },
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
    const matchesConversation = verification.conversationId === order.id;
    if (!matchesBasket && !matchesConversation) {
      return 'Sipariş kimliği sağlayıcı yanıtı ile eşleşmiyor';
    }
    if (verification.basketId && verification.basketId !== order.id) {
      return 'Sepet kimliği (basketId) sipariş ile eşleşmiyor';
    }
    if (
      verification.conversationId &&
      verification.conversationId !== order.id
    ) {
      return 'Konuşma kimliği (conversationId) sipariş ile eşleşmiyor';
    }

    if (
      verification.paidPrice === undefined ||
      !Number.isFinite(verification.paidPrice)
    ) {
      return 'Ödenen tutar bilgisi eksik';
    }

    const expectedCents = toCents(Number(order.totalAmount));
    const paidCents = toCents(verification.paidPrice);
    if (expectedCents <= 0 || paidCents !== expectedCents) {
      return `Ödeme tutarı uyuşmuyor (beklenen: ${fromCents(expectedCents).toFixed(2)} TL, ödenen: ${fromCents(paidCents).toFixed(2)} TL)`;
    }

    if (!verification.transactionId) {
      return 'Sağlayıcı işlem referansı eksik';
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

  private async recordFailedPaymentAttempt(
    orderId: string,
    amount: number,
    reference: string,
    reason: string,
  ): Promise<void> {
    try {
      const safeAmount =
        Number.isFinite(amount) && amount >= 0 ? fromCents(toCents(amount)) : 0;
      await this.prisma.payment.create({
        data: {
          orderId,
          amount: safeAmount,
          method: PaymentMethod.CREDIT_CARD,
          kind: PaymentKind.CHARGE,
          status: PaymentStatus.FAILED,
          reference,
          notes: `Doğrulanamayan/başarısız ödeme bildirimi: ${reason}`,
        },
      });
    } catch (error: any) {
      if (this.isUniqueConstraintError(error)) {
        this.logger.log(
          `Tekrarlayan başarısız ödeme kaydı atlandı (idempotent, orderId=${orderId}, ref=${reference})`,
        );
        return;
      }
      this.logger.error(
        `Başarısız ödeme denemesi kaydedilemedi (orderId=${orderId}): ${error?.message || error}`,
      );
    }
  }

  private async recordManualRefundNeededPayment(
    orderId: string,
    amount: number,
    reference: string,
    orderStatus: OrderStatus,
    paymentStatus: PaymentStatus,
  ): Promise<void> {
    // @@unique([orderId, reference]) kısıtına güvenerek atomik create + P2002 yakalama kullanılır
    // (check-then-create yarışı yoktur).
    try {
      const safeAmount =
        Number.isFinite(amount) && amount >= 0 ? fromCents(toCents(amount)) : 0;
      await this.prisma.payment.create({
        data: {
          orderId,
          amount: safeAmount,
          method: PaymentMethod.CREDIT_CARD,
          kind: PaymentKind.CHARGE,
          status: PaymentStatus.FAILED,
          reference,
          notes: `MANUEL İADE GEREKLİ: Ödeme sağlayıcıda tahsil edildi ancak sipariş ödeme alınabilir durumda değil (durum=${orderStatus}, ödemeDurumu=${paymentStatus}). Sağlayıcı panelinden iade yapılmalıdır.`,
        },
      });
      this.logger.error(
        `MANUEL İADE GEREKLİ: Sağlayıcı ödemeyi doğruladı ancak sipariş ödeme alınabilir durumda değil (orderId=${orderId}, status=${orderStatus}, paymentStatus=${paymentStatus}, amount=${amount.toFixed(2)} TL, ref=${reference})`,
      );
    } catch (error: any) {
      if (this.isUniqueConstraintError(error)) {
        this.logger.log(
          `Tekrarlayan manuel iade kaydı atlandı (idempotent, orderId=${orderId}, ref=${reference})`,
        );
        return;
      }
      this.logger.error(
        `Manuel iade kaydı oluşturulamadı (orderId=${orderId}): ${error?.message || error}`,
      );
    }
  }
}
