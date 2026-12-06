import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { PaymentService } from './payment.service';

@ApiTags('Payment')
@Controller('payments/webhook')
export class PaymentWebhookController {
  constructor(private readonly paymentService: PaymentService) {}

  @Post('iyzico')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'İyzico ödeme webhook bildirimini al ve doğrula' })
  @ApiResponse({
    status: 200,
    description: 'Webhook alındı ve doğrulama işlendi',
  })
  @ApiResponse({
    status: 401,
    description: 'Webhook imzası doğrulanamadı',
  })
  async handleIyzicoWebhook(
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Body() body: Record<string, unknown>,
    @Req() req?: Request,
  ): Promise<{ received: true }> {
    return this.paymentService.handleWebhook(headers, body, req?.ip);
  }
}
