import { z } from 'zod';
import { Logger } from '@nestjs/common';
import { DEFAULT_BUSINESS_TIMEZONE } from '../common/utils/date-range.util';

const logger = new Logger('EnvValidation');

export const DEFAULT_API_PREFIX = 'api';
export const DEFAULT_JWT_EXPIRES_IN = '15m';
export const DEFAULT_JWT_REFRESH_EXPIRES_IN = '7d';
export const DEFAULT_CUSTOMER_JWT_EXPIRES_IN = '15m';
export const DEFAULT_CUSTOMER_REFRESH_TTL_DAYS = 30;
export const DEFAULT_STOREFRONT_URL = 'http://localhost:3500';
export const ORDER_RESERVATION_HOURS = 24;
export const DEFAULT_TRUST_PROXY_HOPS = 1;
export { DEFAULT_BUSINESS_TIMEZONE };

function isValidTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const emptyStringToUndefined = (val: unknown) =>
  typeof val === 'string' && val.trim() === '' ? undefined : val;

const parseEnvBoolean = (val: unknown) => {
  if (val === undefined || val === null) {
    return undefined;
  }
  if (typeof val === 'boolean') {
    return val;
  }
  if (typeof val === 'string') {
    const normalized = val.trim().toLowerCase();
    if (normalized === '') {
      return undefined;
    }
    if (normalized === 'true') {
      return true;
    }
    if (normalized === 'false') {
      return false;
    }
  }
  return val;
};

const parsePaytrEnvBoolean = (val: unknown) => {
  if (val === undefined || val === null) return undefined;
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    switch (val.trim().toLowerCase()) {
      case '':
        return undefined;
      case '1':
      case 'true':
        return true;
      case '0':
      case 'false':
        return false;
    }
  }
  return val;
};

