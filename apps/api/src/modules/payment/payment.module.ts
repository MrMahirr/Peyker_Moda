import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PaymentController } from './payment.controller';
import { PaymentWebhookController } from './payment-webhook.controller';
import { PaymentService } from './payment.service';
import { PaymentSessionTokenService } from './payment-session-token.service';
import { PaymentReconciliationJob } from './payment-reconciliation.job';
import { PaymentProviderRegistry } from './providers/payment-provider.registry';
import { PaytrPaymentProvider } from './providers/paytr.payment.provider';
import { DEFAULT_STOREFRONT_URL } from '../../config/env.validation';
import {
  IyzicoPaymentProvider,
  parseEnabledInstallments,
} from './providers/iyzico.payment.provider';
import { PaymentAuthGuard } from './guards/payment-auth.guard';
import { PaymentCallbackExceptionFilter } from './filters/payment-callback-exception.filter';
import { SettingsModule } from '../settings/settings.module';

/**
 * Tüm sağlayıcılar için ortak zaman aşımı (PAYMENT_PROVIDER_TIMEOUT_MS) okuması.
 * Geçersiz/eksik değerde `undefined` döner; sağlayıcı kendi varsayılanını kullanır.
 */
export function readPaymentProviderTimeoutMs(
  configService: ConfigService,
): number | undefined {
  const timeoutRaw = configService.get<number | string>(
    'PAYMENT_PROVIDER_TIMEOUT_MS',
  );
  const timeoutMs = timeoutRaw !== undefined ? Number(timeoutRaw) : undefined;
  return timeoutMs !== undefined && Number.isFinite(timeoutMs)
    ? timeoutMs
    : undefined;
}

export function createIyzicoPaymentProvider(
  configService: ConfigService,
): IyzicoPaymentProvider {
  const installmentsRaw = configService.get<string>(
    'IYZICO_ENABLED_INSTALLMENTS',
  );

  return new IyzicoPaymentProvider({
    apiKey: configService.get<string>('IYZICO_API_KEY'),
    secretKey: configService.get<string>('IYZICO_SECRET_KEY'),
    uri: configService.get<string>('IYZICO_BASE_URL'),
    enabledInstallments: installmentsRaw
      ? parseEnabledInstallments(installmentsRaw)
      : undefined,
    timeoutMs: readPaymentProviderTimeoutMs(configService),
  });
}

export function createPaytrPaymentProvider(
  configService: ConfigService,
): PaytrPaymentProvider {
  const storefrontUrl =
    configService.get<string>('STOREFRONT_URL') ??
    configService.get<string>('app.storefrontUrl') ??
    DEFAULT_STOREFRONT_URL;
  const resultUrl = new URL(
    '/odeme/sonuc',
    `${storefrontUrl.replace(/\/+$/, '')}/`,
  ).toString();
  return new PaytrPaymentProvider({
    merchantId: configService.get<string>('PAYTR_MERCHANT_ID'),
    merchantKey: configService.get<string>('PAYTR_MERCHANT_KEY'),
    merchantSalt: configService.get<string>('PAYTR_MERCHANT_SALT'),
    testMode:
      configService.get<boolean>('PAYTR_TEST_MODE') ??
      configService.get<string>('NODE_ENV') !== 'production',
    debugOn: configService.get<boolean>('PAYTR_DEBUG_ON'),
    maxInstallment: configService.get<number>('PAYTR_MAX_INSTALLMENT'),
    timeoutMs: readPaymentProviderTimeoutMs(configService),
    okUrl: resultUrl,
    failUrl: resultUrl,
  });
}

@Global()
@Module({
  imports: [SettingsModule, JwtModule.register({})],
  controllers: [PaymentController, PaymentWebhookController],
  providers: [
    PaymentService,
    PaymentSessionTokenService,
    PaymentReconciliationJob,
    PaymentAuthGuard,
    PaymentCallbackExceptionFilter,
    {
      provide: PaymentProviderRegistry,
      inject: [ConfigService],
      useFactory: (configService: ConfigService) =>
        new PaymentProviderRegistry([
          createIyzicoPaymentProvider(configService),
          createPaytrPaymentProvider(configService),
        ]),
    },
  ],
  exports: [
    PaymentService,
    PaymentSessionTokenService,
    PaymentProviderRegistry,
  ],
})
export class PaymentModule {}
