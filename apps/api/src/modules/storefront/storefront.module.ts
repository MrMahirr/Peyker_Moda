import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import type { JwtModuleOptions } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { DEFAULT_CUSTOMER_JWT_EXPIRES_IN } from '../../config/env.validation';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';
import { StorefrontController } from './storefront.controller';
import { StorefrontService } from './storefront.service';
import { OrderTrackingOtpService } from './order-tracking-otp.service';
import { CustomerOrPaymentSessionGuard } from './guards/customer-or-payment-session.guard';
import { CampaignsModule } from '../campaigns/campaigns.module';
import { InvoicesModule } from '../invoices/invoices.module';
import { ReturnsModule } from '../returns/returns.module';
import { CustomerJwtStrategy } from './strategies/customer-jwt.strategy';
import { PageHeaderStorageService } from '../banners/page-header.storage.service';
import { BannerStorageService } from '../banners/banner.storage.service';
import { PriceListsModule } from '../price-lists/price-lists.module';
import { CollectionsModule } from '../collections/collections.module';
import { PaymentModule } from '../payment/payment.module';
import { SettingsModule } from '../settings/settings.module';
import { LegalCoreModule } from '../legal/legal-core.module';
import { OrdersModule } from '../orders/orders.module';
import { JsonContentTypeGuard } from '../../common/guards';
import { CustomerAuthCsrfGuard } from './auth/customer-auth-csrf.guard';
import { CustomerAuthCleanupJob } from './auth/customer-auth-cleanup.job';
import { CustomerSessionService } from './auth/customer-session.service';
import { CustomerAuthTokenService } from './auth/customer-auth-token.service';
import { CustomerAuthService } from './auth/customer-auth.service';
import { StorefrontAuthController } from './auth/storefront-auth.controller';

type JwtExpiresIn = NonNullable<
  NonNullable<JwtModuleOptions['signOptions']>['expiresIn']
>;

@Module({
  imports: [
    AuditLogsModule,
    CampaignsModule,
    InvoicesModule,
    ReturnsModule,
    PriceListsModule,
    CollectionsModule,
    PaymentModule,
    SettingsModule,
    LegalCoreModule,
    OrdersModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const secret = config.get<string>('app.customerJwtSecret');
        if (!secret) {
          throw new Error('CUSTOMER_JWT_SECRET yapılandırılmamış');
        }
        return {
          secret,
          signOptions: {
            expiresIn: (config.get<string>('app.customerJwtExpiresIn') ||
              DEFAULT_CUSTOMER_JWT_EXPIRES_IN) as JwtExpiresIn,
          },
        };
      },
    }),
  ],
  controllers: [StorefrontAuthController, StorefrontController],
  providers: [
    StorefrontService,
    OrderTrackingOtpService,
    CustomerOrPaymentSessionGuard,
    CustomerSessionService,
    CustomerAuthTokenService,
    CustomerAuthService,
    CustomerAuthCsrfGuard,
    JsonContentTypeGuard,
    CustomerAuthCleanupJob,
    CustomerJwtStrategy,
    PageHeaderStorageService,
    BannerStorageService,
  ],
  exports: [
    StorefrontService,
    OrderTrackingOtpService,
    CustomerAuthService,
    CustomerSessionService,
  ],
})
export class StorefrontModule {}
