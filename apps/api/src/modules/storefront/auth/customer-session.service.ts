import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { buildCustomerRefreshCookiePath } from '../../../config/app.config';
import {
  DEFAULT_API_PREFIX,
  DEFAULT_CUSTOMER_REFRESH_TTL_DAYS,
} from '../../../config/env.validation';
import {
  CUSTOMER_AUTH_SELECT,
  PublicCustomer,
  toPublicCustomer,
} from '../storefront.mappers';
import {
  CUSTOMER_JWT_TYPE,
  CUSTOMER_REFRESH_REUSE_MESSAGE,
  CUSTOMER_SESSION_INVALID_MESSAGE,
  CUSTOMER_SESSION_MAX_AGE_MS,
  REFRESH_REUSE_GRACE_MS,
} from './customer-auth.constants';
import {
  generateOpaqueToken,
  hashOpaqueToken,
  isCustomerSessionExpired,
  sanitizeUserAgent,
} from './customer-auth-cookie.util';

const DAY_MS = 24 * 60 * 60 * 1000;

const CUSTOMER_SESSION_ROTATION_SELECT = {
  id: true,
  customerId: true,
  refreshTokenHash: true,
  previousTokenHash: true,
  rotatedAt: true,
  displacedTokenHash: true,
  displacedAt: true,
  expiresAt: true,
  revokedAt: true,
  createdAt: true,
  userAgent: true,
  ip: true,
  customer: {
    select: CUSTOMER_AUTH_SELECT,
  },
} as const;

export interface CustomerSessionMeta {
  userAgent?: string | null;
  ip?: string | null;
}

export interface IssuedCustomerSession {
  sessionId: string;
  accessToken: string;
  refreshToken: string;
}

export interface RotatedCustomerSession {
  sessionId: string;
  accessToken: string;
  refreshToken: string | null;
  customer: PublicCustomer;
}

type SessionRotationRow = Prisma.CustomerSessionGetPayload<{
  select: typeof CUSTOMER_SESSION_ROTATION_SELECT;
}>;

