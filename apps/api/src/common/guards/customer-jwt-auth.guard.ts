import {
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { CUSTOMER_SESSION_INVALID_MESSAGE } from '../../modules/storefront/auth/customer-auth.constants';

function hasNonEmptyAuthorizationHeader(context?: ExecutionContext): boolean {
  const req = context?.switchToHttp().getRequest<{
    headers?: Record<string, string | string[] | undefined>;
  }>();
  const rawAuth = req?.headers?.authorization ?? req?.headers?.Authorization;
  if (Array.isArray(rawAuth)) {
    return rawAuth.some(
      (value) => typeof value === 'string' && value.trim().length > 0,
    );
  }
  return typeof rawAuth === 'string' && rawAuth.trim().length > 0;
}

@Injectable()
export class CustomerJwtAuthGuard extends AuthGuard('jwt-customer') {
  canActivate(context: ExecutionContext) {
    return super.canActivate(context);
  }
}

@Injectable()
export class OptionalCustomerJwtAuthGuard extends AuthGuard('jwt-customer') {
  canActivate(context: ExecutionContext) {
    // Authorization başlığı yoksa misafir olarak devam et
    if (!hasNonEmptyAuthorizationHeader(context)) {
      return true;
    }
    return super.canActivate(context);
  }

  handleRequest<TUser = any>(
    err: any,
    user: any,
    _info: any,
    context?: ExecutionContext,
  ): TUser {
    // Authorization başlığı gönderildiyse geçersiz/süresi dolmuş token misafire düşmez, 401 döner
    if (hasNonEmptyAuthorizationHeader(context)) {
      if (err) {
        throw err instanceof Error
          ? err
          : new UnauthorizedException(CUSTOMER_SESSION_INVALID_MESSAGE);
      }
      if (!user) {
        throw new UnauthorizedException(CUSTOMER_SESSION_INVALID_MESSAGE);
      }
      return user;
    }

    return (user || undefined) as TUser;
  }
}
