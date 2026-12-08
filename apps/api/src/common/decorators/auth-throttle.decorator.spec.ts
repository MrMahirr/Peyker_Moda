import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import {
  ThrottlerException,
  ThrottlerGuard,
  ThrottlerModule,
} from '@nestjs/throttler';
import {
  AUTH_THROTTLE_KEY,
  createAuthThrottleSkipIf,
} from './auth-throttle.decorator';
import { StorefrontController } from '../../modules/storefront/storefront.controller';
import { StorefrontAuthController } from '../../modules/storefront/auth/storefront-auth.controller';
import { AuthController } from '../../modules/auth/auth.controller';

const createMockContext = (
  controllerClass: new (...args: any[]) => any,
  handlerName: string,
  ip = '203.0.113.55',
): ExecutionContext => {
  const handler = Object.getOwnPropertyDescriptor(
    controllerClass.prototype,
    handlerName,
  )?.value as (...args: any[]) => any;

  const res = {
    header: jest.fn().mockReturnThis(),
  };

  return {
    getClass: () => controllerClass,
    getHandler: () => handler,
    switchToHttp: () => ({
      getRequest: () => ({ ip, headers: {} }),
      getResponse: () => res,
    }),
  } as unknown as ExecutionContext;
};

describe('AuthThrottle decorator & scoped auth throttler (A5)', () => {
  let moduleRef: TestingModule;
  let guard: ThrottlerGuard;

  beforeEach(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [
        ThrottlerModule.forRootAsync({
          inject: [Reflector],
          useFactory: (reflector: Reflector) => ({
            throttlers: [
              { name: 'default', limit: 100, ttl: 60_000 },
              {
                name: 'auth',
                limit: 5,
                ttl: 60_000,
                skipIf: createAuthThrottleSkipIf(reflector),
              },
            ],
          }),
        }),
      ],
      providers: [ThrottlerGuard],
    }).compile();

    await moduleRef.init();
    guard = moduleRef.get(ThrottlerGuard);
  });

  afterEach(async () => {
    await moduleRef.close();
  });

  it('skips the 5/min auth throttler on non-auth routes such as product detail', async () => {
    const ctx = createMockContext(StorefrontController, 'getProductBySlug');

    for (let i = 0; i < 10; i += 1) {
      await expect(guard.canActivate(ctx)).resolves.toBe(true);
    }
  });

  it('enforces the 5/min auth throttler on @AuthThrottle-decorated storefront register', async () => {
    const ctx = createMockContext(StorefrontAuthController, 'register');

    for (let i = 0; i < 5; i += 1) {
      await expect(guard.canActivate(ctx)).resolves.toBe(true);
    }

    await expect(guard.canActivate(ctx)).rejects.toThrow(ThrottlerException);
  });

  it('marks storefront auth endpoints and admin login/register with @AuthThrottle()', () => {
    const authHandlers = [
      StorefrontAuthController.prototype.login,
      StorefrontAuthController.prototype.register,
      StorefrontAuthController.prototype.loginGoogle,
      StorefrontAuthController.prototype.forgotPassword,
      StorefrontAuthController.prototype.resetPassword,
      StorefrontAuthController.prototype.verifyEmail,
      StorefrontAuthController.prototype.resendVerificationEmail,
      StorefrontAuthController.prototype.changePassword,
      StorefrontAuthController.prototype.deleteProfile,
      AuthController.prototype.login,
      AuthController.prototype.register,
    ];

    for (const handler of authHandlers) {
      expect(Reflect.getMetadata(AUTH_THROTTLE_KEY, handler)).toBe(true);
    }

    expect(
      Reflect.getMetadata(
        AUTH_THROTTLE_KEY,
        StorefrontAuthController.prototype.refresh,
      ),
    ).toBeUndefined();

    expect(
      Reflect.getMetadata(
        AUTH_THROTTLE_KEY,
        StorefrontController.prototype.getProductBySlug,
      ),
    ).toBeUndefined();
    expect(
      Reflect.getMetadata(
        AUTH_THROTTLE_KEY,
        StorefrontController.prototype.requestOrderTrackCode,
      ),
    ).toBeUndefined();
    expect(
      Reflect.getMetadata(
        'THROTTLER:SKIPauth',
        StorefrontController.prototype.requestOrderTrackCode,
      ),
    ).toBeUndefined();
  });
});
