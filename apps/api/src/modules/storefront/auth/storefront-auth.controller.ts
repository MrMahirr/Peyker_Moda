import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthThrottle } from '../../../common/decorators';
import {
  CustomerJwtAuthGuard,
  JsonContentTypeGuard,
} from '../../../common/guards';
import {
  ChangeCustomerPasswordDto,
  CustomerForgotPasswordDto,
  CustomerLoginDto,
  CustomerRegisterDto,
  CustomerResetPasswordDto,
  CustomerVerifyEmailDto,
  DeleteCustomerAccountDto,
  GoogleLoginDto,
  UpdateCustomerProfileDto,
} from '../dto';
import { AuthenticatedCustomer } from '../storefront.mappers';
import { StorefrontService } from '../storefront.service';
import { CUSTOMER_SESSION_INVALID_MESSAGE } from './customer-auth.constants';
import {
  clearCustomerRefreshCookie,
  extractCustomerRefreshCookie,
  setCustomerRefreshCookie,
} from './customer-auth-cookie.util';
import { CustomerAuthCsrfGuard } from './customer-auth-csrf.guard';
import { CustomerAuthService } from './customer-auth.service';
import {
  CustomerSessionMeta,
  CustomerSessionService,
} from './customer-session.service';

interface CustomerRequest extends Request {
  user: AuthenticatedCustomer;
}

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

@ApiTags('Storefront Auth')
@UseGuards(JsonContentTypeGuard)
@Controller('store')
export class StorefrontAuthController {
  constructor(
    private readonly customerAuthService: CustomerAuthService,
    private readonly sessionService: CustomerSessionService,
    private readonly storefrontService: StorefrontService,
  ) {}

  private extractRequestMeta(req: Request): CustomerSessionMeta {
    const rawUserAgent = req?.headers?.['user-agent'];
    const userAgent = Array.isArray(rawUserAgent)
      ? rawUserAgent[0]
      : rawUserAgent;
    return {
      ip: req?.ip || req?.socket?.remoteAddress || null,
      userAgent: userAgent ?? null,
    };
  }

  private writeRefreshCookie(res: Response, rawRefreshToken: string): void {
    setCustomerRefreshCookie(
      res,
      rawRefreshToken,
      this.sessionService.isProduction(),
      this.sessionService.getRefreshTtlDays(),
      this.sessionService.getRefreshCookiePath(),
    );
  }

  private clearRefreshCookie(res: Response): void {
    clearCustomerRefreshCookie(
      res,
      this.sessionService.isProduction(),
      this.sessionService.getRefreshCookiePath(),
    );
  }

  @Post('auth/register')
  @UseGuards(CustomerAuthCsrfGuard)
  @AuthThrottle()
  @Throttle({ auth: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Müşteri Kaydı' })
  @ApiResponse({ status: 201, description: 'Başarılı kayıt' })
  async register(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() registerDto: CustomerRegisterDto,
  ) {
    const result = await this.customerAuthService.register(
      registerDto,
      this.extractRequestMeta(req),
    );
    this.writeRefreshCookie(res, result.refreshToken);
    return {
      accessToken: result.accessToken,
      customer: result.customer,
    };
  }

  @Post('auth/login')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CustomerAuthCsrfGuard)
  @AuthThrottle()
  @Throttle({ auth: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Müşteri Girişi' })
  @ApiResponse({ status: 200, description: 'Başarılı giriş' })
  async login(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() loginDto: CustomerLoginDto,
  ) {
    const result = await this.customerAuthService.login(
      loginDto,
      this.extractRequestMeta(req),
    );
    this.writeRefreshCookie(res, result.refreshToken);
    return {
      accessToken: result.accessToken,
      customer: result.customer,
    };
  }

  @Post('auth/google')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CustomerAuthCsrfGuard)
  @AuthThrottle()
  @Throttle({ auth: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Google ile Giriş Yap / Kayıt Ol' })
  @ApiResponse({ status: 200, description: 'Başarılı Google girişi' })
  async loginGoogle(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() googleLoginDto: GoogleLoginDto,
  ) {
    const result = await this.customerAuthService.loginGoogle(
      googleLoginDto,
      this.extractRequestMeta(req),
    );
    this.writeRefreshCookie(res, result.refreshToken);
    return {
      accessToken: result.accessToken,
      customer: result.customer,
    };
  }

  @Post('auth/refresh')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CustomerAuthCsrfGuard)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Müşteri Oturumunu Yenile (Refresh Cookie)' })
  @ApiResponse({ status: 200, description: 'Oturum yenilendi' })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const rawRefreshToken = extractCustomerRefreshCookie(req);
    if (!rawRefreshToken) {
      this.clearRefreshCookie(res);
      throw new UnauthorizedException(CUSTOMER_SESSION_INVALID_MESSAGE);
    }

    try {
      const result = await this.customerAuthService.refresh(
        rawRefreshToken,
        this.extractRequestMeta(req),
      );
      if (result.refreshToken) {
        this.writeRefreshCookie(res, result.refreshToken);
      }
      return {
        accessToken: result.accessToken,
        customer: result.customer,
      };
    } catch (error) {
      // Yalnız sunulan token geçersiz/iptal/süresi dolmuşsa (401) cookie'yi temizle;
      // geçici sunucu hatalarında kullanıcının oturum cookie'si silinmez.
      if (error instanceof UnauthorizedException) {
        this.clearRefreshCookie(res);
      }
      throw error;
    }
  }

  @Post('auth/logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CustomerAuthCsrfGuard)
  @ApiOperation({ summary: 'Müşteri Çıkışı' })
  @ApiResponse({ status: 200, description: 'Çıkış başarılı' })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const rawRefreshToken = extractCustomerRefreshCookie(req);
    const result = await this.customerAuthService.logout(rawRefreshToken);
    this.clearRefreshCookie(res);
    return result;
  }

  @Post('auth/logout-all')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CustomerAuthCsrfGuard, CustomerJwtAuthGuard)
  @ApiBearerAuth('JWT-customer')
  @ApiOperation({ summary: 'Müşterinin Tüm Oturumlarını Sonlandır' })
  @ApiResponse({ status: 200, description: 'Tüm oturumlar sonlandırıldı' })
  async logoutAll(
    @Req() req: CustomerRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.customerAuthService.logoutAll(req.user.id);
    this.clearRefreshCookie(res);
    return result;
  }

  @Post('auth/password/forgot')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CustomerAuthCsrfGuard)
  @AuthThrottle()
  @Throttle({ auth: { limit: 3, ttl: FIFTEEN_MINUTES_MS } })
  @ApiOperation({
    summary: 'Şifre Sıfırlama / Hesap Etkinleştirme Bağlantısı Gönder',
  })
  @ApiResponse({ status: 200, description: 'İşlem alındı' })
  async forgotPassword(@Body() dto: CustomerForgotPasswordDto) {
    return this.customerAuthService.forgotPassword(dto);
  }

