import { Module } from '@nestjs/common';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';
import { SettingsModule } from '../settings/settings.module';
import { OrderNotesService } from './order-notes.service';
import { OrderNotesStorageService } from './order-notes.storage.service';
import { OrderReservationExpiryJob } from './order-reservation-expiry.job';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';

@Module({
  imports: [SettingsModule, AuditLogsModule],
  controllers: [OrdersController],
  providers: [
    OrdersService,
    OrderNotesService,
    OrderNotesStorageService,
    OrderReservationExpiryJob,
  ],
  exports: [OrdersService],
})
export class OrdersModule {}
