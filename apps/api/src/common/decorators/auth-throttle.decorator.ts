import { ExecutionContext, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

export const AUTH_THROTTLE_KEY = 'authThrottle';

/**
 * İşaretlenen handler veya controller için `auth` throttler'ını etkinleştirir.
 * İşaretlenmeyen uçlarda `auth` throttler'ı atlanır (yalnızca `default` throttler uygulanır).
 */
export const AuthThrottle = () => SetMetadata(AUTH_THROTTLE_KEY, true);

export const createAuthThrottleSkipIf =
  (reflector: Reflector) =>
  (context: ExecutionContext): boolean =>
    !reflector.getAllAndOverride<boolean>(AUTH_THROTTLE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
