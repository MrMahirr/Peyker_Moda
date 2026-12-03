import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AuthService,
  AuthenticatedUser,
  parseDurationToSeconds,
} from './auth.service';
import { TOKEN_TYPE } from './auth.constants';

jest.mock('bcryptjs', () => ({
  compare: jest.fn(),
  hash: jest.fn(),
}));

describe('AuthService', () => {
  let service: AuthService;

  const mockUser = {
    id: 'user-id-1',
    email: 'test@example.com',
    password: 'hashed-password',
    firstName: 'Test',
    lastName: 'User',
    avatar: 'https://cdn.example.com/avatars/user-id-1.png',
    roleId: 'role-id-1',
    role: { id: 'role-id-1', name: 'admin' },
    isActive: true,
    failedLogins: 0,
    lockedUntil: null,
  };

  const mockPrismaService = {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    refreshToken: {
      findUnique: jest.fn(),
      deleteMany: jest.fn(),
      create: jest.fn(),
    },
  };

  const mockJwtService = {
    sign: jest.fn(),
    verify: jest.fn(),
  };

  const mockConfigService = {
    get: jest.fn(),
  };

  const setConfigValues = (overrides: Record<string, unknown> = {}) => {
    const values: Record<string, unknown> = {
      'app.jwtSecret': 'test-jwt-secret-long-enough-32-chars',
      'app.jwtExpiresIn': '15m',
      'app.jwtRefreshExpiresIn': '7d',
      ...overrides,
    };
    mockConfigService.get.mockImplementation(
      (key: string, defaultValue?: unknown) =>
        key in values ? values[key] : defaultValue,
    );
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: JwtService, useValue: mockJwtService },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    jest.clearAllMocks();
    setConfigValues();
  });

  describe('validateUser', () => {
    it('returns authenticated user data when credentials are valid', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);
      mockPrismaService.user.update.mockResolvedValue(mockUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      const result = await service.validateUser(
        'test@example.com',
        'password123',
      );

      expect(result).toEqual({
        id: mockUser.id,
        email: mockUser.email,
        firstName: mockUser.firstName,
        lastName: mockUser.lastName,
        avatar: mockUser.avatar,
        roleId: mockUser.roleId,
        roleName: mockUser.role.name,
      });
      expect(mockPrismaService.user.update).toHaveBeenCalledWith({
        where: { id: mockUser.id },
        data: expect.objectContaining({
          failedLogins: 0,
          lockedUntil: null,
        }),
      });
    });

    it('returns null and increments failed login count when password is invalid', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);
      mockPrismaService.user.update.mockResolvedValue(mockUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      const result = await service.validateUser(
        'test@example.com',
        'wrong-password',
      );

      expect(result).toBeNull();
      expect(mockPrismaService.user.update).toHaveBeenCalledWith({
        where: { id: mockUser.id },
        data: { failedLogins: 1 },
      });
    });

    it('throws when account is locked', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue({
        ...mockUser,
        lockedUntil: new Date(Date.now() + 60_000),
      });

      await expect(
        service.validateUser('test@example.com', 'password123'),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('login', () => {
    it('returns access and refresh tokens', async () => {
      const user: AuthenticatedUser = {
        id: mockUser.id,
        email: mockUser.email,
        firstName: mockUser.firstName,
        lastName: mockUser.lastName,
        avatar: mockUser.avatar,
        roleId: mockUser.roleId,
        roleName: mockUser.role.name,
      };
      mockJwtService.sign
        .mockReturnValueOnce('access-token')
        .mockReturnValueOnce('refresh-token');
      mockPrismaService.refreshToken.deleteMany.mockResolvedValue({ count: 0 });
      mockPrismaService.refreshToken.create.mockResolvedValue({});

      const result = await service.login(user);

      expect(result).toEqual({
        accessToken: 'access-token',
        refreshToken: 'refresh-token',
        expiresIn: 900,
      });
      expect(mockJwtService.sign).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          sub: user.id,
          email: user.email,
          roleId: user.roleId,
          roleName: user.roleName,
          type: TOKEN_TYPE.ACCESS,
        }),
      );
      expect(mockJwtService.sign).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          sub: user.id,
          type: TOKEN_TYPE.REFRESH,
        }),
        expect.any(Object),
      );
      expect(mockPrismaService.refreshToken.deleteMany).toHaveBeenCalledWith({
        where: {
          userId: user.id,
          expiresAt: { lt: expect.any(Date) },
        },
      });
      expect(mockPrismaService.refreshToken.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          token: 'refresh-token',
          userId: user.id,
        }),
      });
    });

    it('derives expiresIn from configured app.jwtExpiresIn', async () => {
      setConfigValues({ 'app.jwtExpiresIn': '30m' });
      const user: AuthenticatedUser = {
        id: mockUser.id,
        email: mockUser.email,
        firstName: mockUser.firstName,
        lastName: mockUser.lastName,
        avatar: mockUser.avatar,
        roleId: mockUser.roleId,
        roleName: mockUser.role.name,
      };
      mockJwtService.sign
        .mockReturnValueOnce('access-token')
        .mockReturnValueOnce('refresh-token');
      mockPrismaService.refreshToken.deleteMany.mockResolvedValue({ count: 0 });
      mockPrismaService.refreshToken.create.mockResolvedValue({});

      const result = await service.login(user);

      expect(result.expiresIn).toBe(1800);
    });
  });

  describe('refreshToken', () => {
    const storedToken = {
      id: 'rt-id-1',
      token: 'valid-refresh-token',
      userId: mockUser.id,
      expiresAt: new Date(Date.now() + 60_000),
    };

    it('rotates tokens and returns new access/refresh tokens with config-derived expiresIn', async () => {
      mockPrismaService.refreshToken.findUnique.mockResolvedValue(storedToken);
      mockJwtService.verify.mockReturnValue({
        sub: mockUser.id,
        type: TOKEN_TYPE.REFRESH,
      });
      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);
      mockPrismaService.refreshToken.deleteMany
        .mockResolvedValueOnce({ count: 1 })
        .mockResolvedValueOnce({ count: 0 });
      mockJwtService.sign
        .mockReturnValueOnce('new-access-token')
        .mockReturnValueOnce('new-refresh-token');
      mockPrismaService.refreshToken.create.mockResolvedValue({});

      const result = await service.refreshToken('valid-refresh-token');

      expect(result).toEqual({
        accessToken: 'new-access-token',
        refreshToken: 'new-refresh-token',
        expiresIn: 900,
      });
      expect(mockPrismaService.refreshToken.deleteMany).toHaveBeenNthCalledWith(
        1,
        {
          where: { id: storedToken.id },
        },
      );
      expect(mockPrismaService.refreshToken.deleteMany).toHaveBeenNthCalledWith(
        2,
        {
          where: {
            userId: mockUser.id,
            expiresAt: { lt: expect.any(Date) },
          },
        },
      );
      expect(mockJwtService.sign).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          sub: mockUser.id,
          type: TOKEN_TYPE.ACCESS,
        }),
      );
    });

    it('throws UnauthorizedException when refresh token is unknown', async () => {
      mockPrismaService.refreshToken.findUnique.mockResolvedValue(null);

      await expect(service.refreshToken('unknown-token')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('throws UnauthorizedException and cleans up when refresh token is expired', async () => {
      mockPrismaService.refreshToken.findUnique.mockResolvedValue({
        ...storedToken,
        expiresAt: new Date(Date.now() - 1000),
      });
      mockPrismaService.refreshToken.deleteMany.mockResolvedValue({ count: 1 });

      await expect(service.refreshToken('valid-refresh-token')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(mockPrismaService.refreshToken.deleteMany).toHaveBeenCalledWith({
        where: { id: storedToken.id },
      });
    });

    it('throws UnauthorizedException when JWT verification fails', async () => {
      mockPrismaService.refreshToken.findUnique.mockResolvedValue(storedToken);
      mockJwtService.verify.mockImplementation(() => {
        throw new Error('invalid signature');
      });

      await expect(service.refreshToken('valid-refresh-token')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('allows a legacy untyped refresh token that exists in DB for one rotation and issues typed tokens', async () => {
      mockPrismaService.refreshToken.findUnique.mockResolvedValue(storedToken);
      mockJwtService.verify.mockReturnValue({ sub: mockUser.id });
      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);
      mockPrismaService.refreshToken.deleteMany
        .mockResolvedValueOnce({ count: 1 })
        .mockResolvedValueOnce({ count: 0 });
      mockJwtService.sign
        .mockReturnValueOnce('new-access-token')
        .mockReturnValueOnce('new-refresh-token');
      mockPrismaService.refreshToken.create.mockResolvedValue({});

      const result = await service.refreshToken('valid-refresh-token');

      expect(result).toEqual({
        accessToken: 'new-access-token',
        refreshToken: 'new-refresh-token',
        expiresIn: 900,
      });
      expect(mockPrismaService.refreshToken.deleteMany).toHaveBeenNthCalledWith(
        1,
        {
          where: { id: storedToken.id },
        },
      );
      expect(mockJwtService.sign).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          sub: mockUser.id,
          type: TOKEN_TYPE.REFRESH,
        }),
        expect.any(Object),
      );
    });

    it('throws UnauthorizedException when verified token has an unexpected type', async () => {
      mockPrismaService.refreshToken.findUnique.mockResolvedValue(storedToken);
      mockJwtService.verify.mockReturnValue({
        sub: mockUser.id,
        type: 'unknown',
      });

      await expect(service.refreshToken('valid-refresh-token')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(mockPrismaService.refreshToken.deleteMany).not.toHaveBeenCalled();
    });

    it('throws UnauthorizedException when an access token is used for refresh', async () => {
      mockPrismaService.refreshToken.findUnique.mockResolvedValue(storedToken);
      mockJwtService.verify.mockReturnValue({
        sub: mockUser.id,
        type: TOKEN_TYPE.ACCESS,
      });

      await expect(service.refreshToken('valid-refresh-token')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(mockPrismaService.refreshToken.deleteMany).not.toHaveBeenCalled();
    });

    it('throws UnauthorizedException when refresh token was already consumed concurrently', async () => {
      mockPrismaService.refreshToken.findUnique.mockResolvedValue(storedToken);
      mockJwtService.verify.mockReturnValue({
        sub: mockUser.id,
        type: TOKEN_TYPE.REFRESH,
      });
      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);
      mockPrismaService.refreshToken.deleteMany.mockResolvedValue({ count: 0 });

      await expect(service.refreshToken('valid-refresh-token')).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('logout', () => {
    it('deletes the presented refresh token by token value without requiring userId', async () => {
      mockPrismaService.refreshToken.deleteMany.mockResolvedValue({ count: 1 });

      await service.logout('session-refresh-token');

      expect(mockPrismaService.refreshToken.deleteMany).toHaveBeenCalledWith({
        where: { token: 'session-refresh-token' },
      });
    });

    it('succeeds idempotently when the refresh token does not exist', async () => {
      mockPrismaService.refreshToken.deleteMany.mockResolvedValue({ count: 0 });

      await expect(
        service.logout('missing-refresh-token'),
      ).resolves.toBeUndefined();
      expect(mockPrismaService.refreshToken.deleteMany).toHaveBeenCalledWith({
        where: { token: 'missing-refresh-token' },
      });
    });
  });

  describe('logoutAll', () => {
    it('deletes all refresh tokens for the user', async () => {
      mockPrismaService.refreshToken.deleteMany.mockResolvedValue({ count: 2 });

      await service.logoutAll(mockUser.id);

      expect(mockPrismaService.refreshToken.deleteMany).toHaveBeenCalledWith({
        where: { userId: mockUser.id },
      });
    });
  });

  describe('getProfile', () => {
    it('returns authenticated user profile including avatar', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);

      const result = await service.getProfile(mockUser.id);

      expect(result).toEqual({
        id: mockUser.id,
        email: mockUser.email,
        firstName: mockUser.firstName,
        lastName: mockUser.lastName,
        avatar: mockUser.avatar,
        roleId: mockUser.roleId,
        roleName: mockUser.role.name,
      });
    });

    it('returns null avatar when user has no avatar', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue({
        ...mockUser,
        avatar: null,
      });

      const result = await service.getProfile(mockUser.id);

      expect(result.avatar).toBeNull();
    });
  });

  describe('parseDurationToSeconds', () => {
    it('parses duration strings and numbers accurately', () => {
      expect(parseDurationToSeconds('15m', 900)).toBe(900);
      expect(parseDurationToSeconds('2h', 900)).toBe(7200);
      expect(parseDurationToSeconds('7d', 900)).toBe(604800);
      expect(parseDurationToSeconds('600', 900)).toBe(600);
      expect(parseDurationToSeconds(120, 900)).toBe(120);
      expect(parseDurationToSeconds('invalid', 900)).toBe(900);
    });
  });
});
