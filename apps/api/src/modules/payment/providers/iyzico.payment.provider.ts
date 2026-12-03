import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import Iyzipay = require('iyzipay');
import { toCents } from '../../../common/utils';
import {
  PaymentProvider,
  PaymentInitializeParams,
  PaymentInitializeResult,
  PaymentCallbackParams,
  PaymentCallbackVerificationResult,
} from './payment.provider.interface';

export interface IyzicoProviderConfig {
  apiKey?: string;
  secretKey?: string;
  uri?: string;
}

@Injectable()
export class IyzicoPaymentProvider implements PaymentProvider {
  private readonly iyzipay: any | null;
  private readonly configured: boolean;

  constructor(config?: IyzicoProviderConfig, iyzipayClient?: any) {
    if (iyzipayClient) {
      this.iyzipay = iyzipayClient;
      this.configured = true;
      return;
    }

    const apiKey = (config?.apiKey ?? process.env.IYZICO_API_KEY ?? '').trim();
    const secretKey = (
      config?.secretKey ??
      process.env.IYZICO_SECRET_KEY ??
      ''
    ).trim();
    const uri = (
      config?.uri?.trim() ||
      process.env.IYZICO_BASE_URL?.trim() ||
      'https://sandbox-api.iyzipay.com'
    ).trim();

    if (!apiKey || !secretKey || !uri) {
      this.iyzipay = null;
      this.configured = false;
      return;
    }

    this.iyzipay = new Iyzipay({
      apiKey,
      secretKey,
      uri,
    });
    this.configured = true;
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

    return new Promise((resolve, reject) => {
      const request = {
        locale: Iyzipay.LOCALE.TR,
        conversationId: params.orderId,
        price: params.price.toFixed(2),
        paidPrice: params.paidPrice.toFixed(2),
        currency: params.currency || Iyzipay.CURRENCY.TRY,
        basketId: params.orderId,
        paymentGroup: Iyzipay.PAYMENT_GROUP.PRODUCT,
        callbackUrl: params.callbackUrl,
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

      client.checkoutFormInitialize.create(request, (err: any, result: any) => {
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

        if (result?.status === 'success' && token && paymentPageUrl) {
          resolve({
            status: 'SUCCESS',
            token,
            paymentPageUrl,
            checkoutFormContent:
              typeof result.checkoutFormContent === 'string'
                ? result.checkoutFormContent
                : undefined,
            rawResponse: result,
          });
        } else {
          resolve({
            status: 'FAILURE',
            errorMessage:
              result?.errorMessage || 'Ödeme formu başlatılamadı',
            rawResponse: result,
          });
        }
      });
    });
  }

  async handleCallback(
    params: PaymentCallbackParams,
  ): Promise<PaymentCallbackVerificationResult> {
    const client = this.assertConfigured();
    const token = params.token?.trim();

    if (!token) {
      return {
        status: 'FAILURE',
        orderId: '',
        transactionId: '',
        errorMessage: 'Ödeme doğrulama tokenı eksik',
      };
    }

    return new Promise((resolve, reject) => {
      client.checkoutForm.retrieve(
        {
          locale: Iyzipay.LOCALE.TR,
          token,
        },
        (err: any, result: any) => {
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
          const orderId = basketId || conversationId || '';
          const parsedPaidPrice =
            result?.paidPrice !== undefined && result?.paidPrice !== null
              ? Number(result.paidPrice)
              : undefined;
          const paymentStatus =
            typeof result?.paymentStatus === 'string'
              ? result.paymentStatus.toUpperCase()
              : undefined;
          const isVerifiedSuccess =
            result?.status === 'success' && paymentStatus === 'SUCCESS';

          resolve({
            status: isVerifiedSuccess ? 'SUCCESS' : 'FAILURE',
            paymentStatus,
            orderId,
            basketId,
            conversationId,
            transactionId:
              typeof result?.paymentId === 'string' ? result.paymentId : '',
            paidPrice: Number.isFinite(parsedPaidPrice)
              ? parsedPaidPrice
              : undefined,
            currency:
              typeof result?.currency === 'string'
                ? result.currency.toUpperCase()
                : undefined,
            errorMessage: result?.errorMessage,
            rawResponse: result,
          });
        },
      );
    });
  }
}
