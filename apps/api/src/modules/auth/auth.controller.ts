import {
  Controller,
  Post,
  Body,
  Get,
  UseGuards,
  HttpCode,
  HttpStatus,
  Patch,
} from '@nestjs/common';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { AuthService } from './auth.service';
import {
  LoginDto,
  LogoutDto,
  RegisterDto,
  RefreshTokenDto,
  UpdateProfileDto,
  ChangePasswordDto,
} from './dto';
import { LocalAuthGuard, JwtAuthGuard } from '../../common/guards';
import { AuthThrottle, CurrentUser, Roles } from '../../common/decorators';
import {
  REFRESH_IP_BACKSTOP_LIMIT,
  REFRESH_TOKEN_THROTTLE_LIMIT,
  REFRESH_TOKEN_THROTTLE_TTL,
  REFRESH_TOKEN_THROTTLER_NAME,
  RefreshTokenThrottlerGuard,
} from './guards/refresh-token-throttler.guard';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @AuthThrottle()
  @Throttle({ auth: { limit: 5, ttl: 60000 } })
  @UseGuards(LocalAuthGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Kullanici girisi' })
  @ApiResponse({ status: 200, description: 'Basarili giris' })
  @ApiResponse({ status: 401, description: 'Gecersiz kimlik bilgileri' })
  async login(@CurrentUser() user: any, @Body() loginDto: LoginDto) {
    return this.authService.login(user);
  }

  @Post('register')
  @AuthThrottle()
  @Throttle({ auth: { limit: 5, ttl: 60000 } })
  @UseGuards(JwtAuthGuard)
  @Roles('admin', 'manager')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Yeni kullanici olustur (Admin/Manager)' })
  @ApiResponse({ status: 201, description: 'Kullanici olusturuldu' })
  @ApiResponse({ status: 409, description: 'Email zaten kullaniliyor' })
  async register(@Body() registerDto: RegisterDto) {
    return this.authService.register(registerDto);
  }

  @Post('refresh')
  @SkipThrottle({ auth: true })
  @Throttle({
    default: {
      limit: REFRESH_IP_BACKSTOP_LIMIT,
      ttl: REFRESH_TOKEN_THROTTLE_TTL,
    },
    [REFRESH_TOKEN_THROTTLER_NAME]: {
      limit: REFRESH_TOKEN_THROTTLE_LIMIT,
      ttl: REFRESH_TOKEN_THROTTLE_TTL,
    },
  })
  @UseGuards(RefreshTokenThrottlerGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Access token yenile' })
  @ApiResponse({ status: 200, description: 'Token yenilendi' })
  @ApiResponse({ status: 401, description: 'Gecersiz refresh token' })
  async refresh(@Body() refreshTokenDto: RefreshTokenDto) {
    return this.authService.refreshToken(refreshTokenDto.refreshToken);
  }

  @Post('logout')
  @SkipThrottle({ auth: true })
  @Throttle({
    default: {
      limit: REFRESH_IP_BACKSTOP_LIMIT,
      ttl: REFRESH_TOKEN_THROTTLE_TTL,
    },
    [REFRESH_TOKEN_THROTTLER_NAME]: {
      limit: REFRESH_TOKEN_THROTTLE_LIMIT,
      ttl: REFRESH_TOKEN_THROTTLE_TTL,
    },
  })
  @UseGuards(RefreshTokenThrottlerGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cikis yap (refresh token ile)' })
  @ApiResponse({ status: 200, description: 'Basarili cikis' })
  async logout(@Body() logoutDto: LogoutDto) {
    await this.authService.logout(logoutDto.refreshToken);
    return { message: 'Cikis basarili' };
  }

  @Post('logout-all')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Tum oturumlardan cikis yap' })
  @ApiResponse({ status: 200, description: 'Tum oturumlar kapatildi' })
  async logoutAll(@CurrentUser('id') userId: string) {
    await this.authService.logoutAll(userId);
    return { message: 'Tum oturumlar kapatildi' };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Mevcut kullanici bilgisi' })
  @ApiResponse({ status: 200, description: 'Kullanici bilgisi' })
  async getProfile(@CurrentUser('id') userId: string) {
    return this.authService.getProfile(userId);
  }

  @Get('profile')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Profil bilgisi (alias)' })
  async getProfileAlias(@CurrentUser('id') userId: string) {
    return this.authService.getProfile(userId);
  }

  @Patch('profile')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Profil bilgilerini guncelle' })
  async updateProfile(
    @CurrentUser('id') userId: string,
    @Body() updateDto: UpdateProfileDto,
  ) {
    return this.authService.updateProfile(userId, updateDto);
  }

  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Sifre degistir' })
  async changePassword(
    @CurrentUser('id') userId: string,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.authService.changePassword(
      userId,
      dto.currentPassword,
      dto.newPassword,
    );
  }
}
