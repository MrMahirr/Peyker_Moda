import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import {
  CUSTOMER_AUTH_CSRF_HEADER,
  CUSTOMER_AUTH_CSRF_VALUE,
  CUSTOMER_CSRF_HEADER_INVALID_MESSAGE,
} from './customer-auth.constants';

@Injectable()
export class CustomerAuthCsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<{
      headers?: Record<string, string | string[] | undefined>;
    }>();
    const headerValue = req?.headers?.[CUSTOMER_AUTH_CSRF_HEADER];

    if (headerValue !== CUSTOMER_AUTH_CSRF_VALUE) {
      throw new ForbiddenException(CUSTOMER_CSRF_HEADER_INVALID_MESSAGE);
    }

    return true;
  }
}