export const envSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'production', 'test'])
      .default('development'),
    PORT: z.coerce.number().default(3000),
    API_PREFIX: z.string().default(DEFAULT_API_PREFIX),
    TRUST_PROXY_HOPS: z.preprocess(
      emptyStringToUndefined,
      z.coerce.number().int().min(0).default(DEFAULT_TRUST_PROXY_HOPS),
    ),

    // Security
    JWT_SECRET: z
      .string()
      .min(32, 'JWT_SECRET must be at least 32 characters long'),
    JWT_EXPIRES_IN: z.string().default(DEFAULT_JWT_EXPIRES_IN),
    JWT_REFRESH_EXPIRES_IN: z.string().default(DEFAULT_JWT_REFRESH_EXPIRES_IN),
    CUSTOMER_JWT_SECRET: z
      .string()
      .min(32, 'CUSTOMER_JWT_SECRET must be at least 32 characters long'),
    CUSTOMER_JWT_EXPIRES_IN: z.preprocess(
      emptyStringToUndefined,
      z.string().default(DEFAULT_CUSTOMER_JWT_EXPIRES_IN),
    ),
    CUSTOMER_REFRESH_TTL_DAYS: z.preprocess(
      emptyStringToUndefined,
      z.coerce
        .number()
        .int()
        .positive()
        .default(DEFAULT_CUSTOMER_REFRESH_TTL_DAYS),
    ),

    // Database (Prisma uses DATABASE_URL directly, but we can validate it here too)
    DATABASE_URL: z.string().url(),

    // Redis
    REDIS_HOST: z.string().default('localhost'),
    REDIS_PORT: z.coerce.number().default(6379),
    REDIS_PASSWORD: z.string().optional(),

    // Admin
    ADMIN_EMAIL: z.string().email().default('admin@peyker.com'),
    ADMIN_PASSWORD: z.string().min(8).default('Admin123!'),
    ADMIN_FIRST_NAME: z.string().default('Admin'),
    ADMIN_LAST_NAME: z.string().default('Peyker'),
    ADMIN_FORCE_PASSWORD: z.coerce.boolean().default(false),

    // Rate Limiting
    THROTTLE_TTL: z.coerce.number().default(60000),
    THROTTLE_LIMIT: z.coerce.number().default(100),
    THROTTLE_AUTH_TTL: z.coerce.number().default(60000),
    THROTTLE_AUTH_LIMIT: z.coerce.number().default(5),

    // Uploads
    UPLOAD_PATH: z.string().default('./uploads'),
    MAX_FILE_SIZE: z.coerce.number().default(5242880),

    // Logging
    LOG_LEVEL: z
      .enum(['error', 'warn', 'info', 'http', 'verbose', 'debug', 'silly'])
      .default('info'),
    LOG_DIR: z.string().default('./logs'),

    // CORS
    CORS_ORIGIN: z.string().default('http://localhost:5173'),

    // Public URLs (payment callbacks & storefront redirects)
    API_PUBLIC_URL: z.preprocess(
      emptyStringToUndefined,
      z.string().url().optional(),
    ),
    STOREFRONT_URL: z.preprocess(
      emptyStringToUndefined,
      z.string().url().optional(),
    ),

    // Payment provider (iyzico)
    IYZICO_API_KEY: z.preprocess(emptyStringToUndefined, z.string().optional()),
    IYZICO_SECRET_KEY: z.preprocess(
      emptyStringToUndefined,
      z.string().optional(),
    ),
    IYZICO_BASE_URL: z.preprocess(
      emptyStringToUndefined,
      z.string().url().optional(),
    ),
    IYZICO_ENABLED_INSTALLMENTS: z.preprocess(
      emptyStringToUndefined,
      z.string().optional(),
    ),
    PAYTR_MERCHANT_ID: z.preprocess(
      emptyStringToUndefined,
      z.string().optional(),
    ),
    PAYTR_MERCHANT_KEY: z.preprocess(
      emptyStringToUndefined,
      z.string().optional(),
    ),
    PAYTR_MERCHANT_SALT: z.preprocess(
      emptyStringToUndefined,
      z.string().optional(),
    ),
    PAYTR_TEST_MODE: z.preprocess(
      parsePaytrEnvBoolean,
      z.boolean().optional(),
    ),
    PAYTR_DEBUG_ON: z.preprocess(
      parsePaytrEnvBoolean,
      z.boolean().optional(),
    ),
    PAYTR_MAX_INSTALLMENT: z.preprocess(
      emptyStringToUndefined,
      z.coerce.number().int().min(2).max(12).optional(),
    ),
    PAYMENT_PROVIDER_TIMEOUT_MS: z.preprocess(
      emptyStringToUndefined,
      z.coerce.number().int().positive().optional(),
    ),

    // Cloudflare Turnstile (bot protection)
    TURNSTILE_SECRET_KEY: z.preprocess(
      emptyStringToUndefined,
      z.string().optional(),
    ),
    TURNSTILE_ALLOWED_HOSTNAMES: z.preprocess(
      emptyStringToUndefined,
      z.string().optional(),
    ),
    TRUST_CLOUDFLARE_IP: z.preprocess(
      parseEnvBoolean,
      z.boolean().default(false),
    ),

    // Business / Localization
    BUSINESS_TIMEZONE: z
      .string()
      .default(DEFAULT_BUSINESS_TIMEZONE)
      .refine(isValidTimeZone, {
        message: 'BUSINESS_TIMEZONE must be a valid IANA timezone',
      }),
    ORDER_RESERVATION_HOURS: z.coerce
      .number()
      .positive()
      .default(ORDER_RESERVATION_HOURS),
  })
  .superRefine((data, ctx) => {
    if (data.CUSTOMER_JWT_SECRET === data.JWT_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['CUSTOMER_JWT_SECRET'],
        message: 'CUSTOMER_JWT_SECRET must be different from JWT_SECRET',
      });
    }

    if (data.NODE_ENV === 'production') {
      if (!data.STOREFRONT_URL) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['STOREFRONT_URL'],
          message:
            'STOREFRONT_URL is required in production and must be a valid https URL',
        });
      } else {
        try {
          const parsed = new URL(data.STOREFRONT_URL);
          if (parsed.protocol !== 'https:') {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['STOREFRONT_URL'],
              message: 'STOREFRONT_URL must use https:// in production',
            });
          }
        } catch {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['STOREFRONT_URL'],
            message: 'STOREFRONT_URL must be a valid https URL',
          });
        }
      }

      if (!data.TURNSTILE_SECRET_KEY) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['TURNSTILE_SECRET_KEY'],
          message: 'TURNSTILE_SECRET_KEY is required in production',
        });
      }
    }
  })
  .transform((data) => ({
    ...data,
    STOREFRONT_URL: data.STOREFRONT_URL ?? DEFAULT_STOREFRONT_URL,
    PAYTR_TEST_MODE: data.PAYTR_TEST_MODE ?? data.NODE_ENV !== 'production',
    PAYTR_DEBUG_ON: data.PAYTR_DEBUG_ON ?? false,
  }));

