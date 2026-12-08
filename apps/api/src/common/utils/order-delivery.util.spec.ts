import {
  OrderDeliveryClient,
  buildOrderDeliveredAtPatch,
  stampOrderDeliveredAtIfNull,
} from './order-delivery.util';

describe('order-delivery.util', () => {
  it('buildOrderDeliveredAtPatch sets deliveredAt when missing and preserves when already set', () => {
    const now = new Date('2026-12-07T10:00:00.000Z');
    const existing = new Date('2026-12-01T08:00:00.000Z');

    expect(buildOrderDeliveredAtPatch(null, now)).toEqual({ deliveredAt: now });
    expect(buildOrderDeliveredAtPatch(undefined, now)).toEqual({
      deliveredAt: now,
    });
    expect(buildOrderDeliveredAtPatch(existing, now)).toEqual({});
  });

  it('stampOrderDeliveredAtIfNull updates only orders where deliveredAt is null', async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const deliveredAt = new Date('2026-12-07T10:30:00.000Z');

    await stampOrderDeliveredAtIfNull(
      { order: { updateMany } } as unknown as OrderDeliveryClient,
      'ord-123',
      deliveredAt,
    );

    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(updateMany).toHaveBeenCalledWith({
      where: {
        id: 'ord-123',
        deliveredAt: null,
      },
      data: {
        deliveredAt,
      },
    });
  });
});
