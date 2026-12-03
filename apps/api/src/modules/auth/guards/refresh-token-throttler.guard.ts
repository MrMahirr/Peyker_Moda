import { createHash } from 'crypto';
import { ExecutionContext, Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import {
  InjectThrottlerOptions,
  InjectThrottlerStorage,
  ThrottlerGuard,
} from '@nestjs/throttler';
import type {
  ThrottlerLimitDetail,
  ThrottlerModuleOptions,
  ThrottlerStorage,
} from '@nestjs/throttler';
import {
  isLegacyUntypedRefreshTokenPayload,
  isRefreshTokenPayload,
} from '../auth.constants';

export const REFRESH_TOKEN_THROTTLER_NAME = 'refresh-token';
export const REFRESH_TOKEN_THROTTLE_LIMIT = 10;
export const REFRESH_TOKEN_THROTTLE_TTL = 60_000;
export const REFRESH_IP_BACKSTOP_LIMIT = 120;
export const THROTTLER_ERROR_MESSAGE =
  'Çok fazla istek gönderildi. Lütfen biraz sonra tekrar deneyin.';

@Injectable()
export class RefreshTokenThrottlerGuard extends ThrottlerGuard {
  protected override errorMessage = THROTTLER_ERROR_MESSAGE;
  constructor(
    @InjectThrottlerOptions() options: ThrottlerModuleOptions,
    @InjectThrottlerStorage() storageService: ThrottlerStorage,
    reflector: Reflector,
    @Optional() private readonly jwtService?: JwtService,
    @Optional() private readonly configService?: ConfigService,
  ) {
    super(options, storageService, reflector);
  }

  override async onModuleInit(): Promise<void> {
    await super.onModuleInit();
    // Enforce only the token/user-keyed bucket here; the global ThrottlerGuard
    // enforces the generous per-IP `default` backstop and skips `auth`.
    this.throttlers = [
      {
        name: REFRESH_TOKEN_THROTTLER_NAME,
        limit: REFRESH_TOKEN_THROTTLE_LIMIT,
        ttl: REFRESH_TOKEN_THROTTLE_TTL,
      },
    ];
  }

  protected override async getTracker(
    req: Record<string, any>,
  ): Promise<string> {
    const rawToken = req?.body?.refreshToken;
    if (typeof rawToken === 'string') {
      const refreshToken = rawToken.trim();
      if (refreshToken.length > 0) {
        const userId = this.extractVerifiedUserId(refreshToken);
        if (userId) {
          return `refresh-user:${userId}`;
        }

        const tokenHash = createHash('sha256')
          .update(refreshToken)
          .digest('hex');
        return `refresh-token:${tokenHash}`;
      }
    }

    const ip = await super.getTracker(req);
    return `ip:${ip || 'unknown'}`;
  }

  protected override async throwThrottlingException(
    context: ExecutionContext,
    throttlerLimitDetail: ThrottlerLimitDetail,
  ): Promise<void> {
    const { res } = this.getRequestResponse(context);
    if (res && typeof res.header === 'function') {
      res.header('Retry-After', throttlerLimitDetail.timeToBlockExpire);
    }

    await super.throwThrottlingException(context, throttlerLimitDetail);
  }

  private extractVerifiedUserId(refreshToken: string): string | null {
    if (!this.jwtService) {
      return null;
    }

    const secret = this.configService?.get<string>('app.jwtSecret');
    try {
      const payload = this.jwtService.verify<{ sub?: unknown; type?: unknown }>(
        refreshToken,
        secret ? { secret } : undefined,
      );

      if (
        typeof payload?.sub === 'string' &&
        payload.sub.length > 0 &&
        (isRefreshTokenPayload(payload) ||
          isLegacyUntypedRefreshTokenPayload(payload))
      ) {
        return payload.sub;
      }
    } catch {
      // Unverifiable, expired, or non-JWT refresh token — fall back to token hash
    }

    return null;
  }
}
