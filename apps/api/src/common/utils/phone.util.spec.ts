import { normalizeTurkishMobilePhone } from './phone.util';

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