  @Post('auth/password/reset')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CustomerAuthCsrfGuard)
  @AuthThrottle()
  @Throttle({ auth: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Şifre Sıfırlama' })
  @ApiResponse({ status: 200, description: 'Şifre güncellendi' })
  async resetPassword(@Body() dto: CustomerResetPasswordDto) {
    return this.customerAuthService.resetPassword(dto);
  }

  @Post('auth/email/verify')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CustomerAuthCsrfGuard)
  @AuthThrottle()
  @Throttle({ auth: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'E-posta Doğrulama' })
  @ApiResponse({ status: 200, description: 'E-posta doğrulandı' })
  async verifyEmail(@Body() dto: CustomerVerifyEmailDto) {
    return this.customerAuthService.verifyEmail(dto);
  }

  @Post('auth/email/resend')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CustomerAuthCsrfGuard, CustomerJwtAuthGuard)
  @AuthThrottle()
  @Throttle({ auth: { limit: 3, ttl: FIFTEEN_MINUTES_MS } })
  @ApiBearerAuth('JWT-customer')
  @ApiOperation({ summary: 'Doğrulama E-postasını Tekrar Gönder' })
  @ApiResponse({ status: 200, description: 'İşlem alındı' })
  async resendVerificationEmail(@Req() req: CustomerRequest) {
    return this.customerAuthService.resendVerificationEmail(req.user.id);
  }

  @Get('auth/me')
  @UseGuards(CustomerJwtAuthGuard)
  @ApiBearerAuth('JWT-customer')
  @ApiOperation({ summary: 'Giriş Yapan Müşteri Bilgileri' })
  @ApiResponse({ status: 200, description: 'Müşteri bilgileri' })
  async getProfile(@Req() req: CustomerRequest) {
    return this.customerAuthService.getPublicProfile(req.user);
  }

  @Put('auth/profile')
  @UseGuards(CustomerJwtAuthGuard)
  @ApiBearerAuth('JWT-customer')
  @ApiOperation({ summary: 'Müşteri Profil Bilgilerini Güncelle' })
  async updateProfile(
    @Req() req: CustomerRequest,
    @Body() body: UpdateCustomerProfileDto,
  ) {
    return this.storefrontService.updateCustomerProfile(req.user.id, body);
  }

  @Put('profile/password')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CustomerJwtAuthGuard)
  @AuthThrottle()
  @ApiBearerAuth('JWT-customer')
  @ApiOperation({ summary: 'Müşteri Şifre Değiştir' })
  @ApiResponse({ status: 200, description: 'Şifre değiştirildi' })
  async changePassword(
    @Req() req: CustomerRequest,
    @Body() body: ChangeCustomerPasswordDto,
  ) {
    return this.customerAuthService.changePassword(
      req.user.id,
      req.user.sessionId,
      body,
    );
  }

  @Delete('profile')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CustomerJwtAuthGuard)
  @AuthThrottle()
  @ApiBearerAuth('JWT-customer')
  @ApiOperation({ summary: 'Müşteri Hesabını Sil (Anonimleştir)' })
  @ApiResponse({ status: 200, description: 'Hesap silindi' })
  async deleteProfile(
    @Req() req: CustomerRequest,
    @Res({ passthrough: true }) res: Response,
    @Body() body: DeleteCustomerAccountDto,
  ) {
    const result = await this.customerAuthService.deleteAccount(
      req.user.id,
      body,
      this.extractRequestMeta(req),
    );
    this.clearRefreshCookie(res);
    return result;
  }
}
