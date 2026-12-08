import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PaymentController } from './payment.controller';
import { PaymentWebhookController } from './payment-webhook.controller';
import { PaymentService } from './payment.service';
import { PaymentSessionTokenService } from './payment-session-token.service';
import { PaymentReconciliationJob } from './payment-reconciliation.job';
import { PAYMENT_PROVIDER } from './providers/payment.provider.interface';
import {
  IyzicoPaymentProvider,
  parseEnabledInstallments,
} from './providers/iyzico.payment.provider';
import { PaymentAuthGuard } from './guards/payment-auth.guard';
import { PaymentCallbackExceptionFilter } from './filters/payment-callback-exception.filter';
import { SettingsModule } from '../settings/settings.module';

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
      provide: PAYMENT_PROVIDER,
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const timeoutRaw = configService.get<number | string>(
          'PAYMENT_PROVIDER_TIMEOUT_MS',
        );
        const timeoutMs =
          timeoutRaw !== undefined ? Number(timeoutRaw) : undefined;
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
          timeoutMs:
            timeoutMs !== undefined && Number.isFinite(timeoutMs)
              ? timeoutMs
              : undefined,
        });
      },
    },
  ],
  exports: [PaymentService, PaymentSessionTokenService, PAYMENT_PROVIDER],
})
export class PaymentModule {}
