import { registerAs } from '@nestjs/config';
import {
  DEFAULT_API_PREFIX,
  DEFAULT_JWT_EXPIRES_IN,
  DEFAULT_JWT_REFRESH_EXPIRES_IN,
  DEFAULT_CUSTOMER_JWT_EXPIRES_IN,
  DEFAULT_CUSTOMER_REFRESH_TTL_DAYS,
  DEFAULT_STOREFRONT_URL,
  DEFAULT_BUSINESS_TIMEZONE,
  DEFAULT_TRUST_PROXY_HOPS,
  ORDER_RESERVATION_HOURS,
} from './env.validation';

export function buildCustomerRefreshCookiePath(apiPrefix?: string): string {
  const normalized = (apiPrefix ?? DEFAULT_API_PREFIX)
    .trim()
    .replace(/^\/+|\/+$/g, '');
  return normalized ? `/${normalized}/store/auth` : '/store/auth';
}

export default registerAs('app', () => {
  const port = parseInt(process.env.PORT || '3000', 10);
  const apiPrefix = process.env.API_PREFIX?.trim() || DEFAULT_API_PREFIX;
  const parsedTrustProxyHops =
    process.env.TRUST_PROXY_HOPS !== undefined &&
    process.env.TRUST_PROXY_HOPS.trim() !== ''
      ? parseInt(process.env.TRUST_PROXY_HOPS, 10)
      : DEFAULT_TRUST_PROXY_HOPS;
  const trustProxyHops =
    Number.isInteger(parsedTrustProxyHops) && parsedTrustProxyHops >= 0
      ? parsedTrustProxyHops
      : DEFAULT_TRUST_PROXY_HOPS;

  return {
    nodeEnv: process.env.NODE_ENV || 'development',
    port,
    apiPrefix,
    customerRefreshCookiePath: buildCustomerRefreshCookiePath(apiPrefix),
    trustProxyHops,
    apiPublicUrl: (
      process.env.API_PUBLIC_URL?.trim() || `http://localhost:${port}`
    ).replace(/\/+$/, ''),
    storefrontUrl: (
      process.env.STOREFRONT_URL?.trim() || DEFAULT_STOREFRONT_URL
    ).replace(/\/+$/, ''),

    // CORS
    corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',

    // JWT
    jwtSecret: process.env.JWT_SECRET,
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || DEFAULT_JWT_EXPIRES_IN,
    jwtRefreshExpiresIn:
      process.env.JWT_REFRESH_EXPIRES_IN || DEFAULT_JWT_REFRESH_EXPIRES_IN,
    customerJwtSecret: process.env.CUSTOMER_JWT_SECRET,
    customerJwtExpiresIn:
      process.env.CUSTOMER_JWT_EXPIRES_IN?.trim() ||
      DEFAULT_CUSTOMER_JWT_EXPIRES_IN,
    customerRefreshTtlDays:
      Number.isInteger(Number(process.env.CUSTOMER_REFRESH_TTL_DAYS)) &&
      Number(process.env.CUSTOMER_REFRESH_TTL_DAYS) > 0
        ? Number(process.env.CUSTOMER_REFRESH_TTL_DAYS)
        : DEFAULT_CUSTOMER_REFRESH_TTL_DAYS,

    // File uploads
    uploadPath: process.env.UPLOAD_PATH || './uploads',
    maxFileSize: parseInt(process.env.MAX_FILE_SIZE || '5242880', 10),

    // Rate Limiting
    throttleTtl: parseInt(process.env.THROTTLE_TTL || '60000', 10),
    throttleLimit: parseInt(process.env.THROTTLE_LIMIT || '100', 10),
    throttleAuthTtl: parseInt(process.env.THROTTLE_AUTH_TTL || '60000', 10),
    throttleAuthLimit: parseInt(process.env.THROTTLE_AUTH_LIMIT || '5', 10),

    // Default admin user
    adminEmail: process.env.ADMIN_EMAIL || 'admin@peyker.com',
    adminPassword: process.env.ADMIN_PASSWORD,
    adminFirstName: process.env.ADMIN_FIRST_NAME || 'Admin',
    adminLastName: process.env.ADMIN_LAST_NAME || 'Peyker',
    adminForcePassword: process.env.ADMIN_FORCE_PASSWORD === 'true',

    // Redis
    redisHost: process.env.REDIS_HOST || 'localhost',
    redisPort: parseInt(process.env.REDIS_PORT || '6379', 10),
    redisPassword: process.env.REDIS_PASSWORD || '',

    // Logging
    logLevel: process.env.LOG_LEVEL || 'info',
    logDir: process.env.LOG_DIR || './logs',

    // Google OAuth
    googleClientId: process.env.GOOGLE_CLIENT_ID || '',
    googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || '',

    // Cloudflare Turnstile
    turnstileSecretKey: process.env.TURNSTILE_SECRET_KEY?.trim() || '',
    turnstileAllowedHostnames: (process.env.TURNSTILE_ALLOWED_HOSTNAMES || '')
      .split(',')
      .map((hostname) => hostname.trim().toLowerCase())
      .filter(Boolean),
    trustCloudflareIp:
      process.env.TRUST_CLOUDFLARE_IP?.trim().toLowerCase() === 'true',

    // Business / Localization
    businessTimezone:
      process.env.BUSINESS_TIMEZONE || DEFAULT_BUSINESS_TIMEZONE,
    orderReservationHours:
      Number(process.env.ORDER_RESERVATION_HOURS) > 0
        ? Number(process.env.ORDER_RESERVATION_HOURS)
        : ORDER_RESERVATION_HOURS,
  };
});
