import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpStatus,
  Post,
  Query,
  Req,
  Res,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { PaymentService } from './payment.service';
import {
  InitializePaymentDto,
  PaymentAttemptsQueryDto,
  PaymentCallbackDto,
} from './dto';
import { PaymentAuthGuard } from './guards/payment-auth.guard';
import {
  extractCallbackErrorDetails,
  PaymentCallbackExceptionFilter,
} from './filters/payment-callback-exception.filter';
import { JwtAuthGuard, RolesGuard } from '../../common/guards';
import { Roles } from '../../common/decorators';

@ApiTags('Payment')
@Controller('payments')
export class PaymentController {
  constructor(private readonly paymentService: PaymentService) {}

  @Get('config')
  @ApiOperation({ summary: 'Ödeme yöntemleri yapılandırma durumunu getir' })
  @ApiResponse({
    status: 200,
    description: 'Kartlı ödeme etkinliği bilgisini döner',
  })
  async getConfig() {
    return this.paymentService.getPaymentConfig();
  }

  @Get('attempts')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'manager')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary:
      'Ödeme denemelerini listele (varsayılan: iade bekleyen / işlenen denemeler)',
  })
  @ApiResponse({
    status: 200,
    description: 'Sayfalanmış ödeme denemesi listesi döner',
  })
  async listAttempts(@Query() query: PaymentAttemptsQueryDto) {
    return this.paymentService.listAttempts(query);
  }

  @Post('initialize')
  @UseGuards(PaymentAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Sipariş için İyzico Checkout Form ödemesi başlat' })
  @ApiResponse({
    status: 200,
    description: 'Ödeme formu token ve yönlendirme adresi döner',
  })
  async initializePayment(@Body() body: InitializePaymentDto, @Req() req: any) {
    return this.paymentService.initializePayment(
      body.orderId,
      req.ip || req.socket?.remoteAddress,
      req.user,
    );
  }

  @Post('callback')
  @UseFilters(PaymentCallbackExceptionFilter)
  @ApiOperation({ summary: 'Ödeme sağlayıcı geri bildirimini doğrula' })
  @ApiResponse({
    status: 302,
    description: 'Doğrulama sonrası mağaza ödeme sonuç sayfasına yönlendirir',
  })
  @ApiResponse({
    status: 200,
    description: 'Accept: application/json isteklerinde JSON yanıt döner',
  })
  async handleCallback(
    @Body() rawBody: Partial<PaymentCallbackDto> & Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const acceptHeader = String(req?.headers?.accept ?? '').toLowerCase();
    const wantsJson = acceptHeader.includes('application/json');

    try {
      const token =
        typeof rawBody?.token === 'string' ? rawBody.token.trim() : '';

      if (!token) {
        throw new BadRequestException('Ödeme doğrulama tokenı zorunludur');
      }

      const result = await this.paymentService.processCallback(
        { token },
        req?.ip,
      );

      if (wantsJson) {
        return res.status(HttpStatus.OK).json(result);
      }

      const redirectUrl = this.paymentService.buildCallbackRedirectUrl(result);
      return res.redirect(HttpStatus.FOUND, redirectUrl);
    } catch (error) {
      const { status, message } = extractCallbackErrorDetails(error);

      if (wantsJson) {
        return res.status(status).json({
          status: 'failure',
          statusCode: status,
          message,
        });
      }

      const redirectUrl = this.paymentService.buildCallbackRedirectUrl({
        status: 'failure',
        message,
      });
      return res.redirect(HttpStatus.FOUND, redirectUrl);
    }
  }
}
