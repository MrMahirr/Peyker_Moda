import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Test, TestingModule } from '@nestjs/testing';
import { JwtAuthGuard } from '../../common/guards';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

describe('AuthController', () => {
  let controller: AuthController;

  const mockAuthService = {
    logout: jest.fn(),
    logoutAll: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: mockAuthService }],
    }).compile();

    controller = module.get<AuthController>(AuthController);
    jest.clearAllMocks();
  });

  const getMethodGuards = (methodName: keyof AuthController): unknown[] => {
    const descriptor = Object.getOwnPropertyDescriptor(
      AuthController.prototype,
      methodName,
    );
    const guards = Reflect.getMetadata(
      GUARDS_METADATA,
      descriptor?.value as object,
    ) as unknown[] | undefined;

    return guards ?? [];
  };

  describe('logout', () => {
    it('does not require JwtAuthGuard and revokes session by refreshToken', async () => {
      expect(getMethodGuards('logout')).not.toContain(JwtAuthGuard);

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
