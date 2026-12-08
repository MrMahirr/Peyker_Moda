import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

export const PAYMENT_SESSION_HEADER = 'x-payment-session';
export const PAYMENT_SESSION_JWT_TYPE = 'payment-session';
export const PAYMENT_SESSION_JWT_AUDIENCE = 'payment-session';
export const PAYMENT_SESSION_TOKEN_TTL = '30m';
export const PAYMENT_SESSION_INVALID_MESSAGE =
  'Geçersiz veya süresi dolmuş ödeme oturumu.';

export interface PaymentSessionActor {
  kind: 'payment-session';
  orderId: string;
}

export interface PaymentSessionJwtPayload {
  sub?: unknown;
  typ?: unknown;
  aud?: unknown;
  iat?: number;
  exp?: number;
}

export function isPaymentSessionActor(
  actor: unknown,
): actor is PaymentSessionActor {
  if (!actor || typeof actor !== 'object') {
    return false;
  }
  const candidate = actor as { kind?: unknown; orderId?: unknown };
  return (
    candidate.kind === 'payment-session' &&
    typeof candidate.orderId === 'string' &&
    candidate.orderId.length > 0
  );
}

export function extractPaymentSessionHeader(
  headers?: Record<string, string | string[] | undefined>,
): string | null {
  if (!headers) {
    return null;
  }

  const raw = headers[PAYMENT_SESSION_HEADER] ?? headers['X-Payment-Session'];

  if (raw === undefined) {
    return null;
  }

  if (Array.isArray(raw)) {
    throw new UnauthorizedException(PAYMENT_SESSION_INVALID_MESSAGE);
  }

  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

@Injectable()
export class PaymentSessionTokenService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  private getSecret(): string {
    const secret =
      this.configService.get<string>('app.customerJwtSecret') ||
      this.configService.get<string>('CUSTOMER_JWT_SECRET');
    if (!secret) {
      throw new Error('CUSTOMER_JWT_SECRET yapılandırılmamış');
    }
    return secret;
  }

  sign(orderId: string): string {
    const normalizedOrderId = typeof orderId === 'string' ? orderId.trim() : '';
    if (!normalizedOrderId) {
      throw new Error('Ödeme oturumu için geçerli bir sipariş kimliği gerekli');
    }

    return this.jwtService.sign(
      {
        sub: normalizedOrderId,
        typ: PAYMENT_SESSION_JWT_TYPE,
      },
      {
        secret: this.getSecret(),
        audience: PAYMENT_SESSION_JWT_AUDIENCE,
        expiresIn: PAYMENT_SESSION_TOKEN_TTL,
      },
    );
  }

  verify(token: string): PaymentSessionActor {
    const trimmed = typeof token === 'string' ? token.trim() : '';
    if (!trimmed) {
      throw new UnauthorizedException(PAYMENT_SESSION_INVALID_MESSAGE);
    }

    let payload: PaymentSessionJwtPayload;
    try {
      payload = this.jwtService.verify<PaymentSessionJwtPayload>(trimmed, {
        secret: this.getSecret(),
        audience: PAYMENT_SESSION_JWT_AUDIENCE,
      });
    } catch {
      throw new UnauthorizedException(PAYMENT_SESSION_INVALID_MESSAGE);
    }

    if (
      !payload ||
      typeof payload !== 'object' ||
      payload.typ !== PAYMENT_SESSION_JWT_TYPE ||
      payload.aud !== PAYMENT_SESSION_JWT_AUDIENCE ||
      typeof payload.sub !== 'string' ||
      payload.sub.trim().length === 0
    ) {
      throw new UnauthorizedException(PAYMENT_SESSION_INVALID_MESSAGE);
    }

    return {
      kind: 'payment-session',
      orderId: payload.sub.trim(),
    };
  }
}
