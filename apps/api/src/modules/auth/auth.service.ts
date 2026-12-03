import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import {
  DEFAULT_JWT_EXPIRES_IN,
  DEFAULT_JWT_REFRESH_EXPIRES_IN,
} from '../../config/env.validation';
import { RegisterDto } from './dto';
import {
  TOKEN_TYPE,
  isLegacyUntypedRefreshTokenPayload,
  isRefreshTokenPayload,
} from './auth.constants';

export const DEFAULT_JWT_EXPIRES_IN_SECONDS = 900; // 15m
export const DEFAULT_JWT_REFRESH_EXPIRES_IN_SECONDS = 7 * 24 * 60 * 60; // 7d

export function parseDurationToSeconds(
  duration: string | number | undefined,
  fallbackSeconds: number,
): number {
  if (typeof duration === 'number') {
    return Number.isFinite(duration) && duration > 0
      ? Math.floor(duration)
      : fallbackSeconds;
  }

  if (typeof duration !== 'string') {
    return fallbackSeconds;
  }

  const trimmed = duration.trim();
  if (!trimmed) {
    return fallbackSeconds;
  }

  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) && parsed > 0
      ? Math.floor(parsed)
      : fallbackSeconds;
  }

  const match = trimmed.match(
    /^(\d+(?:\.\d+)?)\s*(ms|msecs?|milliseconds?|s|secs?|seconds?|m|mins?|minutes?|h|hrs?|hours?|d|days?|w|weeks?|y|yrs?|years?)$/i,
  );

  if (!match) {
    return fallbackSeconds;
  }

  const value = Number(match[1]);
  const unit = match[2].toLowerCase();

  if (!Number.isFinite(value) || value <= 0) {
    return fallbackSeconds;
  }

  let seconds: number;
  if (
    unit === 'ms' ||
    unit.startsWith('msec') ||
    unit.startsWith('millisecond')
  ) {
    seconds = value / 1000;
  } else if (unit === 's' || unit.startsWith('sec')) {
    seconds = value;
  } else if (unit === 'm' || unit.startsWith('min')) {
    seconds = value * 60;
  } else if (unit === 'h' || unit.startsWith('hr') || unit.startsWith('hour')) {
    seconds = value * 3600;
  } else if (unit === 'd' || unit.startsWith('day')) {
    seconds = value * 86400;
  } else if (unit === 'w' || unit.startsWith('week')) {
    seconds = value * 604800;
  } else if (unit === 'y' || unit.startsWith('yr') || unit.startsWith('year')) {
    seconds = value * 31557600;
  } else {
    return fallbackSeconds;
  }

  const floored = Math.floor(seconds);
  return floored > 0 ? floored : fallbackSeconds;
}

export interface TokenPayload {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  avatar: string | null;
  roleId: string;
  roleName: string;
}