@Injectable()
export class CustomerSessionService {
  private readonly logger = new Logger(CustomerSessionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  getRefreshTtlDays(): number {
    const configured = this.configService.get<number>(
      'app.customerRefreshTtlDays',
    );
    if (
      typeof configured === 'number' &&
      Number.isInteger(configured) &&
      configured > 0
    ) {
      return configured;
    }
    return DEFAULT_CUSTOMER_REFRESH_TTL_DAYS;
  }

  isProduction(): boolean {
    return (
      this.configService.get<string>('app.nodeEnv') === 'production' ||
      this.configService.get<string>('NODE_ENV') === 'production'
    );
  }

  getRefreshCookiePath(): string {
    const explicitPath = this.configService.get<string>(
      'app.customerRefreshCookiePath',
    );
    if (typeof explicitPath === 'string' && explicitPath.trim().length > 0) {
      return explicitPath.trim();
    }
    const apiPrefix =
      this.configService.get<string>('app.apiPrefix') ??
      this.configService.get<string>('API_PREFIX') ??
      DEFAULT_API_PREFIX;
    return buildCustomerRefreshCookiePath(apiPrefix);
  }

  signAccessToken(customerId: string, sessionId: string): string {
    return this.jwtService.sign({
      sub: customerId,
      typ: CUSTOMER_JWT_TYPE,
      sid: sessionId,
    });
  }

  /**
   * Şifre hash'ini belleğe çekmeden müşterinin şifresi olup olmadığını türetir.
   */
  async hasCustomerPassword(customerId: string): Promise<boolean> {
    const count = await this.prisma.customer.count({
      where: {
        id: customerId,
        password: { not: null },
      },
    });
    return count > 0;
  }

  private isWithinGraceWindow(timestamp: Date | null, now: Date): boolean {
    if (!timestamp) {
      return false;
    }
    const elapsedMs = now.getTime() - timestamp.getTime();
    return elapsedMs >= 0 && elapsedMs <= REFRESH_REUSE_GRACE_MS;
  }

  private hasMatchingUserAgent(
    storedUserAgent: string | null,
    requestUserAgent?: string | null,
  ): boolean {
    const normalizedRequestUa = sanitizeUserAgent(requestUserAgent);
    return (
      storedUserAgent !== null &&
      normalizedRequestUa !== null &&
      storedUserAgent === normalizedRequestUa
    );
  }

  private computeNextExpiresAt(createdAt: Date, now: Date): Date {
    const ttlDays = this.getRefreshTtlDays();
    const slidingExpiresMs = now.getTime() + ttlDays * DAY_MS;
    const absoluteMaxMs = createdAt.getTime() + CUSTOMER_SESSION_MAX_AGE_MS;
    return new Date(Math.min(slidingExpiresMs, absoluteMaxMs));
  }

  /**
   * Grace penceresi içinde önceki token sunulduğunda yalnızca istek User-Agent'ı
   * oturumun kayıtlı userAgent değeriyle eşleşiyorsa atomik koşullu güncellemeyle
   * yeni refresh token üretir ve eski aktif token'ı displacedTokenHash alanında
   * saklar; previousTokenHash değiştirilmez ve rotatedAt uzatılmaz.
   * User-Agent uyuşmuyorsa yalnızca erişim token'ı dönülür (cookie değiştirilmez).
   */
  private async rotateWithinGraceWindow(
    session: SessionRotationRow,
    previousTokenHash: string,
    now: Date,
    meta?: CustomerSessionMeta,
  ): Promise<RotatedCustomerSession> {
    if (!this.hasMatchingUserAgent(session.userAgent, meta?.userAgent)) {
      this.logger.warn(
        `Grace penceresinde farklı User-Agent ile yenileme isteği; yalnızca erişim token'ı dönüldü (customerId=${session.customerId}, sessionId=${session.id})`,
      );
      const hasPassword = await this.hasCustomerPassword(session.customerId);
      return {
        sessionId: session.id,
        accessToken: this.signAccessToken(session.customerId, session.id),
        refreshToken: null,
        customer: toPublicCustomer({ ...session.customer, hasPassword }),
      };
    }

    const newRawRefreshToken = generateOpaqueToken();
    const newRefreshTokenHash = hashOpaqueToken(newRawRefreshToken);
    const newExpiresAt = this.computeNextExpiresAt(session.createdAt, now);
    const graceCutoff = new Date(now.getTime() - REFRESH_REUSE_GRACE_MS);

    const claimed = await this.prisma.customerSession.updateMany({
      where: {
        id: session.id,
        previousTokenHash,
        refreshTokenHash: session.refreshTokenHash,
        revokedAt: null,
        rotatedAt: { gte: graceCutoff },
      },
      data: {
        refreshTokenHash: newRefreshTokenHash,
        displacedTokenHash: session.refreshTokenHash,
        displacedAt: now,
        expiresAt: newExpiresAt,
        lastUsedAt: now,
        ip: meta?.ip ?? session.ip,
      },
    });

    if (claimed.count === 0) {
      throw new UnauthorizedException(CUSTOMER_SESSION_INVALID_MESSAGE);
    }

    const hasPassword = await this.hasCustomerPassword(session.customerId);
    return {
      sessionId: session.id,
      accessToken: this.signAccessToken(session.customerId, session.id),
      refreshToken: newRawRefreshToken,
      customer: toPublicCustomer({ ...session.customer, hasPassword }),
    };
  }

  async createSession(
    customerId: string,
    meta?: CustomerSessionMeta,
  ): Promise<IssuedCustomerSession> {
    const now = new Date();
    const ttlDays = this.getRefreshTtlDays();
    const expiresAt = new Date(now.getTime() + ttlDays * DAY_MS);
    const rawRefreshToken = generateOpaqueToken();
    const refreshTokenHash = hashOpaqueToken(rawRefreshToken);

    const session = await this.prisma.customerSession.create({
      data: {
        customerId,
        refreshTokenHash,
        expiresAt,
        userAgent: sanitizeUserAgent(meta?.userAgent),
        ip: meta?.ip ?? null,
        lastUsedAt: now,
      },
      select: { id: true },
    });

    const accessToken = this.signAccessToken(customerId, session.id);

    return {
      sessionId: session.id,
      accessToken,
      refreshToken: rawRefreshToken,
    };
  }

  async rotateSession(
    rawRefreshToken: string,
    meta?: CustomerSessionMeta,
  ): Promise<RotatedCustomerSession> {
    const tokenHash = hashOpaqueToken(rawRefreshToken);
    const session = await this.prisma.customerSession.findFirst({
      where: {
        OR: [
          { refreshTokenHash: tokenHash },
          { previousTokenHash: tokenHash },
          { displacedTokenHash: tokenHash },
        ],
      },
      select: CUSTOMER_SESSION_ROTATION_SELECT,
    });

    if (!session) {
      throw new UnauthorizedException(CUSTOMER_SESSION_INVALID_MESSAGE);
    }

    const now = new Date();

    if (session.revokedAt !== null) {
      throw new UnauthorizedException(CUSTOMER_SESSION_INVALID_MESSAGE);
    }

    if (isCustomerSessionExpired(session, now)) {
      await this.revokeSession(session.id, now);
      throw new UnauthorizedException(CUSTOMER_SESSION_INVALID_MESSAGE);
    }

    if (!session.customer || !session.customer.isActive) {
      await this.revokeSession(session.id, now);
      throw new UnauthorizedException(CUSTOMER_SESSION_INVALID_MESSAGE);
    }

    // Sunulan token önceki (döndürülmüş) hash ile eşleşiyorsa grace penceresini değerlendir
    if (session.previousTokenHash === tokenHash) {
      if (this.isWithinGraceWindow(session.rotatedAt, now)) {
        return this.rotateWithinGraceWindow(session, tokenHash, now, meta);
      }

      await this.revokeSession(session.id, now);
      this.logger.warn(
        `Refresh token yeniden kullanımı tespit edildi (grace penceresi dışı); oturum iptal edildi (customerId=${session.customerId}, sessionId=${session.id})`,
      );
      throw new UnauthorizedException(CUSTOMER_REFRESH_REUSE_MESSAGE);
    }

    // Sunulan token grace sırasında yerinden edilmiş (displaced) hash ile eşleşiyorsa:
    // grace içinde iyi huylu sekme yarışı (iptalsiz 401), dışında yeniden kullanım (oturum iptali)
    if (session.displacedTokenHash === tokenHash) {
      if (this.isWithinGraceWindow(session.displacedAt, now)) {
        throw new UnauthorizedException(CUSTOMER_SESSION_INVALID_MESSAGE);
      }

      await this.revokeSession(session.id, now);
      this.logger.warn(
        `Yerinden edilmiş refresh token yeniden kullanımı tespit edildi (grace penceresi dışı); oturum iptal edildi (customerId=${session.customerId}, sessionId=${session.id})`,
      );
      throw new UnauthorizedException(CUSTOMER_REFRESH_REUSE_MESSAGE);
    }

    // Aktif refresh token: sabit oturum satırında atomik koşullu güncelleme
    const newRawRefreshToken = generateOpaqueToken();
    const newRefreshTokenHash = hashOpaqueToken(newRawRefreshToken);
    const newExpiresAt = this.computeNextExpiresAt(session.createdAt, now);

    const claimed = await this.prisma.customerSession.updateMany({
      where: {
        id: session.id,
        refreshTokenHash: tokenHash,
        revokedAt: null,
      },
      data: {
        refreshTokenHash: newRefreshTokenHash,
        previousTokenHash: tokenHash,
        rotatedAt: now,
        displacedTokenHash: null,
        displacedAt: null,
        expiresAt: newExpiresAt,
        lastUsedAt: now,
        userAgent: sanitizeUserAgent(meta?.userAgent) ?? session.userAgent,
        ip: meta?.ip ?? session.ip,
      },
    });

    if (claimed.count === 0) {
      // Eşzamanlı yarışta kaybeden taraf: güncel satırı yeniden okuyup grace yoluna düş
      const latest = await this.prisma.customerSession.findUnique({
        where: { id: session.id },
        select: CUSTOMER_SESSION_ROTATION_SELECT,
      });

      const recheckNow = new Date();
      if (
        !latest ||
        latest.revokedAt !== null ||
        isCustomerSessionExpired(latest, recheckNow) ||
        !latest.customer ||
        !latest.customer.isActive
      ) {
        throw new UnauthorizedException(CUSTOMER_SESSION_INVALID_MESSAGE);
      }

      if (
        latest.previousTokenHash === tokenHash &&
        this.isWithinGraceWindow(latest.rotatedAt, recheckNow)
      ) {
        return this.rotateWithinGraceWindow(
          latest,
          tokenHash,
          recheckNow,
          meta,
        );
      }

      // Diğer sekmenin grace rotasyonu bu token'ı yerinden ettiyse ve displacedAt
      // grace penceresi içindeyse iyi huylu sekme yarışı olarak oturumu iptal etmeden 401 dön.
      if (
        latest.displacedTokenHash === tokenHash &&
        this.isWithinGraceWindow(latest.displacedAt, recheckNow)
      ) {
        throw new UnauthorizedException(CUSTOMER_SESSION_INVALID_MESSAGE);
      }

      await this.revokeSession(latest.id, recheckNow);
      this.logger.warn(
        `Eşzamanlı refresh token yeniden kullanımı tespit edildi; oturum iptal edildi (customerId=${latest.customerId}, sessionId=${latest.id})`,
      );
      throw new UnauthorizedException(CUSTOMER_REFRESH_REUSE_MESSAGE);
    }

    const hasPassword = await this.hasCustomerPassword(session.customerId);
    const accessToken = this.signAccessToken(session.customerId, session.id);

    return {
      sessionId: session.id,
      accessToken,
      refreshToken: newRawRefreshToken,
      customer: toPublicCustomer({ ...session.customer, hasPassword }),
    };
  }

  async revokeSession(
    sessionId: string,
    now: Date = new Date(),
  ): Promise<void> {
    await this.prisma.customerSession.updateMany({
      where: {
        id: sessionId,
        revokedAt: null,
      },
      data: {
        revokedAt: now,
      },
    });
  }

  async revokeByRefreshToken(rawRefreshToken?: string | null): Promise<void> {
    if (!rawRefreshToken) {
      return;
    }
    const tokenHash = hashOpaqueToken(rawRefreshToken);
    await this.prisma.customerSession.updateMany({
      where: {
        OR: [
          { refreshTokenHash: tokenHash },
          { previousTokenHash: tokenHash },
          { displacedTokenHash: tokenHash },
        ],
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });
  }

  async revokeAllForCustomer(
    customerId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const db = tx ?? this.prisma;
    await db.customerSession.updateMany({
      where: {
        customerId,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });
  }

  async revokeAllExcept(
    customerId: string,
    currentSessionId?: string | null,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const db = tx ?? this.prisma;
    await db.customerSession.updateMany({
      where: {
        customerId,
        revokedAt: null,
        ...(currentSessionId ? { id: { not: currentSessionId } } : {}),
      },
      data: {
        revokedAt: new Date(),
      },
    });
  }

  async deleteAllForCustomer(
    customerId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const db = tx ?? this.prisma;
    await db.customerSession.deleteMany({
      where: { customerId },
    });
  }
}
