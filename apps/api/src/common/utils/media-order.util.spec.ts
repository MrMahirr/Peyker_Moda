import { orderMediaByIds } from './media-order.util';

describe('orderMediaByIds', () => {
  const mediaA = { id: 'media-a', url: 'https://cdn.example/a.jpg', alt: 'A' };
  const mediaB = { id: 'media-b', url: 'https://cdn.example/b.jpg', alt: 'B' };
  const mediaC = { id: 'media-c', url: 'https://cdn.example/c.jpg', alt: 'C' };

  it('preserves requested mediaIds order even when DB rows arrive in reverse order', () => {
    const result = orderMediaByIds(
      ['media-c', 'media-a', 'media-b'],
      [mediaA, mediaB, mediaC],
    );

    expect(result).toEqual({
      ordered: [mediaC, mediaA, mediaB],
      missingIds: [],
    });
  });

  it('deduplicates repeated mediaIds keeping the first occurrence position', () => {
    const result = orderMediaByIds(
      ['media-b', 'media-a', 'media-b', 'media-c', 'media-a'],
      [mediaA, mediaB, mediaC],
    );

    expect(result).toEqual({
      ordered: [mediaB, mediaA, mediaC],
      missingIds: [],
    });
  });

  it('skips missing mediaIds and reports them once in missingIds', () => {
    const result = orderMediaByIds(
      [
        'media-missing-1',
        'media-b',
        'media-missing-2',
        'media-missing-1',
        'media-a',
      ],
      [mediaA, mediaB],
    );

    expect(result).toEqual({
      ordered: [mediaB, mediaA],
      missingIds: ['media-missing-1', 'media-missing-2'],
    });
  });

  it('handles empty mediaIds and empty mediaRows', () => {
    expect(orderMediaByIds([], [mediaA, mediaB])).toEqual({
      ordered: [],
      missingIds: [],
    });

    expect(orderMediaByIds(['media-a', 'media-b'], [])).toEqual({
      ordered: [],
      missingIds: ['media-a', 'media-b'],
    });

    expect(orderMediaByIds([], [])).toEqual({
      ordered: [],
      missingIds: [],
    });
  });
});
