import { Module } from '@nestjs/common';
import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';
import { TaxSettingsService } from './tax-settings.service';
import { ShippingSettingsService } from './shipping-settings.service';
import { PaymentSettingsService } from './payment-settings.service';
import { CompanyInfoService } from './company-info.service';
import { PrismaModule } from '../../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [SettingsController],
  providers: [
    SettingsService,
    TaxSettingsService,
    ShippingSettingsService,
    PaymentSettingsService,
    CompanyInfoService,
  ],
  exports: [
    TaxSettingsService,
    ShippingSettingsService,
    PaymentSettingsService,
    CompanyInfoService,
  ],
})
export class SettingsModule {}
