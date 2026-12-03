import { createHash } from 'crypto';
import { ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import {
  ThrottlerException,
  ThrottlerGuard,
  ThrottlerModule,
} from '@nestjs/throttler';
import { TOKEN_TYPE } from '../auth.constants';
import { AuthController } from '../auth.controller';
import {
  REFRESH_IP_BACKSTOP_LIMIT,
  REFRESH_TOKEN_THROTTLE_LIMIT,
  RefreshTokenThrottlerGuard,
} from './refresh-token-throttler.guard';

const JWT_SECRET = 'test-refresh-throttle-secret';

const refreshHandler = Object.getOwnPropertyDescriptor(
  AuthController.prototype,
  'refresh',
)?.value as (...args: any[]) => any;

const createMockContext = (
  req: Record<string, any>,
  handler: (...args: any[]) => any = refreshHandler,
) => {
  const headers = new Map<string, string | number>();
  const res = {
    header: jest.fn((name: string, value: string | number) => {
      headers.set(name, value);
      return res;
    }),
  };

  const context = {
    getClass: () => AuthController,
    getHandler: () => handler,
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => res,
    }),
  } as unknown as ExecutionContext;

  return { context, res, headers };
};

describe('RefreshTokenThrottlerGuard', () => {
  let moduleRef: TestingModule;
  let guard: RefreshTokenThrottlerGuard;
  let globalGuard: ThrottlerGuard;
  let jwtService: JwtService;

  beforeEach(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [
        ThrottlerModule.forRoot([
          { name: 'default', limit: 100, ttl: 60_000 },
          { name: 'auth', limit: 5, ttl: 60_000 },
        ]),
      ],
      providers: [
        RefreshTokenThrottlerGuard,
        ThrottlerGuard,
        {
          provide: JwtService,
          useValue: new JwtService({ secret: JWT_SECRET }),
        },
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) =>
              key === 'app.jwtSecret' ? JWT_SECRET : undefined,
          },
        },
      ],
    }).compile();

    await moduleRef.init();

    guard = moduleRef.get(RefreshTokenThrottlerGuard);
    globalGuard = moduleRef.get(ThrottlerGuard);
    jwtService = moduleRef.get(JwtService);
  });

  afterEach(async () => {
    await moduleRef.close();
  });

  describe('getTracker', () => {
    it('keys valid refresh tokens by verified user id across token rotations', async () => {
      const token1 = jwtService.sign(
        { sub: 'staff-1', jti: 'jti-1', type: TOKEN_TYPE.REFRESH },
        { secret: JWT_SECRET, expiresIn: '7d' },
      );
      const token2 = jwtService.sign(
        { sub: 'staff-1', jti: 'jti-2', type: TOKEN_TYPE.REFRESH },
        { secret: JWT_SECRET, expiresIn: '7d' },
      );
      const staff2Token = jwtService.sign(
        { sub: 'staff-2', jti: 'jti-3', type: TOKEN_TYPE.REFRESH },
        { secret: JWT_SECRET, expiresIn: '7d' },
      );

      const tracker1 = await (guard as any).getTracker({
        ip: '203.0.113.10',
        body: { refreshToken: token1 },
      });
      const tracker2 = await (guard as any).getTracker({
        ip: '203.0.113.10',
        body: { refreshToken: token2 },
      });
      const staff2Tracker = await (guard as any).getTracker({
        ip: '203.0.113.10',
        body: { refreshToken: staff2Token },
      });

      expect(tracker1).toBe('refresh-user:staff-1');
      expect(tracker2).toBe('refresh-user:staff-1');
      expect(staff2Tracker).toBe('refresh-user:staff-2');
    });

    it('keys unexpired legacy untyped signed refresh tokens by verified user id', async () => {
      const legacyToken = jwtService.sign(
        { sub: 'staff-legacy' },
        { secret: JWT_SECRET, expiresIn: '7d' },
      );

      expect(
        await (guard as any).getTracker({
          ip: '203.0.113.10',
          body: { refreshToken: legacyToken },
        }),
      ).toBe('refresh-user:staff-legacy');
    });

    it('hashes expired signed refresh tokens instead of keying by sub', async () => {
      const expiredToken = jwtService.sign(
        { sub: 'staff-expired', type: TOKEN_TYPE.REFRESH },
        { secret: JWT_SECRET, expiresIn: -10 },
      );

      const expiredTracker = await (guard as any).getTracker({
        ip: '203.0.113.10',
        body: { refreshToken: expiredToken },
      });

      expect(expiredTracker).toBe(
        `refresh-token:${createHash('sha256').update(expiredToken).digest('hex')}`,
      );
      expect(expiredTracker).not.toBe('refresh-user:staff-expired');
    });

    it('hashes unverifiable, non-JWT, or access tokens instead of trusting sub or leaking raw token', async () => {
      const invalidToken = 'forged-or-opaque-refresh-token';
      const accessToken = jwtService.sign(
        { sub: 'staff-1', type: TOKEN_TYPE.ACCESS },
        { secret: JWT_SECRET, expiresIn: '15m' },
      );

      const invalidTracker = await (guard as any).getTracker({
        ip: '203.0.113.10',
        body: { refreshToken: invalidToken },
      });
      const accessTracker = await (guard as any).getTracker({
        ip: '203.0.113.10',
        body: { refreshToken: accessToken },
      });

      expect(invalidTracker).toBe(
        `refresh-token:${createHash('sha256').update(invalidToken).digest('hex')}`,
      );
      expect(invalidTracker).not.toContain(invalidToken);
      expect(accessTracker).toBe(
        `refresh-token:${createHash('sha256').update(accessToken).digest('hex')}`,
      );
    });

    it('falls back to IP when refreshToken is missing or empty', async () => {
      expect(
        await (guard as any).getTracker({ ip: '203.0.113.10', body: {} }),
      ).toBe('ip:203.0.113.10');
      expect(
        await (guard as any).getTracker({
          ip: '203.0.113.10',
          body: { refreshToken: '   ' },
        }),
      ).toBe('ip:203.0.113.10');
    });
  });

  describe('canActivate', () => {
    it('isolates staff sharing one shop IP and sets Retry-After when a user exceeds limit', async () => {
      const sharedShopIp = '198.51.100.42';
      const staffAToken = jwtService.sign(
        { sub: 'staff-a', type: TOKEN_TYPE.REFRESH },
        { secret: JWT_SECRET, expiresIn: '7d' },
      );
      const staffBToken = jwtService.sign(
        { sub: 'staff-b', type: TOKEN_TYPE.REFRESH },
        { secret: JWT_SECRET, expiresIn: '7d' },
      );

      for (let i = 0; i < REFRESH_TOKEN_THROTTLE_LIMIT; i += 1) {
        const { context } = createMockContext({
          ip: sharedShopIp,
          headers: {},
          body: { refreshToken: staffAToken },
        });
        await expect(globalGuard.canActivate(context)).resolves.toBe(true);
        await expect(guard.canActivate(context)).resolves.toBe(true);
      }

      // 11th request for staff-a is rejected with 429 and standard Retry-After
      const blockedStaffA = createMockContext({
        ip: sharedShopIp,
        headers: {},
        body: { refreshToken: staffAToken },
      });
      await expect(guard.canActivate(blockedStaffA.context)).rejects.toThrow(
        ThrottlerException,
      );
      expect(blockedStaffA.headers.get('Retry-After')).toBeGreaterThan(0);

      // staff-b behind the exact same shop IP is still allowed
      const staffBCtx = createMockContext({
        ip: sharedShopIp,
        headers: {},
        body: { refreshToken: staffBToken },
      });
      await expect(globalGuard.canActivate(staffBCtx.context)).resolves.toBe(
        true,
      );
      await expect(guard.canActivate(staffBCtx.context)).resolves.toBe(true);
    });

    it('enforces the generous per-IP ceiling as a backstop on global ThrottlerGuard', async () => {
      const sharedShopIp = '198.51.100.99';

      for (let i = 0; i < REFRESH_IP_BACKSTOP_LIMIT; i += 1) {
        const { context } = createMockContext({
          ip: sharedShopIp,
          headers: {},
          body: { refreshToken: `distinct-token-${i}` },
        });
        await expect(globalGuard.canActivate(context)).resolves.toBe(true);
      }

      const overflowCtx = createMockContext({
        ip: sharedShopIp,
        headers: {},
        body: { refreshToken: 'distinct-token-overflow' },
      });
      await expect(
        globalGuard.canActivate(overflowCtx.context),
      ).rejects.toThrow(ThrottlerException);
      expect(overflowCtx.headers.get('Retry-After')).toBeGreaterThan(0);
    });
  });
});
