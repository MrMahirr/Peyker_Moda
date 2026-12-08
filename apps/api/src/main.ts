import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { join } from 'path';
import { WINSTON_MODULE_NEST_PROVIDER } from 'nest-winston';
import { AppModule } from './app.module';
import {
  HttpExceptionFilter,
  TransformInterceptor,
  LoggingInterceptor,
} from './common';
import { buildCorsOptions } from './config/cors.options';
import { DEFAULT_TRUST_PROXY_HOPS } from './config/env.validation';
import { registerPublicStaticUploads } from './config/static-uploads';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.useLogger(app.get(WINSTON_MODULE_NEST_PROVIDER));

  const configService = app.get(ConfigService);
  const trustProxyHops = configService.get<number>(
    'app.trustProxyHops',
    DEFAULT_TRUST_PROXY_HOPS,
  );
  app.set('trust proxy', trustProxyHops);

  const logger = app.get(WINSTON_MODULE_NEST_PROVIDER);

  // Serve only public static uploads (never invoices)
  registerPublicStaticUploads(app, join(__dirname, '..', 'uploads'));

  // Global prefix
  const apiPrefix = configService.get<string>('app.apiPrefix', 'api');
  app.setGlobalPrefix(apiPrefix);

  // Security - Helmet (HTTP security headers)
  app.use(cookieParser());
  app.use(
    helmet({
      crossOriginEmbedderPolicy: false, // Disable for Swagger UI compatibility
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'https:'],
          scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"], // For Swagger
        },
      },
    }),
  );

  // CORS
  const corsOrigin = configService.get<string>(
    'app.corsOrigin',
    'http://localhost:5173',
  );
  app.enableCors(buildCorsOptions(corsOrigin));

  // Global pipes
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // Global filters
  app.useGlobalFilters(new HttpExceptionFilter());

  // Global interceptors
  app.useGlobalInterceptors(
    new LoggingInterceptor(),
    new TransformInterceptor(),
  );

  // Swagger setup — dev/staging only, never exposed in production
  const isProduction = configService.get<string>('NODE_ENV') === 'production';
  if (!isProduction) {
    const config = new DocumentBuilder()
      .setTitle('Peyker Moda API')
      .setDescription('E-ticaret ve POS sistemi API dokümantasyonu')
      .setVersion('1.0')
      .addBearerAuth(
        {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          name: 'JWT',
          description: 'Enter JWT token',
          in: 'header',
        },
        'JWT-auth',
      )
      .addTag('Auth', 'Kimlik doğrulama işlemleri')
      .addTag('Users', 'Kullanıcı yönetimi')
      .addTag('Categories', 'Kategori yönetimi')
      .addTag('Products', 'Ürün yönetimi')
      .addTag('Customers', 'Müşteri yönetimi')
      .addTag('Orders', 'Sipariş yönetimi')
      .addTag('POS', 'Satış noktası işlemleri')
      .addTag('Dashboard', 'Dashboard verileri')
      .build();

    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('docs', app, document, {
      swaggerOptions: {
        persistAuthorization: true,
      },
    });
  }

  // Start server
  const port = configService.get<number>('app.port', 3000);
  await app.listen(port);

  logger.log(
    `🚀 Application is running on: http://localhost:${port}/${apiPrefix}`,
  );
  if (!isProduction) {
    logger.log(`📚 Swagger documentation: http://localhost:${port}/docs`);
  }
}

void bootstrap();
