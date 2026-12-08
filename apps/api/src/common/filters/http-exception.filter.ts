import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { Prisma } from '@prisma/client';

function formatHttpStatusError(status: number, fallback: string): string {
  const statusName = HttpStatus[status];
  if (typeof statusName === 'string' && statusName.length > 0) {
    return statusName
      .toLowerCase()
      .split('_')
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
  }
  return fallback;
}

const RESERVED_ERROR_RESPONSE_KEYS = new Set([
  'success',
  'error',
  'statusCode',
  'message',
  'timestamp',
  'path',
]);

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Beklenmeyen bir sunucu hatası oluştu';
    let error = 'Internal Server Error';
    let extraFields: Record<string, unknown> | undefined;

    // 1. NestJS HttExcepiton'ları
    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const exceptionResponse = exception.getResponse();
      const derivedError = formatHttpStatusError(
        status,
        exception.name || 'Error',
      );

      if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const responseObj = exceptionResponse as Record<string, unknown>;
        message =
          (responseObj.message as string | string[] | undefined) ||
          exception.message;
        error =
          (typeof responseObj.error === 'string' && responseObj.error) ||
          derivedError;

        const extras: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(responseObj)) {
          if (!RESERVED_ERROR_RESPONSE_KEYS.has(key) && value !== undefined) {
            extras[key] = value;
          }
        }
        if (Object.keys(extras).length > 0) {
          extraFields = extras;
        }
      } else {
        message =
          typeof exceptionResponse === 'string'
            ? exceptionResponse
            : exception.message;
        error = derivedError;
      }
    }
    // 2. Prisma Hataları
    else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      // Prisma P2002: Unique constraint violation
      if (exception.code === 'P2002') {
        const target = (exception.meta?.target as string[]) || [];
        status = HttpStatus.CONFLICT;
        message = `Bu kayıt (${target.join(', ')}) zaten sistemde mevcut.`;
        error = 'Conflict';
      }
      // Prisma P2025: Record not found
      else if (exception.code === 'P2025') {
        status = HttpStatus.NOT_FOUND;
        message = 'İstenen kayıt bulunamadı.';
        error = 'Not Found';
      } else {
        status = HttpStatus.BAD_REQUEST;
        message = `Veritabanı isteği reddedildi (Kod: ${exception.code})`;
        error = 'Bad Request';
      }
      this.logger.error(
        `Prisma Error ${exception.code}: ${exception.message}`,
        exception.stack,
      );
    }
    // 3. Prisma Validation Hataları (Eksik alan/yanlış tip)
    else if (exception instanceof Prisma.PrismaClientValidationError) {
      status = HttpStatus.UNPROCESSABLE_ENTITY;
      message = 'Veritabanına eksik veya hatalı formatta veri gönderildi.';
      error = 'Unprocessable Entity';
      this.logger.error(
        `Prisma Validation Error: ${exception.message}`,
        exception.stack,
      );
    }
    // 4. Standart / Beklenmeyen Hatalar
    else if (exception instanceof Error) {
      message = exception.message;
      this.logger.error(
        `Unhandled exception: ${exception.message}`,
        exception.stack,
      );
    }

    // Standardized log entry for all errors
    if (status >= 400) {
      const logMethod = status >= 500 ? 'error' : 'warn';
      this.logger[logMethod](
        `${request.method} ${request.url} ${status} - ${error}: ${JSON.stringify(message)}`,
        exception instanceof Error ? exception.stack : undefined,
      );
    }

    const errorResponse = {
      success: false,
      error,
      statusCode: status,
      message: Array.isArray(message) ? message : [message],
      ...(extraFields ?? {}),
      timestamp: new Date().toISOString(),
      path: request.url,
    };

    response.status(status).json(errorResponse);
  }
}
