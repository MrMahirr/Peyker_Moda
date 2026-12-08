import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnsupportedMediaTypeException,
} from '@nestjs/common';

const SAFE_HTTP_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export const JSON_CONTENT_TYPE_REQUIRED_MESSAGE =
  'İçerik türü application/json olmalıdır.';

@Injectable()
export class JsonContentTypeGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<{
      method?: string;
      headers?: Record<string, string | string[] | undefined>;
      body?: unknown;
    }>();

    const method = (req?.method || '').toUpperCase();
    if (SAFE_HTTP_METHODS.has(method)) {
      return true;
    }

    const rawContentType = req?.headers?.['content-type'];
    const contentType = Array.isArray(rawContentType)
      ? rawContentType[0]
      : rawContentType;

    if (typeof contentType === 'string' && contentType.trim().length > 0) {
      const mediaType = contentType.split(';')[0].trim().toLowerCase();
      if (mediaType !== 'application/json') {
        throw new UnsupportedMediaTypeException(
          JSON_CONTENT_TYPE_REQUIRED_MESSAGE,
        );
      }
      return true;
    }

    // Content-Type başlığı yoksa yalnızca gerçekten gövdesiz isteklere izin ver
    // (ör. gövdesiz POST /store/auth/refresh, /logout, /email/resend).
    const rawLength = req?.headers?.['content-length'];
    const contentLength = Array.isArray(rawLength) ? rawLength[0] : rawLength;
    const hasNonZeroLength =
      typeof contentLength === 'string' &&
      contentLength.trim() !== '' &&
      contentLength.trim() !== '0';

    const hasTransferEncoding = Boolean(req?.headers?.['transfer-encoding']);
    const hasParsedBody =
      req?.body !== undefined &&
      req?.body !== null &&
      (typeof req.body !== 'object' || Object.keys(req.body).length > 0);

    if (hasNonZeroLength || hasTransferEncoding || hasParsedBody) {
      throw new UnsupportedMediaTypeException(
        JSON_CONTENT_TYPE_REQUIRED_MESSAGE,
      );
    }

    return true;
  }
}