const MAX_FAILED_LOGINS = 5;
const LOCKOUT_MINUTES = 15;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private configService: ConfigService,
  ) {}

  /**
   * Kullanıcı email ve şifresini doğrular (hesap kilitleme dahil)
   */
  async validateUser(
    email: string,
    password: string,
  ): Promise<AuthenticatedUser | null> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { role: true },
    });

    if (!user || !user.isActive) {
      return null;
    }

    // Hesap kilitli mi kontrol et
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const remainingMinutes = Math.ceil(
        (user.lockedUntil.getTime() - Date.now()) / 60000,
      );
      throw new ForbiddenException(
        `Hesabınız kilitli. ${remainingMinutes} dakika sonra tekrar deneyin.`,
      );
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      // Başarısız giriş sayacını artır
      const failedLogins = user.failedLogins + 1;
      const updateData: Record<string, unknown> = { failedLogins };

      if (failedLogins >= MAX_FAILED_LOGINS) {
        const lockUntil = new Date();
        lockUntil.setMinutes(lockUntil.getMinutes() + LOCKOUT_MINUTES);
        updateData.lockedUntil = lockUntil;
        this.logger.warn(
          `Hesap kilitlendi: ${email} (${MAX_FAILED_LOGINS} başarısız deneme)`,
        );
      }

      await this.prisma.user.update({
        where: { id: user.id },
        data: updateData,
      });

      return null;
    }

    // Başarılı giriş — sayacı sıfırla
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLogins: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
    });

    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      avatar: user.avatar ?? null,
      roleId: user.roleId,
      roleName: user.role.name,
    };
  }

  /**
   * Kullanıcı girişi - Access ve Refresh token döner
   */
  async login(user: AuthenticatedUser): Promise<TokenPayload> {
    const payload = {
      sub: user.id,
      email: user.email,
      roleId: user.roleId,
      roleName: user.roleName,
      type: TOKEN_TYPE.ACCESS,
    };

    const accessToken = this.jwtService.sign(payload);
    const refreshToken = await this.generateRefreshToken(user.id);
    const accessExpiresIn = this.configService.get<string | number>(
      'app.jwtExpiresIn',
      DEFAULT_JWT_EXPIRES_IN,
    );
    const expiresIn = parseDurationToSeconds(
      accessExpiresIn,
      DEFAULT_JWT_EXPIRES_IN_SECONDS,
    );

    this.logger.log('Kullanıcı giriş yaptı', {
      email: user.email,
      userId: user.id,
    });

    return {
      accessToken,
      refreshToken,
      expiresIn,
    };
  }

  /**
   * Yeni kullanıcı kaydı
   */
  async register(registerDto: RegisterDto): Promise<AuthenticatedUser> {
    const existingUser = await this.prisma.user.findUnique({
      where: { email: registerDto.email },
    });

    if (existingUser) {
      throw new ConflictException('Bu email adresi zaten kullanılıyor');
    }

    const hashedPassword = await bcrypt.hash(registerDto.password, 12);

    // Varsayılan rol: staff
    let roleId = registerDto.roleId;
    if (!roleId) {
      const staffRole = await this.prisma.role.findUnique({
        where: { name: 'staff' },
      });
      roleId = staffRole?.id || '';
    }

    const user = await this.prisma.user.create({
      data: {
        email: registerDto.email,
        password: hashedPassword,
        firstName: registerDto.firstName,
        lastName: registerDto.lastName,
        phone: registerDto.phone,
        roleId,
      },
      include: { role: true },
    });

    this.logger.log(`Yeni kullanıcı oluşturuldu: ${user.email}`);

    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      avatar: user.avatar ?? null,
      roleId: user.roleId,
      roleName: user.role.name,
    };
  }

  /**
   * Refresh token ile yeni access token al
   */
  async refreshToken(refreshToken: string): Promise<TokenPayload> {
    const storedToken = await this.prisma.refreshToken.findUnique({
      where: { token: refreshToken },
    });

    if (!storedToken || storedToken.expiresAt < new Date()) {
      if (storedToken) {
        await this.prisma.refreshToken.deleteMany({
          where: { id: storedToken.id },
        });
      }
      throw new UnauthorizedException(
        'Geçersiz veya süresi dolmuş refresh token',
      );
    }

    try {
      const payload = this.jwtService.verify<{ sub?: string; type?: string }>(
        refreshToken,
        {
          secret: this.configService.get<string>('app.jwtSecret'),
        },
      );
      if (
        payload?.sub !== storedToken.userId ||
        (!isRefreshTokenPayload(payload) &&
          !isLegacyUntypedRefreshTokenPayload(payload))
      ) {
        throw new UnauthorizedException(
          'Geçersiz veya süresi dolmuş refresh token',
        );
      }
    } catch {
      throw new UnauthorizedException(
        'Geçersiz veya süresi dolmuş refresh token',
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { id: storedToken.userId },
      include: { role: true },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException(
        'Kullanıcı bulunamadı veya hesabı aktif değil',
      );
    }

    // Eski refresh token'ı atomik olarak sil
    const deleted = await this.prisma.refreshToken.deleteMany({
      where: { id: storedToken.id },
    });
    if (deleted.count === 0) {
      throw new UnauthorizedException(
        'Geçersiz veya süresi dolmuş refresh token',
      );
    }

    return this.login({
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      avatar: user.avatar ?? null,
      roleId: user.roleId,
      roleName: user.role.name,
    });
  }

  /**
   * Çıkış yap - Verilen refresh token'ı sil
   */
  async logout(refreshToken: string): Promise<void> {
    const deleted = await this.prisma.refreshToken.deleteMany({
      where: { token: refreshToken },
    });

    if (deleted.count > 0) {
      this.logger.log('Kullanıcı oturumu kapatıldı');
    }
  }

  /**
   * Tüm oturumlardan çıkış yap - Kullanıcının tüm refresh token'larını sil
   */
  async logoutAll(userId: string): Promise<void> {
    await this.prisma.refreshToken.deleteMany({
      where: { userId },
    });

    this.logger.log(`Kullanıcının tüm oturumları kapatıldı: ${userId}`);
  }

  /**
   * Refresh token oluştur ve kaydet
   */
  private async generateRefreshToken(userId: string): Promise<string> {
    const refreshExpiresIn = this.configService.get<string | number>(
      'app.jwtRefreshExpiresIn',
      DEFAULT_JWT_REFRESH_EXPIRES_IN,
    );
    const token = this.jwtService.sign(
      { sub: userId, jti: randomUUID(), type: TOKEN_TYPE.REFRESH },
      {
        secret: this.configService.get<string>('app.jwtSecret'),
        expiresIn: refreshExpiresIn as any,
      },
    );

    await this.prisma.refreshToken.deleteMany({
      where: {
        userId,
        expiresAt: { lt: new Date() },
      },
    });

    const refreshExpiresInSeconds = parseDurationToSeconds(
      refreshExpiresIn,
      DEFAULT_JWT_REFRESH_EXPIRES_IN_SECONDS,
    );
    const expiresAt = new Date(Date.now() + refreshExpiresInSeconds * 1000);

    await this.prisma.refreshToken.create({
      data: { token, userId, expiresAt },
    });

    return token;
  }

  /**
   * Kullanıcı bilgilerini getir
   */
  async getProfile(userId: string): Promise<AuthenticatedUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { role: true },
    });

    if (!user) {
      throw new UnauthorizedException('Kullanıcı bulunamadı');
    }

    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      avatar: user.avatar ?? null,
      roleId: user.roleId,
      roleName: user.role.name,
    };
  }

  /**
   * Profil bilgilerini güncelle
   */
  async updateProfile(
    userId: string,
    data: { firstName?: string; lastName?: string; email?: string },
  ): Promise<AuthenticatedUser> {
    if (data.email) {
      const existingUser = await this.prisma.user.findFirst({
        where: {
          email: data.email,
          NOT: { id: userId },
        },
      });

      if (existingUser) {
        throw new ConflictException('Bu email adresi zaten kullanılıyor');
      }
    }

    const user = await this.prisma.user.update({
      where: { id: userId },
      data,
      include: { role: true },
    });

    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      avatar: user.avatar ?? null,
      roleId: user.roleId,
      roleName: user.role.name,
    };
  }

  /**
   * Şifre değiştir
   */
  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new UnauthorizedException('Kullanıcı bulunamadı');
    }

    const isPasswordValid = await bcrypt.compare(
      currentPassword,
      user.password,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException('Mevcut şifre hatalı');
    }

    const hashedPassword = await bcrypt.hash(newPassword, 12);

    await this.prisma.user.update({
      where: { id: userId },
      data: { password: hashedPassword },
    });

    return { message: 'Şifre güncellendi' };
  }
}
