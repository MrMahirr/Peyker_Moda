import {
  buildPhoneMatchCandidates,
  buildTurkishPhoneLookupVariants,
  normalizeTurkishMobilePhone,
  normalizeTurkishPhone,
  resolvePhoneStorageValue,
} from './phone.util';

describe('resolvePhoneStorageValue', () => {
  it('writes valid Turkish numbers as E.164', () => {
    expect(resolvePhoneStorageValue('0532 123 45 67')).toBe('+905321234567');
    expect(resolvePhoneStorageValue('02121234567')).toBe('+902121234567');
  });

  it('keeps the raw value for invalid or foreign numbers', () => {
    expect(resolvePhoneStorageValue('+44 20 7946 0958')).toBe(
      '+44 20 7946 0958',
    );
    expect(resolvePhoneStorageValue('123')).toBe('123');
  });
});

describe('buildPhoneMatchCandidates', () => {
  it('includes E.164 and raw variants for Turkish numbers', () => {
    expect(buildPhoneMatchCandidates('0532 123 45 67')).toEqual(
      expect.arrayContaining([
        '+905321234567',
        '05321234567',
        '0532 123 45 67',
      ]),
    );
  });

  it('falls back to the raw value for foreign numbers and is empty for blank input', () => {
    expect(buildPhoneMatchCandidates('+44 20 7946 0958')).toEqual([
      '+44 20 7946 0958',
    ]);
    expect(buildPhoneMatchCandidates('   ')).toEqual([]);
    expect(buildPhoneMatchCandidates(undefined)).toEqual([]);
  });
});

describe('normalizeTurkishMobilePhone', () => {
  it.each([
    ['05321234567', '+905321234567'],
    ['0532 123 45 67', '+905321234567'],
    ['0 (532) 123-45-67', '+905321234567'],
    ['5321234567', '+905321234567'],
    ['532 123 45 67', '+905321234567'],
    ['+905321234567', '+905321234567'],
    ['+90 532 123 45 67', '+905321234567'],
    ['+90 (532) 123.45.67', '+905321234567'],
    ['905321234567', '+905321234567'],
    ['00905321234567', '+905321234567'],
    ['  +90 505 987 65 43  ', '+905059876543'],
  ])('normalizes "%s" to "%s"', (input, expected) => {
    expect(normalizeTurkishMobilePhone(input)).toBe(expected);
  });

  it.each([
    [null],
    [undefined],
    [''],
    ['   '],
    ['02121234567'], // sabit hat (5 ile başlamıyor)
    ['+902121234567'], // sabit hat
    ['0532123456'], // eksik hane
    ['053212345678'], // fazla hane
    ['+14155552671'], // yurtdışı numara
    ['+05321234567'], // hatalı +0 önek
    ['+5321234567'], // ülke kodu eksik +
    ['0532abc4567'], // harf içeriyor
    ['++905321234567'], // çift +
  ])('returns null for invalid phone "%s"', (input) => {
    expect(normalizeTurkishMobilePhone(input as any)).toBeNull();
  });
});

describe('normalizeTurkishPhone', () => {
  it.each([
    ['05551234567', '+905551234567'],
    ['+90 555-123-45-67', '+905551234567'],
    ['555 123 45 67', '+905551234567'],
    ['0212 555 12 34', '+902125551234'],
    ['+902125551234', '+902125551234'],
  ])('normalizes "%s" to "%s"', (input, expected) => {
    expect(normalizeTurkishPhone(input)).toBe(expected);
  });

  it.each([[null], [undefined], [''], ['123'], ['01121234567'], ['abc']])(
    'returns null for invalid phone "%s"',
    (input) => {
      expect(normalizeTurkishPhone(input as any)).toBeNull();
    },
  );
});

describe('buildTurkishPhoneLookupVariants', () => {
  it('generates canonical, local, spaced, dashed, and parenthesized lookup variants for valid Turkish phones', () => {
    const variants = buildTurkishPhoneLookupVariants('0555 123 45 67');

    expect(variants).toEqual(
      expect.arrayContaining([
        '+905551234567',
        '05551234567',
        '5551234567',
        '905551234567',
        '00905551234567',
        '0555 123 45 67',
        '0555-123-45-67',
        '0 (555) 123 45 67',
        '0 (555) 123-45-67',
        '+90 555 123 45 67',
        '+90 (555) 123-45-67',
      ]),
    );
    expect(new Set(variants).size).toBe(variants.length);
  });

  it('includes raw trimmed input when non-standard spacing is provided and returns empty array for invalid input', () => {
    expect(buildTurkishPhoneLookupVariants('  0555  123 45 67  ')).toContain(
      '0555  123 45 67',
    );
    expect(buildTurkishPhoneLookupVariants('gecersiz')).toEqual([]);
    expect(buildTurkishPhoneLookupVariants(null)).toEqual([]);
  });
});
