import { Module } from '@nestjs/common';
import { PaymentController } from './payment.controller';
import { PaymentService } from './payment.service';
import { PrismaService } from '../../prisma/prisma.service';
import { PAYMENT_PROVIDER } from './providers/payment.provider.interface';
import { IyzicoPaymentProvider } from './providers/iyzico.payment.provider';
import { PaymentAuthGuard } from './guards/payment-auth.guard';
import { PaymentCallbackExceptionFilter } from './filters/payment-callback-exception.filter';

@Module({
  controllers: [PaymentController],
  providers: [
    PaymentService,
    PrismaService,
    PaymentAuthGuard,
    PaymentCallbackExceptionFilter,
    {
      provide: PAYMENT_PROVIDER,
      useFactory: () => new IyzicoPaymentProvider(),
    },
  ],
  exports: [PaymentService],
})
export class PaymentModule {}
