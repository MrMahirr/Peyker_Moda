import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  TURNSTILE_OPTIONS_KEY,
  TURNSTILE_VERIFICATION_FAILED_CODE,
  TURNSTILE_VERIFICATION_FAILED_MESSAGE,
} from './turnstile.constants';
import { TurnstileService } from './turnstile.service';

export interface TurnstileGuardOptions {
  /**
   * `true` olduğunda kimliği doğrulanmış kullanıcılar (req.user.id mevcutsa)
   * için Turnstile doğrulaması atlanır (ör. misafir checkout).
   */
  skipAuthenticated?: boolean;
  /**
   * Cloudflare Turnstile widget `action` alanı ile eşleşmesi beklenen uç nokta adı
   * (örn. `'checkout'`, `'track'`).
   */
  action?: string;
}

export const TurnstileOptions = (options: TurnstileGuardOptions) =>
  SetMetadata(TURNSTILE_OPTIONS_KEY, options);

/**
 * İstek gövdesindeki `turnstileToken` alanını Cloudflare Turnstile ile doğrular.
 * `OptionalCustomerJwtAuthGuard` sonrasında kullanıldığında `skipAuthenticated: true`
 * seçeneği ile yalnızca misafir isteklerde zorunlu tutulabilir.
 */
@Injectable()
export class TurnstileGuard implements CanActivate {
  constructor(
    private readonly turnstileService: TurnstileService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const options =
      this.reflector.getAllAndOverride<TurnstileGuardOptions>(
        TURNSTILE_OPTIONS_KEY,
        [context.getHandler(), context.getClass()],
      ) ?? {};

    const req = context.switchToHttp().getRequest<{
      user?: { id?: string } | null;
      body?: Record<string, unknown> | null;
      headers?: Record<string, string | string[] | undefined>;
      ip?: string;
      socket?: { remoteAddress?: string };
    }>();

    if (options.skipAuthenticated && req?.user?.id) {
      return true;
    }

    const rawToken =
      req?.body && typeof req.body === 'object'
        ? req.body.turnstileToken
        : undefined;
    const token = typeof rawToken === 'string' ? rawToken : undefined;
    const remoteIp =
      typeof this.turnstileService.resolveRemoteIp === 'function'
        ? this.turnstileService.resolveRemoteIp(req)
        : req?.ip || req?.socket?.remoteAddress;

    const result = await this.turnstileService.verify(
      token,
      remoteIp,
      options.action,
    );
    if (!result.success) {
      throw new ForbiddenException({
        code: TURNSTILE_VERIFICATION_FAILED_CODE,
        message: TURNSTILE_VERIFICATION_FAILED_MESSAGE,
      });
    }

    return true;
  }
}
