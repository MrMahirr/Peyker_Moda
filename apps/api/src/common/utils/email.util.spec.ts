import { normalizeEmail } from './email.util';

describe('normalizeEmail', () => {
  it('trims whitespace and lowercases valid email strings', () => {
    expect(normalizeEmail('  Ayse.Yilmaz@Example.COM  ')).toBe(
      'ayse.yilmaz@example.com',
    );
    expect(normalizeEmail('TEST@PEYKERMODA.COM')).toBe('test@peykermoda.com');
  });

  it('returns null for empty, whitespace-only, or non-string values', () => {
    expect(normalizeEmail('')).toBeNull();
    expect(normalizeEmail('   ')).toBeNull();
    expect(normalizeEmail(null)).toBeNull();
    expect(normalizeEmail(undefined)).toBeNull();
  });
});
