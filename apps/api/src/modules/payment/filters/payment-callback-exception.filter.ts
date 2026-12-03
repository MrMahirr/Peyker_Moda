import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { PaymentService } from '../payment.service';

export function extractCallbackErrorDetails(exception: unknown): {
  status: number;
  message: string;
} {
  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const response = exception.getResponse();
    if (typeof response === 'string' && response.trim()) {
      return { status, message: response.trim() };
    }
    if (typeof response === 'object' && response !== null) {
      const rawMessage = (response as { message?: string | string[] }).message;
      if (Array.isArray(rawMessage) && rawMessage.length > 0) {
        return { status, message: String(rawMessage[0]) };
      }
      if (typeof rawMessage === 'string' && rawMessage.trim()) {
        return { status, message: rawMessage.trim() };
      }
    }
    return {
      status,
      message: exception.message || 'Ödeme işlemi doğrulanamadı',
    };
  }

  return {
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'Ödeme işlemi doğrulanırken bir hata oluştu',
  };
}

/**
 * Ödeme geri bildirimi (POST /payments/callback) için rota bazlı istisna filtresi.
 * Global ValidationPipe 400, sağlayıcı yapılandırılmamış 503 veya beklenmeyen
 * hatalarda tarayıcı isteklerine ham JSON yerine mağaza sonuç sayfasına 302
 * yönlendirme döner; Accept: application/json isteklerinde JSON yanıtını korur.
 */
@Injectable()
@Catch()
export class PaymentCallbackExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(PaymentCallbackExceptionFilter.name);

  constructor(private readonly paymentService: PaymentService) {}

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<Request>();
    const response = ctx.getResponse<Response>();

    const { status, message } = extractCallbackErrorDetails(exception);

    this.logger.warn(
      `Ödeme callback hatası yakalandı (${status}): ${message}`,
    );

    const acceptHeader = String(request?.headers?.accept ?? '').toLowerCase();
    if (acceptHeader.includes('application/json')) {
      return response.status(status).json({
        status: 'failure',
        statusCode: status,
        message,
      });
    }

    const redirectUrl = this.paymentService.buildCallbackRedirectUrl({
      status: 'failure',
      message,
    });
    return response.redirect(HttpStatus.FOUND, redirectUrl);
  }
}
