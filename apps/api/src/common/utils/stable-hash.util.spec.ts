import { stableSha256, stableStringify } from './stable-hash.util';

describe('stable-hash.util', () => {
  it('serializes independent of object key order (nested too)', () => {
    const a = { b: 1, a: { y: [1, { q: 1, p: 2 }], x: 'k' } };
    const b = { a: { x: 'k', y: [1, { p: 2, q: 1 }] }, b: 1 };
    expect(stableStringify(a)).toBe(stableStringify(b));
    expect(stableSha256(a)).toBe(stableSha256(b));
  });

  it('keeps array order significant', () => {
    expect(stableSha256({ items: [1, 2] })).not.toBe(
      stableSha256({ items: [2, 1] }),
    );
  });

  it('ignores undefined fields and differs when a value changes', () => {
    expect(stableSha256({ a: 1, b: undefined })).toBe(stableSha256({ a: 1 }));
    expect(stableSha256({ a: 1 })).not.toBe(stableSha256({ a: 2 }));
  });

  it('returns 64-char hex sha256', () => {
    expect(stableSha256({ a: 1 })).toMatch(/^[0-9a-f]{64}$/);
  });
});
