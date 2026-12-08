import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
import { PrismaService } from '../../../prisma/prisma.service';
import { DEFAULT_STOREFRONT_URL } from '../../../config/env.validation';
import {
  buildTurkishPhoneLookupVariants,
  normalizeEmail,
  normalizeTurkishPhone,
} from '../../../common/utils';
import { AuditLogsService } from '../../audit-logs/audit-logs.service';
import { EmailService } from '../../email/email.service';
import {
  ChangeCustomerPasswordDto,
  CustomerForgotPasswordDto,
  CustomerLoginDto,
  CustomerRegisterDto,
  CustomerResetPasswordDto,
  CustomerVerifyEmailDto,
  DeleteCustomerAccountDto,
  GoogleLoginDto,
} from '../dto';
import {
  GOOGLE_ACCOUNT_ALREADY_LINKED_MESSAGE,
  GOOGLE_EMAIL_LINKED_TO_OTHER_ACCOUNT_MESSAGE,
  REGISTER_FAILED_MESSAGE,
} from '../storefront.constants';
import {
  AuthenticatedCustomer,
  PublicCustomer,
  toPublicCustomer,
} from '../storefront.mappers';
import {
  ACCOUNT_DELETE_BLOCKING_ORDER_STATUSES,
  ACCOUNT_DELETE_BLOCKING_RETURN_STATUSES,
  CUSTOMER_AUTH_TOKEN_TYPE,
  CUSTOMER_CURRENT_PASSWORD_INVALID_MESSAGE,
  CUSTOMER_DELETE_BLOCKED_MESSAGE,
  CUSTOMER_DELETE_CONFIRMATION,
  CUSTOMER_DELETE_CONFIRMATION_INVALID_MESSAGE,
  CUSTOMER_DELETE_PASSWORD_INVALID_MESSAGE,
  CUSTOMER_DELETE_PASSWORD_REQUIRED_MESSAGE,
  CUSTOMER_EMAIL_VERIFY_TOKEN_INVALID_MESSAGE,
  CUSTOMER_LOGIN_DUMMY_BCRYPT_HASH,
  CUSTOMER_LOGIN_INVALID_MESSAGE,
  CUSTOMER_NO_PASSWORD_MESSAGE,
  CUSTOMER_REGISTER_EMAIL_CONFLICT_MESSAGE,
  CUSTOMER_RESET_TOKEN_INVALID_MESSAGE,
  EMAIL_VERIFY_TOKEN_TTL_MS,
  PASSWORD_RESET_EMAIL_MAX_PER_WINDOW,
  PASSWORD_RESET_EMAIL_WINDOW_MS,
  PASSWORD_RESET_TOKEN_TTL_MS,
} from './customer-auth.constants';
import {
  normalizeCustomerDeleteConfirmation,
  sanitizeUserAgent,
} from './customer-auth-cookie.util';
import { CustomerAuthTokenService } from './customer-auth-token.service';
import {
  CustomerSessionMeta,
  CustomerSessionService,
} from './customer-session.service';

export interface CustomerAuthResult {
  accessToken: string;
  refreshToken: string;
  customer: PublicCustomer;
}

export interface CustomerRefreshResult {
  accessToken: string;
  refreshToken: string | null;
  customer: PublicCustomer;
}

@Injectable()
export class CustomerAuthService {
  private readonly logger = new Logger(CustomerAuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly emailService: EmailService,
    private readonly sessionService: CustomerSessionService,
    private readonly tokenService: CustomerAuthTokenService,
    @Optional()
    private readonly auditLogsService?: AuditLogsService,
  ) {}

  private getStorefrontUrl(): string {
    const configured =
      this.configService.get<string>('app.storefrontUrl') ||
      this.configService.get<string>('STOREFRONT_URL') ||
      DEFAULT_STOREFRONT_URL;
    return configured.trim().replace(/\/+$/, '');
  }

  private buildEmailVerifyLink(rawToken: string): string {
    return `${this.getStorefrontUrl()}/eposta-dogrula?token=${encodeURIComponent(rawToken)}`;
  }

  private buildPasswordResetLink(rawToken: string): string {
    return `${this.getStorefrontUrl()}/sifre-sifirla?token=${encodeURIComponent(rawToken)}`;
  }

