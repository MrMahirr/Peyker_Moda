import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigService } from '@nestjs/config';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { LocalStrategy, JwtStrategy } from './strategies';
import { AdminSeedService } from './admin-seed.service';
import { RefreshTokenThrottlerGuard } from './guards/refresh-token-throttler.guard';
import { DEFAULT_JWT_EXPIRES_IN } from '../../config/env.validation';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('app.jwtSecret'),
        signOptions: {
          expiresIn: configService.get<string>(
            'app.jwtExpiresIn',
            DEFAULT_JWT_EXPIRES_IN,
          ) as any,
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    LocalStrategy,
    JwtStrategy,
    AdminSeedService,
    RefreshTokenThrottlerGuard,
  ],
  exports: [AuthService, JwtModule],
})
export class AuthModule {}
