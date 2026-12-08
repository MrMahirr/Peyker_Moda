import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../../prisma/prisma.service';
import { TOKEN_TYPE } from '../auth.constants';
import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy', () => {
  let strategy: JwtStrategy;

  const mockUser = {
    id: 'user-id-1',
    email: 'test@example.com',
    firstName: 'Test',
    lastName: 'User',
    roleId: 'role-id-1',
    role: { id: 'role-id-1', name: 'admin', displayName: 'Admin' },
    isActive: true,
  };

  const mockPrismaService = {
    user: {
      findUnique: jest.fn(),
    },
  };

  const mockConfigService = {
    get: jest.fn().mockReturnValue('test-jwt-secret-long-enough-32-chars'),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockConfigService.get.mockReturnValue(
      'test-jwt-secret-long-enough-32-chars',
    );
    strategy = new JwtStrategy(
      mockConfigService as unknown as ConfigService,
      mockPrismaService as unknown as PrismaService,
    );
  });

  it('accepts a valid access token payload for an active user', async () => {
    mockPrismaService.user.findUnique.mockResolvedValue(mockUser);

    const result = await strategy.validate({
      sub: mockUser.id,
      email: mockUser.email,
      type: TOKEN_TYPE.ACCESS,
    });

    expect(result).toEqual({
      ...mockUser,
      roleName: mockUser.role.name,
    });
  });

  it('rejects refresh tokens', async () => {
    await expect(
      strategy.validate({
        sub: mockUser.id,
        type: TOKEN_TYPE.REFRESH,
      }),
    ).rejects.toThrow(UnauthorizedException);
    expect(mockPrismaService.user.findUnique).not.toHaveBeenCalled();
  });

  it('rejects tokens without a type claim (legacy refresh tokens)', async () => {
    await expect(
      strategy.validate({
        sub: mockUser.id,
      }),
    ).rejects.toThrow(UnauthorizedException);
    expect(mockPrismaService.user.findUnique).not.toHaveBeenCalled();
  });

  it('rejects tokens with an unknown type claim', async () => {
    await expect(
      strategy.validate({
        sub: mockUser.id,
        type: 'customer',
      }),
    ).rejects.toThrow(UnauthorizedException);
    expect(mockPrismaService.user.findUnique).not.toHaveBeenCalled();
  });

  it('rejects customer JWT payloads and customer tokens signed with CUSTOMER_JWT_SECRET', async () => {
    await expect(
      strategy.validate({
        sub: 'customer-1',
        typ: 'customer',
        sid: 'session-1',
      } as unknown as Parameters<JwtStrategy['validate']>[0]),
    ).rejects.toThrow(UnauthorizedException);
    expect(mockPrismaService.user.findUnique).not.toHaveBeenCalled();

    const adminSecret = 'admin-secret-at-least-32-characters-long-1111';
    const customerSecret = 'customer-secret-at-least-32-characters-long-2222';
    const customerJwtService = new JwtService({ secret: customerSecret });
    const adminJwtService = new JwtService({ secret: adminSecret });

    const customerToken = customerJwtService.sign({
      sub: 'customer-1',
      typ: 'customer',
      sid: 'session-1',
    });

    expect(() => adminJwtService.verify(customerToken)).toThrow();
  });
});
