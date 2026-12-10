import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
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
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import {
  PaymentService,
  type PaymentCallbackResponseMode,
} from './payment.service';
import { InitializePaymentDto, PaymentAttemptsQueryDto } from './dto';
import { PaymentAuthGuard } from './guards/payment-auth.guard';
import {
  extractCallbackErrorDetails,
  PaymentCallbackExceptionFilter,
} from './filters/payment-callback-exception.filter';
import { JwtAuthGuard, RolesGuard } from '../../common/guards';
import { Roles } from '../../common/decorators';
import { IYZICO_PROVIDER_KEY } from './providers/iyzico.payment.provider';

/** Geriye dönük uyumlu `POST /payments/callback` ucunun sağlayıcısı. */
const LEGACY_CALLBACK_PROVIDER_KEY = IYZICO_PROVIDER_KEY;

/**
 * Gövdeden yalnızca string değerleri alır. Değerler KIRPILMAZ/değiştirilmez:
 * sağlayıcı hash doğrulaması ham değerler üzerinden yapılır.
 */
function toStringRecord(body: unknown): Record<string, string> {
  const result: Record<string, string> = {};
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return result;
  }
  for (const [key, value] of Object.entries(body)) {
    if (typeof value === 'string') {
      result[key] = value;
    }
  }
  return result;
}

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
  @ApiOperation({ summary: 'Sipariş için ödeme formu başlat' })
  @ApiResponse({
    status: 200,
    description:
      'Ödeme formu referansı (token), sunum bilgisi (presentation) ve yönlendirme adresi (paymentPageUrl) döner',
  })
  async initializePayment(@Body() body: InitializePaymentDto, @Req() req: any) {
    return this.paymentService.initializePayment(
      body.orderId,
      req.ip || req.socket?.remoteAddress,
      req.user,
    );
  }

  /**
   * Geriye dönük uyumlu uç (mevcut iyzico `callbackUrl` değerleri bu adresi kullanır);
   * `callback/iyzico` ile aynı işleyiciye gider.
   */
  @Post('callback')
  @UseFilters(PaymentCallbackExceptionFilter)
  @ApiOperation({
    summary:
      'Ödeme sağlayıcı geri bildirimini doğrula (iyzico, geriye dönük uyumlu)',
  })
  @ApiResponse({
    status: 302,
    description: 'Doğrulama sonrası mağaza ödeme sonuç sayfasına yönlendirir',
  })
  @ApiResponse({
    status: 200,
    description: 'Accept: application/json isteklerinde JSON yanıt döner',
  })
  async handleCallback(
    @Body() rawBody: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.processProviderCallback(
      LEGACY_CALLBACK_PROVIDER_KEY,
      rawBody,
      req,
      res,
    );
  }

  @Post('callback/:provider')
  @UseFilters(PaymentCallbackExceptionFilter)
  @ApiOperation({ summary: 'Sağlayıcıya özel ödeme geri bildirimini doğrula' })
  @ApiParam({ name: 'provider', description: 'Ödeme sağlayıcı anahtarı' })
  @ApiResponse({
    status: 302,
    description: 'Doğrulama sonrası mağaza ödeme sonuç sayfasına yönlendirir',
  })
  @ApiResponse({
    status: 200,
    description:
      'Accept: application/json isteklerinde JSON, sunucudan sunucuya bildirimlerde düz metin OK döner',
  })
  @ApiResponse({
    status: 404,
    description: 'Bilinmeyen ödeme sağlayıcısı',
  })
  async handleProviderCallback(
    @Param('provider') providerKey: string,
    @Body() rawBody: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.processProviderCallback(providerKey, rawBody, req, res);
  }

  private async processProviderCallback(
    providerKey: string,
    rawBody: Record<string, unknown>,
    req: Request,
    res: Response,
  ) {
    const acceptHeader = String(req?.headers?.accept ?? '').toLowerCase();
    const wantsJson = acceptHeader.includes('application/json');
    let responseMode: PaymentCallbackResponseMode = 'redirect';

    try {
      // Bilinmeyen sağlayıcı burada 404 fırlatır
      responseMode = this.paymentService.getCallbackResponseMode(providerKey);

      const result = await this.paymentService.processCallback(
        providerKey,
        toStringRecord(rawBody),
        req?.headers ?? {},
        req?.ip,
      );

      if (responseMode === 'plain-ok') {
        // Kesin sonuç (doğrulanmış başarı/başarısızlık) ise OK; sonuç belirsizse sağlayıcı
        // bildirimi yeniden denesin diye 503 döner
        if (result.retryable || result.status === 'pending') {
          return res
            .status(HttpStatus.SERVICE_UNAVAILABLE)
            .type('text/plain')
            .send('RETRY');
        }
        return res.status(HttpStatus.OK).type('text/plain').send('OK');
      }

      if (wantsJson) {
        // İç amaçlı `retryable` alanı istemciye sızdırılmaz
        const { retryable, ...publicResult } = result;
        void retryable;
        return res.status(HttpStatus.OK).json(publicResult);
      }

      const redirectUrl = this.paymentService.buildCallbackRedirectUrl(result);
      return res.redirect(HttpStatus.FOUND, redirectUrl);
    } catch (error) {
      const { status, message } = extractCallbackErrorDetails(error);

      if (responseMode === 'plain-ok') {
        return res.status(status).type('text/plain').send(message);
      }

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