  private isPrismaUniqueViolation(error: unknown): boolean {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      return error.code === 'P2002';
    }
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: unknown }).code === 'P2002'
    );
  }

  private async sendVerificationEmailSafe(
    customerId: string,
    email: string,
    firstName: string,
    enforceRateLimit = false,
  ): Promise<void> {
    try {
      const issued = enforceRateLimit
        ? await this.tokenService.createTokenIfWithinLimit(
            customerId,
            CUSTOMER_AUTH_TOKEN_TYPE.EMAIL_VERIFY,
            EMAIL_VERIFY_TOKEN_TTL_MS,
            PASSWORD_RESET_EMAIL_WINDOW_MS,
            PASSWORD_RESET_EMAIL_MAX_PER_WINDOW,
          )
        : await this.tokenService.createToken(
            customerId,
            CUSTOMER_AUTH_TOKEN_TYPE.EMAIL_VERIFY,
            EMAIL_VERIFY_TOKEN_TTL_MS,
          );

      if (!issued) {
        this.logger.warn(
          `Doğrulama e-posta sınırı aşıldı; yeni e-posta gönderilmedi (customerId=${customerId})`,
        );
        return;
      }

      const verifyLink = this.buildEmailVerifyLink(issued.rawToken);
      const sent = await this.emailService.sendCustomerEmailVerification(
        email,
        {
          firstName,
          verifyLink,
        },
      );
      if (!sent) {
        this.logger.warn(
          `E-posta doğrulama iletisi gönderilemedi (customerId=${customerId})`,
        );
      }
    } catch (error) {
      this.logger.error(
        `E-posta doğrulama iletisi gönderilirken hata oluştu (customerId=${customerId}): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  private async sendGoogleSecurityPasswordResetSafe(
    customerId: string,
    email: string,
    firstName: string,
  ): Promise<void> {
    try {
      const { rawToken } = await this.tokenService.createToken(
        customerId,
        CUSTOMER_AUTH_TOKEN_TYPE.PASSWORD_RESET,
        PASSWORD_RESET_TOKEN_TTL_MS,
      );
      const resetLink = this.buildPasswordResetLink(rawToken);
      const sent =
        await this.emailService.sendCustomerSecurityPasswordResetNotice(email, {
          firstName,
          resetLink,
        });
      if (!sent) {
        this.logger.warn(
          `Google güvenlik şifre sıfırlama bildirimi gönderilemedi (customerId=${customerId})`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Google güvenlik şifre sıfırlama bildirimi gönderilirken hata oluştu (customerId=${customerId}): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  private async dispatchPasswordResetInBackground(customer: {
    id: string;
    email: string;
    firstName: string;
    password: string | null;
  }): Promise<void> {
    try {
      // Aynı hesap için 15 dakikada en fazla 3 şifre sıfırlama e-postası
      // (advisory lock + önceki kullanılmamış token iptali + oluşturma tek transaction'da)
      const issued = await this.tokenService.createTokenIfWithinLimit(
        customer.id,
        CUSTOMER_AUTH_TOKEN_TYPE.PASSWORD_RESET,
        PASSWORD_RESET_TOKEN_TTL_MS,
        PASSWORD_RESET_EMAIL_WINDOW_MS,
        PASSWORD_RESET_EMAIL_MAX_PER_WINDOW,
      );
      if (!issued) {
        this.logger.warn(
          `Şifre sıfırlama e-posta sınırı aşıldı; yeni e-posta gönderilmedi (customerId=${customer.id})`,
        );
        return;
      }

      const resetLink = this.buildPasswordResetLink(issued.rawToken);
      const isActivation = !customer.password;
      const sent = await this.emailService.sendCustomerPasswordReset(
        customer.email,
        {
          firstName: customer.firstName,
          resetLink,
          isActivation,
        },
      );
      if (!sent) {
        this.logger.warn(
          `Şifre sıfırlama e-postası gönderilemedi (customerId=${customer.id})`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Şifre sıfırlama e-postası gönderilirken hata oluştu (customerId=${customer.id}): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  /**
   * GET /store/auth/me için açık profil görünümünü döndürür;
   * hasPassword değerini şifre hash'ini okumadan ayrıca türetir.
   */
  async getPublicProfile(user: AuthenticatedCustomer): Promise<PublicCustomer> {
    const hasPassword =
      typeof user.hasPassword === 'boolean'
        ? user.hasPassword
        : await this.sessionService.hasCustomerPassword(user.id);
    return toPublicCustomer({
      ...user,
      hasPassword,
    });
  }

  async register(
    dto: CustomerRegisterDto,
    meta?: CustomerSessionMeta,
  ): Promise<CustomerAuthResult> {
    if (dto.kvkkAcknowledged !== true) {
      throw new BadRequestException(
        'Kişisel verilerin işlenmesine ilişkin aydınlatma metnini okuduğunuzu onaylamalısınız.',
      );
    }

    const normalizedEmail = normalizeEmail(dto.email);
    if (!normalizedEmail) {
      throw new BadRequestException('Geçerli bir e-posta adresi giriniz.');
    }

    let normalizedPhone: string | undefined;
    let candidatePhones: string[] = [];
    if (dto.phone !== undefined) {
      const trimmedPhone = dto.phone.trim();
      if (trimmedPhone) {
        const canonicalPhone = normalizeTurkishPhone(trimmedPhone);
        if (!canonicalPhone) {
          throw new BadRequestException(
            'Geçerli bir telefon numarası giriniz (ör. 05XX XXX XX XX)',
          );
        }
        candidatePhones = buildTurkishPhoneLookupVariants(trimmedPhone);
        normalizedPhone = canonicalPhone;
      }
    }

    const hashedPassword = await bcrypt.hash(dto.password, 12);
    const now = new Date();
    const marketingConsent = dto.marketingConsent === true;
    const firstName = dto.firstName.trim();
    const lastName = dto.lastName.trim();

    const customer = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(lower(${normalizedEmail})))`;

      // Kayıtlı hesaplar (şifreli veya Google bağlı) arasında e-posta çakışması kontrolü
      const existingRegistered = await tx.customer.findFirst({
        where: {
          email: { equals: normalizedEmail, mode: 'insensitive' },
          OR: [{ password: { not: null } }, { googleId: { not: null } }],
        },
        select: { id: true },
      });

      if (existingRegistered) {
        throw new ConflictException(CUSTOMER_REGISTER_EMAIL_CONFLICT_MESSAGE);
      }

      if (normalizedPhone && candidatePhones.length > 0) {
        const phoneExists = await tx.customer.findFirst({
          where: {
            phone: { in: candidatePhones },
            OR: [{ password: { not: null } }, { googleId: { not: null } }],
          },
          select: { id: true },
        });
        if (phoneExists) {
          // Numaranın kayıtlı olduğunu ele vermemek için genel hata
          throw new BadRequestException(REGISTER_FAILED_MESSAGE);
        }
      }

      // Güvenlik (Y3): Doğrulanmamış kayıt sırasında mevcut misafir kaydı devralınmaz;
      // her zaman yeni üye kaydı oluşturulur. Misafir siparişleri e-posta doğrulandıktan
      // sonra (verifyEmail) bu yeni üye hesabına taşınır.
      return tx.customer.create({
        data: {
          firstName,
          lastName,
          email: normalizedEmail,
          phone: normalizedPhone,
          password: hashedPassword,
          kvkkAcknowledgedAt: now,
          marketingConsent,
          marketingConsentAt: marketingConsent ? now : null,
          marketingConsentChannel: marketingConsent ? 'register' : null,
        },
      });
    });

    const session = await this.sessionService.createSession(customer.id, meta);

    if (customer.email) {
      await this.sendVerificationEmailSafe(
        customer.id,
        customer.email,
        customer.firstName,
      );
    }

    return {
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
      customer: toPublicCustomer(customer),
    };
  }

  async login(
    dto: CustomerLoginDto,
    meta?: CustomerSessionMeta,
  ): Promise<CustomerAuthResult> {
    const normalizedEmail = normalizeEmail(dto.email);
    if (!normalizedEmail) {
      await bcrypt.compare(dto.password, CUSTOMER_LOGIN_DUMMY_BCRYPT_HASH);
      throw new UnauthorizedException(CUSTOMER_LOGIN_INVALID_MESSAGE);
    }

    const customer =
      (await this.prisma.customer.findFirst({
        where: {
          email: { equals: normalizedEmail, mode: 'insensitive' },
          password: { not: null },
        },
        orderBy: { createdAt: 'asc' },
      })) ??
      (await this.prisma.customer.findFirst({
        where: {
          email: { equals: normalizedEmail, mode: 'insensitive' },
        },
        orderBy: { createdAt: 'asc' },
      }));

    // Tüm hatalarda (olmayan hesap, pasif hesap, şifresiz/POS/Google hesap, yanlış şifre)
    // sabit sahte hash karşılaştırması + tek hata mesajı ile zamanlama farkını kapat
    if (!customer || !customer.isActive || !customer.password) {
      await bcrypt.compare(dto.password, CUSTOMER_LOGIN_DUMMY_BCRYPT_HASH);
      throw new UnauthorizedException(CUSTOMER_LOGIN_INVALID_MESSAGE);
    }

    const isPasswordValid = await bcrypt.compare(
      dto.password,
      customer.password,
    );
    if (!isPasswordValid) {
      throw new UnauthorizedException(CUSTOMER_LOGIN_INVALID_MESSAGE);
    }

    const session = await this.sessionService.createSession(customer.id, meta);

    return {
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
      customer: toPublicCustomer(customer),
    };
  }

  async loginGoogle(
    dto: GoogleLoginDto,
    meta?: CustomerSessionMeta,
  ): Promise<CustomerAuthResult> {
    const clientId = this.configService.get<string>('app.googleClientId');
    if (!clientId) {
      this.logger.error('Google Client ID configuration is missing.');
      throw new BadRequestException('Google giriş sistemi şu an aktif değil.');
    }

    const client = new OAuth2Client(clientId);
    let payload;

    try {
      const ticket = await client.verifyIdToken({
        idToken: dto.idToken,
        audience: clientId,
      });
      payload = ticket.getPayload();
    } catch (error) {
      this.logger.error('Failed to verify Google ID Token:', error);
      throw new UnauthorizedException('Geçersiz Google kimlik doğrulaması.');
    }

    if (!payload || !payload.email) {
      throw new BadRequestException(
        'Google profilinden geçerli bir e-posta adresi alınamadı.',
      );
    }

    if (payload.email_verified !== true) {
      throw new UnauthorizedException(
        'Google hesabınızın e-posta adresi doğrulanmamış.',
      );
    }

    const email = normalizeEmail(payload.email);
    if (!email) {
      throw new BadRequestException(
        'Google profilinden geçerli bir e-posta adresi alınamadı.',
      );
    }

    const googleId = payload.sub;
    const firstName = payload.given_name || 'Google';
    const lastName = payload.family_name || 'Kullanıcısı';
    const now = new Date();
    const marketingConsent = dto.marketingConsent === true;

    const { customer, passwordClearedForSecurity } =
      await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(lower(${email})))`;

        // 1) Önce googleId ile benzersiz eşleşme ara (misafir çift kayıt çakışmalarını önler)
        let found = await tx.customer.findUnique({
          where: { googleId },
        });

        // 2) googleId eşleşmesi yoksa e-posta (case-insensitive) ile ara:
        //    a) önce şifreli ve googleId'siz kayıt (en eski)
        //    b) yoksa şifresiz ama googleId'siz kayıt (en eski) — sahiplik Google (email_verified=true) ile kanıtlı
        //    c) hiç googleId'siz kayıt yoksa başka googleId'ye bağlı kayıt kontrolü (409)
        if (!found) {
          found =
            (await tx.customer.findFirst({
              where: {
                email: { equals: email, mode: 'insensitive' },
                password: { not: null },
                googleId: null,
              },
              orderBy: { createdAt: 'asc' },
            })) ??
            (await tx.customer.findFirst({
              where: {
                email: { equals: email, mode: 'insensitive' },
                googleId: null,
              },
              orderBy: { createdAt: 'asc' },
            })) ??
            (await tx.customer.findFirst({
              where: {
                email: { equals: email, mode: 'insensitive' },
                googleId: { not: null },
              },
              orderBy: { createdAt: 'asc' },
            }));
        }

        if (found) {
          if (!found.isActive) {
            throw new UnauthorizedException('Bu hesap aktif değil.');
          }

          if (found.googleId && found.googleId !== googleId) {
            throw new ConflictException(
              GOOGLE_EMAIL_LINKED_TO_OTHER_ACCOUNT_MESSAGE,
            );
          }

          if (!found.googleId) {
            // Güvenlik (O1 - pre-hijacking koruması): E-postası doğrulanmamış ve şifreli bir hesap
            // Google ile bağlanıyorsa saldırganın önceden belirlediği şifre, oturumlar ve token'lar temizlenir.
            const isUnverifiedPasswordAccount =
              found.emailVerifiedAt == null && Boolean(found.password);

            if (isUnverifiedPasswordAccount) {
              await this.sessionService.revokeAllForCustomer(found.id, tx);
              await this.tokenService.invalidateUnusedTokens(
                found.id,
                undefined,
                tx,
              );
              this.logger.warn(
                `Doğrulanmamış şifreli hesap Google ile bağlandı; şifre sıfırlandı, oturumlar ve token'lar iptal edildi (customerId=${found.id})`,
              );
            }

            try {
              const updated = await tx.customer.update({
                where: { id: found.id },
                data: {
                  googleId,
                  ...(isUnverifiedPasswordAccount ? { password: null } : {}),
                  ...(found.kvkkAcknowledgedAt == null
                    ? { kvkkAcknowledgedAt: now }
                    : {}),
                  ...(found.emailVerifiedAt == null
                    ? { emailVerifiedAt: now }
                    : {}),
                },
              });
              return {
                customer: updated,
                passwordClearedForSecurity: isUnverifiedPasswordAccount,
              };
            } catch (error) {
              if (this.isPrismaUniqueViolation(error)) {
                throw new ConflictException(
                  GOOGLE_ACCOUNT_ALREADY_LINKED_MESSAGE,
                );
              }
              throw error;
            }
          }

          return {
            customer: found,
            passwordClearedForSecurity: false,
          };
        }

        try {
          const created = await tx.customer.create({
            data: {
              email,
              googleId,
              firstName,
              lastName,
              isActive: true,
              emailVerifiedAt: now,
              kvkkAcknowledgedAt: now,
              marketingConsent,
              marketingConsentAt: marketingConsent ? now : null,
              marketingConsentChannel: marketingConsent ? 'register' : null,
            },
          });
          return {
            customer: created,
            passwordClearedForSecurity: false,
          };
        } catch (error) {
          if (this.isPrismaUniqueViolation(error)) {
            throw new ConflictException(GOOGLE_ACCOUNT_ALREADY_LINKED_MESSAGE);
          }
          throw error;
        }
      });

    if (!customer.isActive) {
      throw new UnauthorizedException('Bu hesap aktif değil.');
    }

    const session = await this.sessionService.createSession(customer.id, meta);

    if (passwordClearedForSecurity && customer.email) {
      await this.sendGoogleSecurityPasswordResetSafe(
        customer.id,
        customer.email,
        customer.firstName,
      );
    }

    return {
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
      customer: toPublicCustomer(customer),
    };
  }

  async refresh(
    rawRefreshToken: string,
    meta?: CustomerSessionMeta,
  ): Promise<CustomerRefreshResult> {
    const rotated = await this.sessionService.rotateSession(
      rawRefreshToken,
      meta,
    );
    return {
      accessToken: rotated.accessToken,
      refreshToken: rotated.refreshToken,
      customer: rotated.customer,
    };
  }

  async logout(rawRefreshToken?: string | null): Promise<{ ok: true }> {
    await this.sessionService.revokeByRefreshToken(rawRefreshToken);
    return { ok: true };
  }

  async logoutAll(customerId: string): Promise<{ ok: true }> {
    await this.sessionService.revokeAllForCustomer(customerId);
    return { ok: true };
  }

  async forgotPassword(dto: CustomerForgotPasswordDto): Promise<{ ok: true }> {
    const normalizedEmail = normalizeEmail(dto.email);
    if (!normalizedEmail) {
      return { ok: true };
    }

    // Tek sorguda aktif aday kayıtları çek (öncelik: şifreli -> Google bağlı -> misafir/POS)
    const candidates = await this.prisma.customer.findMany({
      where: {
        email: { equals: normalizedEmail, mode: 'insensitive' },
        isActive: true,
      },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        email: true,
        firstName: true,
        password: true,
        googleId: true,
      },
    });

    const customer =
      candidates.find((c) => c.password !== null) ??
      candidates.find((c) => c.googleId !== null) ??
      candidates[0];

    if (!customer || !customer.email) {
      return { ok: true };
    }

    // Zamanlama farkını en aza indirmek için token oluşturma ve e-posta gönderimini
    // yanıtı bekletmeden arka planda yürüt (hatalar yakalanıp loglanır).
    void this.dispatchPasswordResetInBackground({
      id: customer.id,
      email: customer.email,
      firstName: customer.firstName,
      password: customer.password,
    });

    return { ok: true };
  }

  async resetPassword(dto: CustomerResetPasswordDto): Promise<{ ok: true }> {
    const usable = await this.tokenService.isTokenUsable(
      dto.token,
      CUSTOMER_AUTH_TOKEN_TYPE.PASSWORD_RESET,
    );
    if (!usable) {
      throw new BadRequestException(CUSTOMER_RESET_TOKEN_INVALID_MESSAGE);
    }

    const hashedPassword = await bcrypt.hash(dto.password, 12);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      const consumed = await this.tokenService.consumeToken(
        dto.token,
        CUSTOMER_AUTH_TOKEN_TYPE.PASSWORD_RESET,
        tx,
      );
      if (!consumed) {
        throw new BadRequestException(CUSTOMER_RESET_TOKEN_INVALID_MESSAGE);
      }

      const customer = await tx.customer.findUnique({
        where: { id: consumed.customerId },
        select: {
          id: true,
          isActive: true,
          emailVerifiedAt: true,
        },
      });

      if (!customer || !customer.isActive) {
        throw new BadRequestException(CUSTOMER_RESET_TOKEN_INVALID_MESSAGE);
      }

      await tx.customer.update({
        where: { id: customer.id },
        data: {
          password: hashedPassword,
          ...(customer.emailVerifiedAt == null ? { emailVerifiedAt: now } : {}),
        },
      });

      await this.sessionService.revokeAllForCustomer(customer.id, tx);
      await this.tokenService.invalidateUnusedTokens(
        customer.id,
        CUSTOMER_AUTH_TOKEN_TYPE.PASSWORD_RESET,
        tx,
      );
    });

    return { ok: true };
  }

  async verifyEmail(dto: CustomerVerifyEmailDto): Promise<{ ok: true }> {
    const now = new Date();

    const mergeSummary = await this.prisma.$transaction(async (tx) => {
      const consumed = await this.tokenService.consumeToken(
        dto.token,
        CUSTOMER_AUTH_TOKEN_TYPE.EMAIL_VERIFY,
        tx,
      );
      if (!consumed) {
        throw new BadRequestException(
          CUSTOMER_EMAIL_VERIFY_TOKEN_INVALID_MESSAGE,
        );
      }

      const customer = await tx.customer.findUnique({
        where: { id: consumed.customerId },
        select: {
          id: true,
          email: true,
          isActive: true,
          emailVerifiedAt: true,
        },
      });

      if (!customer || !customer.isActive) {
        throw new BadRequestException(
          CUSTOMER_EMAIL_VERIFY_TOKEN_INVALID_MESSAGE,
        );
      }

      if (customer.emailVerifiedAt == null) {
        await tx.customer.update({
          where: { id: customer.id },
          data: { emailVerifiedAt: now },
        });
      }

      await this.tokenService.invalidateUnusedTokens(
        customer.id,
        CUSTOMER_AUTH_TOKEN_TYPE.EMAIL_VERIFY,
        tx,
      );

      // Güvenlik (Y3): E-posta sahipliği doğrulandıktan sonra aynı normalize e-postaya sahip
      // misafir kayıtlarının siparişleri (ve sipariş üzerinden bağlı iade/sözleşmeler) bu hesaba taşınır.
      // Misafir müşteri satırları fatura/muhasebe referansları için silinmez; birleştirme notu düşülür.
      const normalizedEmail = normalizeEmail(customer.email);
      if (!normalizedEmail) {
        return null;
      }

      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(lower(${normalizedEmail})))`;

      const guestCustomers = await tx.customer.findMany({
        where: {
          id: { not: customer.id },
          email: { equals: normalizedEmail, mode: 'insensitive' },
          password: null,
          googleId: null,
        },
        select: {
          id: true,
          notes: true,
        },
      });

      if (guestCustomers.length === 0) {
        return null;
      }

      const guestIds = guestCustomers.map((guest) => guest.id);
      const movedOrders = await tx.order.updateMany({
        where: { customerId: { in: guestIds } },
        data: { customerId: customer.id },
      });

      if (movedOrders.count > 0) {
        const mergeNote = `[${now.toISOString()}] Siparişler doğrulanmış üye hesabına birleştirildi (targetCustomerId=${customer.id}).`;
        for (const guest of guestCustomers) {
          await tx.customer.update({
            where: { id: guest.id },
            data: {
              notes: guest.notes ? `${guest.notes}\n${mergeNote}` : mergeNote,
            },
          });
        }
      }

      return {
        customerId: customer.id,
        guestCustomerIds: guestIds,
        movedOrderCount: movedOrders.count,
      };
    });

    if (mergeSummary && mergeSummary.movedOrderCount > 0) {
      await this.auditLogsService?.log({
        action: 'CUSTOMER_GUEST_ORDERS_MERGED',
        resource: 'customer',
        resourceId: mergeSummary.customerId,
        newData: {
          guestCustomerIds: mergeSummary.guestCustomerIds,
          movedOrderCount: mergeSummary.movedOrderCount,
        },
      });
    }

    return { ok: true };
  }

  async resendVerificationEmail(customerId: string): Promise<{ ok: true }> {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      select: {
        id: true,
        email: true,
        firstName: true,
        isActive: true,
        emailVerifiedAt: true,
      },
    });

    if (!customer || !customer.isActive) {
      throw new UnauthorizedException(
        'Müşteri bulunamadı veya hesabı aktif değil',
      );
    }

    if (customer.emailVerifiedAt !== null || !customer.email) {
      return { ok: true };
    }

    await this.sendVerificationEmailSafe(
      customer.id,
      customer.email,
      customer.firstName,
      true,
    );

    return { ok: true };
  }

  async changePassword(
    customerId: string,
    currentSessionId: string | undefined,
    dto: ChangeCustomerPasswordDto,
  ): Promise<{ ok: true }> {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      select: {
        id: true,
        password: true,
        isActive: true,
      },
    });

    if (!customer || !customer.isActive) {
      throw new UnauthorizedException(
        'Müşteri bulunamadı veya hesabı aktif değil',
      );
    }

    if (!customer.password) {
      throw new BadRequestException(CUSTOMER_NO_PASSWORD_MESSAGE);
    }

    if (!dto.currentPassword) {
      throw new BadRequestException(CUSTOMER_CURRENT_PASSWORD_INVALID_MESSAGE);
    }

    const isCurrentValid = await bcrypt.compare(
      dto.currentPassword,
      customer.password,
    );
    if (!isCurrentValid) {
      throw new BadRequestException(CUSTOMER_CURRENT_PASSWORD_INVALID_MESSAGE);
    }

    const hashedPassword = await bcrypt.hash(dto.newPassword, 12);

    await this.prisma.$transaction(async (tx) => {
      await tx.customer.update({
        where: { id: customer.id },
        data: { password: hashedPassword },
      });
      await this.sessionService.revokeAllExcept(
        customer.id,
        currentSessionId,
        tx,
      );
      await this.tokenService.invalidateUnusedTokens(
        customer.id,
        CUSTOMER_AUTH_TOKEN_TYPE.PASSWORD_RESET,
        tx,
      );
    });

    return { ok: true };
  }

  async deleteAccount(
    customerId: string,
    dto: DeleteCustomerAccountDto,
    meta?: CustomerSessionMeta,
  ): Promise<{ ok: true }> {
    if (
      typeof dto.confirmation !== 'string' ||
      normalizeCustomerDeleteConfirmation(dto.confirmation) !==
        CUSTOMER_DELETE_CONFIRMATION
    ) {
      throw new BadRequestException(
        CUSTOMER_DELETE_CONFIRMATION_INVALID_MESSAGE,
      );
    }

    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      select: {
        id: true,
        password: true,
        isActive: true,
      },
    });

    if (!customer || !customer.isActive) {
      throw new UnauthorizedException(
        'Müşteri bulunamadı veya hesabı aktif değil',
      );
    }

    if (customer.password) {
      if (!dto.password) {
        throw new BadRequestException(
          CUSTOMER_DELETE_PASSWORD_REQUIRED_MESSAGE,
        );
      }
      const isPasswordValid = await bcrypt.compare(
        dto.password,
        customer.password,
      );
      if (!isPasswordValid) {
        throw new BadRequestException(CUSTOMER_DELETE_PASSWORD_INVALID_MESSAGE);
      }
    }

    const { anonymizedGuestCount } = await this.prisma.$transaction(
      async (tx) => {
        // Checkout yarışı önlemi: müşteri satırını FOR UPDATE ile kilitleyip
        // aktif sipariş kontrolü ve anonimleştirmeyi aynı transaction içinde yürüt.
        await tx.$queryRaw`SELECT id FROM customers WHERE id = ${customerId} FOR UPDATE`;

        const lockedCustomer = await tx.customer.findUnique({
          where: { id: customerId },
          select: {
            id: true,
            email: true,
            emailVerifiedAt: true,
            isActive: true,
          },
        });

        if (!lockedCustomer || !lockedCustomer.isActive) {
          throw new UnauthorizedException(
            'Müşteri bulunamadı veya hesabı aktif değil',
          );
        }

        // Güvenlik & KVKK: Yalnızca e-posta sahipliği doğrulanmış (emailVerifiedAt != null)
        // hesaplarda, aynı normalize e-postaya sahip MİSAFİR (password=null, googleId=null)
        // kayıtları tespit edilir; aktif sipariş/iade engel kontrolü ve anonimleştirme bu
        // misafir kayıtlarını da kapsar. Telefon eşleştirmesi sahiplik kanıtlanmadığı için yapılmaz.
        const normalizedEmail =
          lockedCustomer.emailVerifiedAt != null
            ? normalizeEmail(lockedCustomer.email)
            : null;

        let guestIds: string[] = [];
        if (normalizedEmail) {
          const matchingGuests = await tx.customer.findMany({
            where: {
              id: { not: lockedCustomer.id },
              password: null,
              googleId: null,
              email: { equals: normalizedEmail, mode: 'insensitive' },
            },
            select: { id: true },
          });
          guestIds = matchingGuests.map((guest) => guest.id);
        }

        const customerIdsToCheck = [lockedCustomer.id, ...guestIds];

        const [activeOrder, openReturn] = await Promise.all([
          tx.order.findFirst({
            where: {
              customerId: { in: customerIdsToCheck },
              status: { in: ACCOUNT_DELETE_BLOCKING_ORDER_STATUSES },
            },
            select: { id: true },
          }),
          tx.return.findFirst({
            where: {
              order: { customerId: { in: customerIdsToCheck } },
              status: { in: ACCOUNT_DELETE_BLOCKING_RETURN_STATUSES },
            },
            select: { id: true },
          }),
        ]);

        if (activeOrder || openReturn) {
          throw new ConflictException(CUSTOMER_DELETE_BLOCKED_MESSAGE);
        }

        // KVKK (6698 sayılı Kanun m.7) ve VUK / e-ticaret mevzuatı saklama yükümlülüğü:
        // Ticari defter, fatura ve sipariş kayıtları yasal süre boyunca korunur;
        // ilgili kişinin tüm kişisel verileri (üye kaydı + eşleşen misafir kayıtları),
        // kayıtlı adresleri, favorileri ve personel notları (CustomerNote) geri dönülemez
        // biçimde anonimleştirilir veya silinir.
        await tx.customer.update({
          where: { id: lockedCustomer.id },
          data: {
            firstName: 'Silinmiş',
            lastName: 'Kullanıcı',
            email: null,
            phone: null,
            address: null,
            city: null,
            district: null,
            postalCode: null,
            notes: null,
            birthDate: null,
            gender: null,
            password: null,
            googleId: null,
            emailVerifiedAt: null,
            marketingConsent: false,
            marketingConsentAt: null,
            marketingConsentChannel: null,
            isActive: false,
          },
        });

        await tx.customerAddress.deleteMany({
          where: { customerId: lockedCustomer.id },
        });

        await tx.favorite.deleteMany({
          where: { customerId: lockedCustomer.id },
        });

        await tx.customerNote.deleteMany({
          where: { customerId: lockedCustomer.id },
        });

        let guestAnonymized = 0;
        if (guestIds.length > 0) {
          await tx.customer.updateMany({
            where: { id: { in: guestIds } },
            data: {
              firstName: 'Silinmiş',
              lastName: 'Kullanıcı',
              email: null,
              phone: null,
              address: null,
              city: null,
              district: null,
              postalCode: null,
              notes: null,
              birthDate: null,
              gender: null,
              marketingConsent: false,
              marketingConsentAt: null,
              marketingConsentChannel: null,
              isActive: false,
            },
          });
          await tx.customerAddress.deleteMany({
            where: { customerId: { in: guestIds } },
          });
          await tx.favorite.deleteMany({
            where: { customerId: { in: guestIds } },
          });
          await tx.customerNote.deleteMany({
            where: { customerId: { in: guestIds } },
          });
          guestAnonymized = guestIds.length;
        }

        // KVKK: Oturum ve kimlik doğrulama token satırlarını yalnızca iptal etmek yerine
        // aynı transaction içinde kalıcı olarak sil.
        await this.sessionService.deleteAllForCustomer(lockedCustomer.id, tx);
        await this.tokenService.deleteAllForCustomer(lockedCustomer.id, tx);

        return { anonymizedGuestCount: guestAnonymized };
      },
    );

    await this.auditLogsService?.log({
      action: 'CUSTOMER_ACCOUNT_DELETED',
      resource: 'customer',
      resourceId: customer.id,
      newData: {
        anonymized: true,
        hadPassword: Boolean(customer.password),
        anonymizedGuestCount,
      },
      ipAddress: meta?.ip ?? undefined,
      userAgent: sanitizeUserAgent(meta?.userAgent) ?? undefined,
    });

    return { ok: true };
  }
}
