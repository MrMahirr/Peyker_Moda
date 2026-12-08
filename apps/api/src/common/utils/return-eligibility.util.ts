import { OrderStatus, Prisma } from '@prisma/client';

export const CUSTOMER_RETURN_WINDOW_DAYS = 14;
export const CUSTOMER_RETURN_WINDOW_MS =
  CUSTOMER_RETURN_WINDOW_DAYS * 24 * 60 * 60 * 1000;

export const CUSTOMER_RETURN_WINDOW_EXPIRED_MESSAGE =
  'İade süresi dolmuştur. Ayıplı ürün bildirimi için bizimle iletişime geçin.';

export const CUSTOMER_RETURN_INELIGIBLE_STATUS_MESSAGE =
  'Yalnızca teslim edilmiş veya tamamlanmış siparişler için iade talebi oluşturulabilir.';

export const CUSTOMER_RETURN_ELIGIBLE_STATUSES: ReadonlySet<OrderStatus> =
  new Set([OrderStatus.DELIVERED, OrderStatus.COMPLETED]);

const customerReturnEligibilityOrderSelect =
  Prisma.validator<Prisma.OrderSelect>()({
    status: true,
    deliveredAt: true,
    shipments: {
      select: {
        deliveredAt: true,
      },
    },
  });

type CustomerReturnEligibilityOrderPayload = Prisma.OrderGetPayload<{
  select: typeof customerReturnEligibilityOrderSelect;
}>;

export interface CustomerReturnEligibilityInput {
  status: CustomerReturnEligibilityOrderPayload['status'];
  deliveredAt: CustomerReturnEligibilityOrderPayload['deliveredAt'];
  updatedAt?: Date | null;
  createdAt?: Date | null;
  shipments?: CustomerReturnEligibilityOrderPayload['shipments'] | null;
}

export interface CustomerReturnEligibilityResult {
  isStatusEligible: boolean;
  isWithinWindow: boolean;
  canReturn: boolean;
  deliveredReferenceAt: Date | null;
  returnDeadline: string | null;
}

function toValidDate(value: Date | null | undefined): Date | null {
  if (!value) {
    return null;
  }
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Siparişin teslim referans tarihini belirler:
 * 1) `order.deliveredAt` varsa onu kullanır.
 * 2) Yoksa `order.shipments` içindeki en son `deliveredAt` değerini kullanır.
 * 3) İkisi de yoksa `null` döner (`updatedAt` / `createdAt` yedeği kullanılmaz).
 */
export function resolveOrderDeliveryReferenceDate(
  order: Pick<CustomerReturnEligibilityInput, 'deliveredAt' | 'shipments'>,
): Date | null {
  const orderDeliveredAt = toValidDate(order.deliveredAt);
  if (orderDeliveredAt) {
    return orderDeliveredAt;
  }

  const shipmentDates = (order.shipments ?? [])
    .map((shipment) => toValidDate(shipment?.deliveredAt))
    .filter((date): date is Date => date !== null)
    .sort((a, b) => b.getTime() - a.getTime());

  if (shipmentDates.length > 0) {
    return shipmentDates[0];
  }

  return null;
}

/**
 * Müşteri iade uygunluğunu ve son iade tarihini tek yerde hesaplar (DRY).
 * Hem `ReturnsService.createCustomerReturn` hem de `toStorefrontCustomerOrder` tarafından kullanılır.
 *
 * Not: DELIVERED/COMPLETED durumunda hem `order.deliveredAt` hem `shipments.deliveredAt`
 * boşsa 14 günlük pencere hesaplanamaz; müşteri aleyhine karar vermemek için iadeye
 * izin verilir (`isWithinWindow: true`) ancak `returnDeadline: null` döner.
 */
export function evaluateCustomerReturnEligibility(
  order: CustomerReturnEligibilityInput,
  options?: {
    now?: Date;
    totalReturnableQuantity?: number | null;
  },
): CustomerReturnEligibilityResult {
  const isStatusEligible = CUSTOMER_RETURN_ELIGIBLE_STATUSES.has(order.status);
  if (!isStatusEligible) {
    return {
      isStatusEligible: false,
      isWithinWindow: false,
      canReturn: false,
      deliveredReferenceAt: null,
      returnDeadline: null,
    };
  }

  const hasReturnableUnits =
    options?.totalReturnableQuantity === undefined ||
    options?.totalReturnableQuantity === null
      ? true
      : options.totalReturnableQuantity > 0;

  const now = options?.now ?? new Date();
  const deliveredReferenceAt = resolveOrderDeliveryReferenceDate(order);
  if (!deliveredReferenceAt) {
    return {
      isStatusEligible: true,
      isWithinWindow: true,
      canReturn: hasReturnableUnits,
      deliveredReferenceAt: null,
      returnDeadline: null,
    };
  }

  const deadlineDate = new Date(
    deliveredReferenceAt.getTime() + CUSTOMER_RETURN_WINDOW_MS,
  );
  const isWithinWindow = now.getTime() <= deadlineDate.getTime();

  return {
    isStatusEligible: true,
    isWithinWindow,
    canReturn: isWithinWindow && hasReturnableUnits,
    deliveredReferenceAt,
    returnDeadline: deadlineDate.toISOString(),
  };
}