export type Env = z.infer<typeof envSchema>;

export function validate(config: Record<string, unknown>) {
  const result = envSchema.safeParse(config);

  if (!result.success) {
    logger.error('❌ Invalid environment variables:');
    result.error.issues.forEach((issue) => {
      logger.error(`   - ${issue.path.join('.')}: ${issue.message}`);
    });
    throw new Error('Invalid environment variables');
  }

  // Extra custom validation: Prevent default admin password in production
  if (
    result.data.NODE_ENV === 'production' &&
    result.data.ADMIN_PASSWORD === 'Admin123!'
  ) {
    logger.error(
      '❌ Security Error: Default admin password (Admin123!) is not allowed in production.',
    );
    throw new Error('Insecure admin password in production');
  }

  // Extra custom validation: Prevent default JWT secrets in production
  if (
    result.data.NODE_ENV === 'production' &&
    (result.data.JWT_SECRET === 'super-secret-key-change-in-production' ||
      result.data.CUSTOMER_JWT_SECRET ===
        'super-secret-key-change-in-production')
  ) {
    logger.error(
      '❌ Security Error: Default JWT secret is not allowed in production.',
    );
    throw new Error('Insecure JWT secret in production');
  }

  // Extra custom validation: CORS security in production
  if (result.data.NODE_ENV === 'production') {
    if (result.data.CORS_ORIGIN.includes('*')) {
      logger.error(
        '❌ Security Error: Wildcard (*) CORS origin is not allowed in production.',
      );
      throw new Error('Insecure CORS configuration in production');
    }

    if (result.data.CORS_ORIGIN === 'http://localhost:5173') {
      logger.warn(
        '⚠️ Security Warning: You are using the default localhost CORS origin in a production environment.',
      );
    }
  }

  // İyzico ortam tutarlılığı kontrolü: sandbox anahtar + prod URL (veya tersi) uyarısı
  const iyzicoApiKey = result.data.IYZICO_API_KEY?.trim();
  if (iyzicoApiKey) {
    const iyzicoBaseUrl = (
      result.data.IYZICO_BASE_URL?.trim() || 'https://sandbox-api.iyzipay.com'
    ).toLowerCase();
    const isSandboxKey = iyzicoApiKey.toLowerCase().startsWith('sandbox-');
    const isSandboxUrl = iyzicoBaseUrl.includes('sandbox');

    if (isSandboxKey && !isSandboxUrl) {
      logger.warn(
        '⚠️ İyzico yapılandırma uyarısı: Sandbox API anahtarı (sandbox-*) ile production IYZICO_BASE_URL kullanılıyor.',
      );
    } else if (!isSandboxKey && isSandboxUrl) {
      logger.warn(
        '⚠️ İyzico yapılandırma uyarısı: Production API anahtarı ile sandbox IYZICO_BASE_URL kullanılıyor.',
      );
    }
  }

  return result.data;
}
