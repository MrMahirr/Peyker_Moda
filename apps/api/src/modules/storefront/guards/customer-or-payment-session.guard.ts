import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { CustomerJwtAuthGuard } from '../../../common/guards';
import {
  extractPaymentSessionHeader,
  PAYMENT_SESSION_INVALID_MESSAGE,
  PaymentSessionTokenService,
} from '../../payment/payment-session-token.service';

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
 * Ödeme durumu sorgusunda (GET /store/orders/:id/payment-status) hem giriş
 * yapmış müşteri JWT'sini hem de misafir ödeme oturumu belirtecini
 * (`X-Payment-Session`) kabul eder.
 */
@Injectable()
export class CustomerOrPaymentSessionGuard implements CanActivate {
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
