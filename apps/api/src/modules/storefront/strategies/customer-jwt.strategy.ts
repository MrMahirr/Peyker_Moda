import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  AuthenticatedCustomer,
  CUSTOMER_AUTH_SELECT,
} from '../storefront.mappers';
import {
  CUSTOMER_JWT_TYPE,
  CUSTOMER_SESSION_INVALID_MESSAGE,
} from '../auth/customer-auth.constants';
import { isCustomerSessionExpired } from '../auth/customer-auth-cookie.util';

export interface CustomerJwtPayload {
  sub?: string;
  typ?: string;
  sid?: string;
  aud?: unknown;
}

@Injectable()
export class CustomerJwtStrategy extends PassportStrategy(
  Strategy,
  'jwt-customer',
) {
  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    const secret = configService.get<string>('app.customerJwtSecret');
    if (!secret) {
      throw new Error('CUSTOMER_JWT_SECRET yapılandırılmamış');
    }

    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: secret,
    });
  }

  async validate(payload: CustomerJwtPayload): Promise<AuthenticatedCustomer> {
    if (
      !payload ||
      payload.typ !== CUSTOMER_JWT_TYPE ||
      payload.aud !== undefined ||
      typeof payload.sub !== 'string' ||
      payload.sub.length === 0 ||
      typeof payload.sid !== 'string' ||
      payload.sid.length === 0
    ) {
      throw new UnauthorizedException('Geçersiz token tipi');
    }

    // Tek sorguda sabit oturum + güvenli müşteri projeksiyonunu çek (password hash'i okunmaz)
    const session = await this.prisma.customerSession.findUnique({
      where: { id: payload.sid },
      select: {
        id: true,
        customerId: true,
        revokedAt: true,
        expiresAt: true,
        createdAt: true,
        customer: {
          select: CUSTOMER_AUTH_SELECT,
        },
      },
    });

    const now = new Date();
    if (
      !session ||
      session.customerId !== payload.sub ||
      session.revokedAt !== null ||
      isCustomerSessionExpired(session, now)
    ) {
      throw new UnauthorizedException(CUSTOMER_SESSION_INVALID_MESSAGE);
    }

    if (!session.customer || !session.customer.isActive) {
      throw new UnauthorizedException(
        'Müşteri bulunamadı veya hesabı aktif değil',
      );
    }

    const { emailVerifiedAt, ...safeCustomer } = session.customer;

    return {
      ...safeCustomer,
      emailVerified: Boolean(emailVerifiedAt),
      sessionId: session.id,
    };
  }
}
