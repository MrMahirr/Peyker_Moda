import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Test, TestingModule } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import { JwtAuthGuard } from '../../common/guards';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import {
  REFRESH_IP_BACKSTOP_LIMIT,
  REFRESH_TOKEN_THROTTLE_LIMIT,
  REFRESH_TOKEN_THROTTLE_TTL,
  REFRESH_TOKEN_THROTTLER_NAME,
  RefreshTokenThrottlerGuard,
} from './guards/refresh-token-throttler.guard';

describe('AuthController', () => {
  let controller: AuthController;

  const mockAuthService = {
    refreshToken: jest.fn(),
    logout: jest.fn(),
    logoutAll: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [
        ThrottlerModule.forRoot([
          { name: 'default', limit: 100, ttl: 60_000 },
          { name: 'auth', limit: 5, ttl: 60_000 },
        ]),
      ],
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: mockAuthService },
        RefreshTokenThrottlerGuard,
      ],
    }).compile();

    controller = module.get<AuthController>(AuthController);
    jest.clearAllMocks();
  });

  const getMethodDescriptor = (methodName: keyof AuthController): object => {
    const descriptor = Object.getOwnPropertyDescriptor(
      AuthController.prototype,
      methodName,
    );
    return descriptor?.value as object;
  };

  const getMethodGuards = (methodName: keyof AuthController): unknown[] => {
    const guards = Reflect.getMetadata(
      GUARDS_METADATA,
      getMethodDescriptor(methodName),
    ) as unknown[] | undefined;

    return guards ?? [];
  };

  describe('refresh', () => {
    it('uses RefreshTokenThrottlerGuard, skips per-IP auth throttler, and sets IP backstop', async () => {
      const handler = getMethodDescriptor('refresh');
      const guards = getMethodGuards('refresh');

      expect(guards).not.toContain(JwtAuthGuard);
      expect(guards).toContain(RefreshTokenThrottlerGuard);
      expect(Reflect.getMetadata('THROTTLER:SKIPauth', handler)).toBe(true);
      expect(Reflect.getMetadata('THROTTLER:LIMITdefault', handler)).toBe(
        REFRESH_IP_BACKSTOP_LIMIT,
      );
      expect(Reflect.getMetadata('THROTTLER:TTLdefault', handler)).toBe(
        REFRESH_TOKEN_THROTTLE_TTL,
      );
      expect(
        Reflect.getMetadata(
          `THROTTLER:LIMIT${REFRESH_TOKEN_THROTTLER_NAME}`,
          handler,
        ),
      ).toBe(REFRESH_TOKEN_THROTTLE_LIMIT);

      const tokens = {
        accessToken: 'new-access',
        refreshToken: 'new-refresh',
        expiresIn: 900,
      };
      mockAuthService.refreshToken.mockResolvedValue(tokens);

      const result = await controller.refresh({
        refreshToken: 'session-refresh-token',
      });

      expect(mockAuthService.refreshToken).toHaveBeenCalledWith(
        'session-refresh-token',
      );
      expect(result).toEqual(tokens);
    });
  });

  describe('logout', () => {
    it('does not require JwtAuthGuard, uses RefreshTokenThrottlerGuard, and revokes session by refreshToken', async () => {
      const handler = getMethodDescriptor('logout');
      const guards = getMethodGuards('logout');

      expect(guards).not.toContain(JwtAuthGuard);
      expect(guards).toContain(RefreshTokenThrottlerGuard);
      expect(Reflect.getMetadata('THROTTLER:SKIPauth', handler)).toBe(true);
      expect(Reflect.getMetadata('THROTTLER:LIMITdefault', handler)).toBe(
        REFRESH_IP_BACKSTOP_LIMIT,
      );
      expect(
        Reflect.getMetadata(
          `THROTTLER:LIMIT${REFRESH_TOKEN_THROTTLER_NAME}`,
          handler,
        ),
      ).toBe(REFRESH_TOKEN_THROTTLE_LIMIT);

      mockAuthService.logout.mockResolvedValue(undefined);
      const result = await controller.logout({
        refreshToken: 'session-refresh-token',
      });

      expect(mockAuthService.logout).toHaveBeenCalledWith(
        'session-refresh-token',
      );
      expect(result).toEqual({ message: 'Cikis basarili' });
    });
  });

  describe('logoutAll', () => {
    it('requires JwtAuthGuard and revokes all sessions for the current user', async () => {
      expect(getMethodGuards('logoutAll')).toContain(JwtAuthGuard);

      mockAuthService.logoutAll.mockResolvedValue(undefined);
      const result = await controller.logoutAll('user-id-1');

      expect(mockAuthService.logoutAll).toHaveBeenCalledWith('user-id-1');
      expect(result).toEqual({ message: 'Tum oturumlar kapatildi' });
    });
  });
});
