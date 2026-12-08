import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { CustomerJwtAuthGuard, JwtAuthGuard } from '../../../common/guards';
import {
  extractPaymentSessionHeader,
  PAYMENT_SESSION_INVALID_MESSAGE,
  PaymentSessionTokenService,
} from '../payment-session-token.service';

function hasNonEmptyAuthorizationHeader(
  headers?: Record<string, string | string[] | undefined>,
): boolean {
  const rawAuth = headers?.authorization ?? headers?.Authorization;
  if (Array.isArray(rawAuth)) {
    return rawAuth.some(
      (value) => typeof value === 'string' && value.trim().length > 0,
    );
  }
  return typeof rawAuth === 'string' && rawAuth.trim().length > 0;
}

/**
 * Ödeme başlatma uç noktasında üç aktör türünü doğrular:
 * 1. Yetkili personel (Authorization: Bearer <staff-jwt>)
 * 2. Giriş yapmış mağaza müşterisi (Authorization: Bearer <customer-jwt>)
 * 3. Misafir ödeme oturumu (X-Payment-Session: <payment-session-jwt>)
 */
@Injectable()
export class PaymentAuthGuard implements CanActivate {
  private readonly staffGuard = new JwtAuthGuard();
  private readonly customerGuard = new CustomerJwtAuthGuard();

  constructor(
    private readonly paymentSessionTokenService: PaymentSessionTokenService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<{
      headers?: Record<string, string | string[] | undefined>;
      user?: unknown;
    }>();

    if (hasNonEmptyAuthorizationHeader(req?.headers)) {
      try {
        const staffAuthorized = await this.staffGuard.canActivate(context);
        if (staffAuthorized) {
          return true;
        }
      } catch {
        // Müşteri JWT stratejisi ile devam et
      }

      return (await this.customerGuard.canActivate(context)) as boolean;
    }

    const paymentSessionToken = extractPaymentSessionHeader(req?.headers);
    if (paymentSessionToken) {
      req.user = this.paymentSessionTokenService.verify(paymentSessionToken);
      return true;
    }

    throw new UnauthorizedException(PAYMENT_SESSION_INVALID_MESSAGE);
  }
}
