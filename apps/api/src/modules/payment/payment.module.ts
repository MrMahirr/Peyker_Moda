import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PaymentController } from './payment.controller';
import { PaymentWebhookController } from './payment-webhook.controller';
import { PaymentService } from './payment.service';
import { PaymentSessionTokenService } from './payment-session-token.service';
import { PaymentReconciliationJob } from './payment-reconciliation.job';
import { PaymentProviderRegistry } from './providers/payment-provider.registry';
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
