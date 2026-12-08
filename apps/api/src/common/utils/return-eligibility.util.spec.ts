import { OrderStatus } from '@prisma/client';
import {
  CUSTOMER_RETURN_WINDOW_DAYS,
  evaluateCustomerReturnEligibility,
  resolveOrderDeliveryReferenceDate,
} from './return-eligibility.util';

describe('evaluateCustomerReturnEligibility', () => {
  const now = new Date('2026-06-20T12:00:00.000Z');

  it('returns canReturn=false and returnDeadline=null for non-DELIVERED/COMPLETED statuses', () => {
    for (const status of [
      OrderStatus.PENDING,
      OrderStatus.CONFIRMED,
      OrderStatus.PROCESSING,
      OrderStatus.SHIPPED,
      OrderStatus.CANCELLED,
      OrderStatus.RETURNED,
    ]) {
      const result = evaluateCustomerReturnEligibility(
        {
          status,
          deliveredAt: new Date('2026-06-19T12:00:00.000Z'),
          updatedAt: new Date('2026-06-19T12:00:00.000Z'),
        },
        { now },
      );
      expect(result.isStatusEligible).toBe(false);
      expect(result.canReturn).toBe(false);
      expect(result.returnDeadline).toBeNull();
    }
  });

  it('prioritizes order.deliveredAt over shipments.deliveredAt and order.updatedAt', () => {
    const orderDeliveredAt = new Date('2026-06-12T10:00:00.000Z');
    const shipmentDeliveredAt = new Date('2026-06-01T10:00:00.000Z');

    const result = evaluateCustomerReturnEligibility(
      {
        status: OrderStatus.DELIVERED,
        deliveredAt: orderDeliveredAt,
        updatedAt: new Date('2026-06-19T10:00:00.000Z'),
        shipments: [{ deliveredAt: shipmentDeliveredAt }],
      },
      { now },
    );

    const expectedDeadline = new Date(
      orderDeliveredAt.getTime() +
        CUSTOMER_RETURN_WINDOW_DAYS * 24 * 60 * 60 * 1000,
    ).toISOString();
    expect(result.isStatusEligible).toBe(true);
    expect(result.isWithinWindow).toBe(true);
    expect(result.canReturn).toBe(true);
    expect(result.deliveredReferenceAt).toEqual(orderDeliveredAt);
    expect(result.returnDeadline).toBe(expectedDeadline);
  });

  it('falls back to latest shipment deliveredAt when order.deliveredAt is null', () => {
    const deliveredAt = new Date('2026-06-10T10:00:00.000Z');
    const result = evaluateCustomerReturnEligibility(
      {
        status: OrderStatus.DELIVERED,
        deliveredAt: null,
        updatedAt: new Date('2026-06-19T10:00:00.000Z'),
        shipments: [
          { deliveredAt: new Date('2026-06-01T10:00:00.000Z') },
          { deliveredAt },
        ],
      },
      { now },
    );

    const expectedDeadline = new Date(
      deliveredAt.getTime() + CUSTOMER_RETURN_WINDOW_DAYS * 24 * 60 * 60 * 1000,
    ).toISOString();
    expect(result.isStatusEligible).toBe(true);
    expect(result.isWithinWindow).toBe(true);
    expect(result.canReturn).toBe(true);
    expect(result.returnDeadline).toBe(expectedDeadline);
  });

  it('rejects when order.deliveredAt is older than 14 days even if updatedAt is recent', () => {
    const fifteenDaysAgo = new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000);
    const expired = evaluateCustomerReturnEligibility(
      {
        status: OrderStatus.DELIVERED,
        deliveredAt: fifteenDaysAgo,
        updatedAt: now,
        shipments: [],
      },
      { now },
    );

    expect(expired.isStatusEligible).toBe(true);
    expect(expired.isWithinWindow).toBe(false);
    expect(expired.canReturn).toBe(false);
    expect(expired.returnDeadline).not.toBeNull();
  });

  it('does NOT fall back to updatedAt when both order.deliveredAt and shipment deliveredAt are null; allows return with returnDeadline=null', () => {
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const result = evaluateCustomerReturnEligibility(
      {
        status: OrderStatus.COMPLETED,
        deliveredAt: null,
        updatedAt: thirtyDaysAgo,
        createdAt: thirtyDaysAgo,
        shipments: [{ deliveredAt: null }],
      },
      { now },
    );

    expect(
      resolveOrderDeliveryReferenceDate({
        deliveredAt: null,
        shipments: [{ deliveredAt: null }],
      }),
    ).toBeNull();
    expect(result.isStatusEligible).toBe(true);
    expect(result.isWithinWindow).toBe(true);
    expect(result.canReturn).toBe(true);
    expect(result.deliveredReferenceAt).toBeNull();
    expect(result.returnDeadline).toBeNull();
  });

  it('sets canReturn=false when totalReturnableQuantity is 0 (both with and without deliveredAt)', () => {
    const withDeliveredAt = evaluateCustomerReturnEligibility(
      {
        status: OrderStatus.DELIVERED,
        deliveredAt: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
      },
      { now, totalReturnableQuantity: 0 },
    );
    expect(withDeliveredAt.isWithinWindow).toBe(true);
    expect(withDeliveredAt.canReturn).toBe(false);
    expect(withDeliveredAt.returnDeadline).not.toBeNull();

    const withoutDeliveredAt = evaluateCustomerReturnEligibility(
      {
        status: OrderStatus.DELIVERED,
        deliveredAt: null,
        shipments: [],
      },
      { now, totalReturnableQuantity: 0 },
    );
    expect(withoutDeliveredAt.isWithinWindow).toBe(true);
    expect(withoutDeliveredAt.canReturn).toBe(false);
    expect(withoutDeliveredAt.returnDeadline).toBeNull();
  });
});
