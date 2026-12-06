import { Module } from '@nestjs/common';
import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';
import { TaxSettingsService } from './tax-settings.service';
import { ShippingSettingsService } from './shipping-settings.service';
import { PaymentSettingsService } from './payment-settings.service';
import { PrismaModule } from '../../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [SettingsController],
  providers: [
    SettingsService,
    TaxSettingsService,
    ShippingSettingsService,
    PaymentSettingsService,
  ],
  exports: [
    TaxSettingsService,
    ShippingSettingsService,
    PaymentSettingsService,
  ],
})
export class SettingsModule {}
