import { buildCustomerRefreshCookiePath } from './app.config';
import { DEFAULT_STOREFRONT_URL, validate } from './env.validation';

describe('Environment Validation', () => {
  const validConfig = {
    NODE_ENV: 'development',
    PORT: '3000',
    JWT_SECRET: 'super-secret-key-change-in-production-long-enough',
    CUSTOMER_JWT_SECRET: 'customer-secret-key-different-and-long-enough-32',
    DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
    ADMIN_EMAIL: 'admin@peyker.com',
    ADMIN_PASSWORD: 'securePassword123',
  };

  it('should validate a correct config', () => {
    const result = validate(validConfig);
    expect(result.PORT).toBe(3000);
    expect(result.NODE_ENV).toBe('development');
    expect(result.PAYTR_TEST_MODE).toBe(true);
    expect(result.PAYTR_DEBUG_ON).toBe(false);
  });

  it('defaults PayTR test mode off in production and treats empty credentials as unset', () => {
    const result = validate({
      ...validConfig,
      NODE_ENV: 'production',
      STOREFRONT_URL: 'https://peykermoda.com',
      TURNSTILE_SECRET_KEY: 'turnstile-prod-secret',
      ADMIN_PASSWORD: 'secureProductionPassword123',
      PAYTR_MERCHANT_ID: '',
      PAYTR_MERCHANT_KEY: '',
      PAYTR_MERCHANT_SALT: '',
    });
    expect(result.PAYTR_TEST_MODE).toBe(false);
    expect(result.PAYTR_MERCHANT_ID).toBeUndefined();
    expect(result.PAYTR_MERCHANT_KEY).toBeUndefined();
    expect(result.PAYTR_MERCHANT_SALT).toBeUndefined();
  });

  it.each([
    ['1', true],
    ['0', false],
    ['true', true],
    ['false', false],
  ])('accepts PayTR boolean value %s', (value, expected) => {
    const result = validate({
      ...validConfig,
      PAYTR_TEST_MODE: value,
      PAYTR_DEBUG_ON: value,
    });
    expect(result.PAYTR_TEST_MODE).toBe(expected);
    expect(result.PAYTR_DEBUG_ON).toBe(expected);
  });

  it.each(['0', '1', '2', '12'])(
    'accepts PAYTR_MAX_INSTALLMENT=%s',
    (value) => {
      const result = validate({ ...validConfig, PAYTR_MAX_INSTALLMENT: value });
      expect(result.PAYTR_MAX_INSTALLMENT).toBe(Number(value));
    },
  );

  it('rejects PAYTR_MAX_INSTALLMENT values outside 0-12', () => {
    expect(() =>
      validate({ ...validConfig, PAYTR_MAX_INSTALLMENT: '13' }),
    ).toThrow('Invalid environment variables');
  });

  it('should throw error if JWT_SECRET is missing', () => {
    const { JWT_SECRET, ...invalidConfig } = validConfig;
    expect(() => validate(invalidConfig)).toThrow(
      'Invalid environment variables',
    );
  });

  it('should throw error if JWT_SECRET is too short', () => {
    const invalidConfig = { ...validConfig, JWT_SECRET: 'short' };
    expect(() => validate(invalidConfig)).toThrow(
      'Invalid environment variables',
    );
  });

  it('should throw error if ADMIN_PASSWORD is insecure in production', () => {
    const invalidConfig = {
      ...validConfig,
      NODE_ENV: 'production',
      STOREFRONT_URL: 'https://peykermoda.com',
      TURNSTILE_SECRET_KEY: 'turnstile-prod-secret',
      ADMIN_PASSWORD: 'Admin123!',
    };
    expect(() => validate(invalidConfig)).toThrow(
      'Insecure admin password in production',
    );
  });

  it('should throw error if JWT_SECRET is default in production', () => {
    const invalidConfig = {
      ...validConfig,
      NODE_ENV: 'production',
      STOREFRONT_URL: 'https://peykermoda.com',
      TURNSTILE_SECRET_KEY: 'turnstile-prod-secret',
      JWT_SECRET: 'super-secret-key-change-in-production',
    };
    expect(() => validate(invalidConfig)).toThrow(
      'Insecure JWT secret in production',
    );
  });

  it('should default BUSINESS_TIMEZONE to Europe/Istanbul and reject invalid values', () => {
    const result = validate(validConfig);
    expect(result.BUSINESS_TIMEZONE).toBe('Europe/Istanbul');

    const customResult = validate({
      ...validConfig,
      BUSINESS_TIMEZONE: 'America/New_York',
    });
    expect(customResult.BUSINESS_TIMEZONE).toBe('America/New_York');

    expect(() =>
      validate({ ...validConfig, BUSINESS_TIMEZONE: 'Invalid/Timezone' }),
    ).toThrow('Invalid environment variables');
  });

  it('should default TRUST_PROXY_HOPS to 1, accept 0 or positive integers, and reject negative/non-integer values', () => {
    expect(validate(validConfig).TRUST_PROXY_HOPS).toBe(1);
    expect(
      validate({ ...validConfig, TRUST_PROXY_HOPS: '' }).TRUST_PROXY_HOPS,
    ).toBe(1);
    expect(
      validate({ ...validConfig, TRUST_PROXY_HOPS: '0' }).TRUST_PROXY_HOPS,
    ).toBe(0);
    expect(
      validate({ ...validConfig, TRUST_PROXY_HOPS: '2' }).TRUST_PROXY_HOPS,
    ).toBe(2);

    expect(() => validate({ ...validConfig, TRUST_PROXY_HOPS: '-1' })).toThrow(
      'Invalid environment variables',
    );
    expect(() => validate({ ...validConfig, TRUST_PROXY_HOPS: '1.5' })).toThrow(
      'Invalid environment variables',
    );
    expect(() => validate({ ...validConfig, TRUST_PROXY_HOPS: 'abc' })).toThrow(
      'Invalid environment variables',
    );
  });

  it('requires CUSTOMER_JWT_SECRET >= 32 chars and distinct from JWT_SECRET, with expected defaults', () => {
    const valid = validate(validConfig);
    expect(valid.CUSTOMER_JWT_EXPIRES_IN).toBe('15m');
    expect(valid.CUSTOMER_REFRESH_TTL_DAYS).toBe(30);

    const { CUSTOMER_JWT_SECRET: _missing, ...withoutCustomerSecret } =
      validConfig;
    expect(() => validate(withoutCustomerSecret)).toThrow(
      'Invalid environment variables',
    );

    expect(() =>
      validate({ ...validConfig, CUSTOMER_JWT_SECRET: 'too-short-secret' }),
    ).toThrow('Invalid environment variables');

    expect(() =>
      validate({
        ...validConfig,
        CUSTOMER_JWT_SECRET: validConfig.JWT_SECRET,
      }),
    ).toThrow('Invalid environment variables');

    expect(() =>
      validate({
        ...validConfig,
        NODE_ENV: 'production',
        STOREFRONT_URL: 'https://peykermoda.com',
        TURNSTILE_SECRET_KEY: 'turnstile-prod-secret',
        CUSTOMER_JWT_SECRET: 'super-secret-key-change-in-production',
      }),
    ).toThrow('Insecure JWT secret in production');

    const custom = validate({
      ...validConfig,
      CUSTOMER_JWT_EXPIRES_IN: '10m',
      CUSTOMER_REFRESH_TTL_DAYS: '14',
    });
    expect(custom.CUSTOMER_JWT_EXPIRES_IN).toBe('10m');
    expect(custom.CUSTOMER_REFRESH_TTL_DAYS).toBe(14);

    expect(() =>
      validate({ ...validConfig, CUSTOMER_REFRESH_TTL_DAYS: '0' }),
    ).toThrow('Invalid environment variables');
  });

  it('defaults STOREFRONT_URL to http://localhost:3500 in development and requires valid https:// URL in production (O4)', () => {
    expect(DEFAULT_STOREFRONT_URL).toBe('http://localhost:3500');
    expect(validate(validConfig).STOREFRONT_URL).toBe(DEFAULT_STOREFRONT_URL);
    expect(
      validate({ ...validConfig, STOREFRONT_URL: '' }).STOREFRONT_URL,
    ).toBe('http://localhost:3500');

    // Production: missing or empty STOREFRONT_URL rejected
    expect(() => validate({ ...validConfig, NODE_ENV: 'production' })).toThrow(
      'Invalid environment variables',
    );
    expect(() =>
      validate({ ...validConfig, NODE_ENV: 'production', STOREFRONT_URL: '' }),
    ).toThrow('Invalid environment variables');

    // Production: non-https URL rejected
    expect(() =>
      validate({
        ...validConfig,
        NODE_ENV: 'production',
        STOREFRONT_URL: 'http://peykermoda.com',
      }),
    ).toThrow('Invalid environment variables');

    // Production: valid https URL accepted (with TURNSTILE_SECRET_KEY)
    const prod = validate({
      ...validConfig,
      NODE_ENV: 'production',
      STOREFRONT_URL: 'https://peykermoda.com',
      TURNSTILE_SECRET_KEY: 'turnstile-prod-secret',
    });
    expect(prod.STOREFRONT_URL).toBe('https://peykermoda.com');
  });

  it('requires TURNSTILE_SECRET_KEY in production and allows omitting it outside production', () => {
    expect(validate(validConfig).TURNSTILE_SECRET_KEY).toBeUndefined();
    expect(
      validate({ ...validConfig, TURNSTILE_SECRET_KEY: '' })
        .TURNSTILE_SECRET_KEY,
    ).toBeUndefined();

    expect(() =>
      validate({
        ...validConfig,
        NODE_ENV: 'production',
        STOREFRONT_URL: 'https://peykermoda.com',
      }),
    ).toThrow('Invalid environment variables');

    expect(() =>
      validate({
        ...validConfig,
        NODE_ENV: 'production',
        STOREFRONT_URL: 'https://peykermoda.com',
        TURNSTILE_SECRET_KEY: '   ',
      }),
    ).toThrow('Invalid environment variables');

    const prod = validate({
      ...validConfig,
      NODE_ENV: 'production',
      STOREFRONT_URL: 'https://peykermoda.com',
      TURNSTILE_SECRET_KEY: 'cf-turnstile-secret-123',
    });
    expect(prod.TURNSTILE_SECRET_KEY).toBe('cf-turnstile-secret-123');
  });

  it('defaults TRUST_CLOUDFLARE_IP to false, parses true/false strictly, and accepts optional TURNSTILE_ALLOWED_HOSTNAMES', () => {
    expect(validate(validConfig).TRUST_CLOUDFLARE_IP).toBe(false);
    expect(
      validate({ ...validConfig, TRUST_CLOUDFLARE_IP: '' }).TRUST_CLOUDFLARE_IP,
    ).toBe(false);
    expect(
      validate({ ...validConfig, TRUST_CLOUDFLARE_IP: 'false' })
        .TRUST_CLOUDFLARE_IP,
    ).toBe(false);
    expect(
      validate({ ...validConfig, TRUST_CLOUDFLARE_IP: 'true' })
        .TRUST_CLOUDFLARE_IP,
    ).toBe(true);
    expect(() =>
      validate({ ...validConfig, TRUST_CLOUDFLARE_IP: 'yes' }),
    ).toThrow('Invalid environment variables');

    expect(validate(validConfig).TURNSTILE_ALLOWED_HOSTNAMES).toBeUndefined();
    expect(
      validate({
        ...validConfig,
        TURNSTILE_ALLOWED_HOSTNAMES: 'peykermoda.com,www.peykermoda.com',
      }).TURNSTILE_ALLOWED_HOSTNAMES,
    ).toBe('peykermoda.com,www.peykermoda.com');
  });

  it('derives customer refresh cookie path from configured API prefix', () => {
    expect(buildCustomerRefreshCookiePath()).toBe('/api/store/auth');
    expect(buildCustomerRefreshCookiePath('api')).toBe('/api/store/auth');
    expect(buildCustomerRefreshCookiePath('/v2/')).toBe('/v2/store/auth');
    expect(buildCustomerRefreshCookiePath('v1/api')).toBe('/v1/api/store/auth');
    expect(buildCustomerRefreshCookiePath('')).toBe('/store/auth');
  });
});
