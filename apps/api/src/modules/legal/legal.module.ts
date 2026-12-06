import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module';
import { StorefrontModule } from '../storefront/storefront.module';
import { LegalCoreModule } from './legal-core.module';
import { LegalController } from './legal.controller';
import { LegalService } from './legal.service';

@Module({
  imports: [SettingsModule, LegalCoreModule, StorefrontModule],
  controllers: [LegalController],
  providers: [LegalService],
  exports: [LegalService, LegalCoreModule],
})
export class LegalModule {}
