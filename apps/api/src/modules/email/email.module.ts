import { Module, Global } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { LegalCoreModule } from '../legal/legal-core.module';
import { SettingsModule } from '../settings/settings.module';
import { EmailService } from './email.service';

@Global()
@Module({
  imports: [ConfigModule, SettingsModule, LegalCoreModule],
  providers: [EmailService],
  exports: [EmailService],
})
export class EmailModule {}
