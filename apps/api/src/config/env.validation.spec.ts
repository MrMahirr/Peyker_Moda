import { validate } from './env.validation';

describe('Environment Validation', () => {
  const validConfig = {
    NODE_ENV: 'development',
    PORT: '3000',
    JWT_SECRET: 'super-secret-key-change-in-production-long-enough',
    DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
    ADMIN_EMAIL: 'admin@peyker.com',
    ADMIN_PASSWORD: 'securePassword123',
  };

  it('should validate a correct config', () => {
    const result = validate(validConfig);
    expect(result.PORT).toBe(3000);
    expect(result.NODE_ENV).toBe('development');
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
});
