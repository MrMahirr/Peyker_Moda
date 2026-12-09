import {
  OrderStatus,
  PaymentAttemptStatus,
  PaymentKind,
  PaymentMethod,
  PaymentStatus,
  Prisma,
} from '@prisma/client';
import { evaluateCustomerReturnEligibility, toCents } from '../../common/utils';
import { hasFrozenContractDocuments } from '../legal/legal.types';

export const MIN_PAYMENT_RETRY_RESERVATION_WINDOW_MS = 5 * 60_000;

const FAILED_PAYMENT_ATTEMPT_STATUSES: ReadonlySet<unknown> = new Set([
  PaymentAttemptStatus.FAILED,
  PaymentAttemptStatus.EXPIRED,
  PaymentAttemptStatus.CANCELLED,
  PaymentAttemptStatus.REFUNDED,
  PaymentAttemptStatus.REFUND_REQUIRED,
  PaymentAttemptStatus.REFUND_IN_PROGRESS,
]);

const RETRY_BLOCKING_PAYMENT_ATTEMPT_STATUSES: ReadonlySet<unknown> = new Set([
  PaymentAttemptStatus.REFUND_REQUIRED,
  PaymentAttemptStatus.REFUND_IN_PROGRESS,
  PaymentAttemptStatus.SUCCEEDED,
]);

export type StorefrontOrderPaymentState =
  | 'PAID'
  | 'PENDING'
  | 'FAILED'
  | 'CANCELLED';

export interface StorefrontOrderPaymentStatus {
  orderId: string;
  orderNumber: string;
  paymentMethod: PaymentMethod | string;
  totalAmount: number;
  paymentState: StorefrontOrderPaymentState;
  canRetryPayment: boolean;
  reservationExpiresAt: string | null;
}

// ========== CUSTOMER PROJECTIONS & MAPPERS ==========

/**
 * CustomerJwtStrategy ve CustomerSessionService tarafından auth doğrulaması
 * ve dahili fiyat listesi (groupId) çözümlemesi için çekilen güvenli alanlar.
 * password hash'i BU projeksiyonda ASLA okunmaz; hasPassword yalnızca gerektiğinde
 * veritabanında password IS NOT NULL sayılarak (count) ayrıca türetilir.
 * googleId, notes, totalSpent, loyaltyPoints çekilmez.
 */
export const CUSTOMER_AUTH_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  phone: true,
  isActive: true,
  groupId: true,
  marketingConsent: true,
  emailVerifiedAt: true,
} as const satisfies Prisma.CustomerSelect;

export interface AuthenticatedCustomer {
  id: string;
  email: string | null;
  firstName: string;
  lastName: string;
  phone: string | null;
  isActive: boolean;
  groupId: string | null;
  marketingConsent: boolean;
  emailVerified: boolean;
  hasPassword?: boolean;
  sessionId: string;
}

export interface PublicCustomer {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  emailVerified: boolean;
  hasPassword: boolean;
  marketingConsent: boolean;
}

/**
 * Storefront kimlik doğrulama ve profil yanıtları için açık müşteri projeksiyonu.
 * Hassas ve dahili alanları (password, googleId, notes, groupId, totalSpent, loyaltyPoints vb.) dışlar.
 */
export function toPublicCustomer(customer: {
  id: string;
  firstName: string;
  lastName: string;
  email?: string | null;
  phone?: string | null;
  emailVerified?: boolean;
  emailVerifiedAt?: Date | string | null;
  hasPassword?: boolean;
  password?: string | null;
  marketingConsent?: boolean | null;
}): PublicCustomer {
  return {
    id: customer.id,
    firstName: customer.firstName,
    lastName: customer.lastName,
    email: customer.email ?? null,
    phone: customer.phone ?? null,
    emailVerified:
      typeof customer.emailVerified === 'boolean'
        ? customer.emailVerified
        : Boolean(customer.emailVerifiedAt),
    hasPassword:
      typeof customer.hasPassword === 'boolean'
        ? customer.hasPassword
        : Boolean(customer.password),
    marketingConsent: Boolean(customer.marketingConsent),
  };
}

// ========== PRODUCT PROJECTIONS ==========

export const STOREFRONT_CATEGORY_SELECT = {
  id: true,
  name: true,
  slug: true,
} as const satisfies Prisma.CategorySelect;

export const STOREFRONT_LIST_VARIANT_SELECT = {
  id: true,
  size: true,
  color: true,
  stock: true,
  price: true,
} as const satisfies Prisma.VariantSelect;

export const STOREFRONT_DETAIL_VARIANT_SELECT = {
  id: true,
  sku: true,
  size: true,
  color: true,
  stock: true,
  price: true,
} as const satisfies Prisma.VariantSelect;

export const STOREFRONT_ACTIVE_IN_STOCK_VARIANT_WHERE = {
  isActive: true,
  stock: { gt: 0 },
} as const satisfies Prisma.VariantWhereInput;

export function toIsoDateString(
  value: Date | string | null | undefined,
): string | undefined {
  if (!value) {
    return undefined;
  }
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

const STOREFRONT_PRODUCT_BASE_SELECT = {
  id: true,
  name: true,
  slug: true,
  description: true,
  sku: true,
  brand: true,
  basePrice: true,
  salePrice: true,
  images: true,
  createdAt: true,
  updatedAt: true,
  category: { select: STOREFRONT_CATEGORY_SELECT },
} as const satisfies Prisma.ProductSelect;

export const STOREFRONT_PRODUCT_PRICE_RANGE_SELECT = {
  id: true,
  basePrice: true,
  salePrice: true,
  categoryId: true,
  variants: {
    where: STOREFRONT_ACTIVE_IN_STOCK_VARIANT_WHERE,
    select: {
      price: true,
    },
  },
} as const satisfies Prisma.ProductSelect;

export const STOREFRONT_PRODUCT_LIST_SELECT = {
  ...STOREFRONT_PRODUCT_BASE_SELECT,
  variants: {
    where: STOREFRONT_ACTIVE_IN_STOCK_VARIANT_WHERE,
    select: STOREFRONT_LIST_VARIANT_SELECT,
  },
  _count: { select: { variants: true } },
} as const satisfies Prisma.ProductSelect;

export const STOREFRONT_PRODUCT_DETAIL_SELECT = {
  ...STOREFRONT_PRODUCT_BASE_SELECT,
  variants: {
    where: STOREFRONT_ACTIVE_IN_STOCK_VARIANT_WHERE,
    select: STOREFRONT_DETAIL_VARIANT_SELECT,
    orderBy: [{ size: 'asc' }, { color: 'asc' }],
  },
} as const satisfies Prisma.ProductSelect;

export const STOREFRONT_RELATED_PRODUCT_SELECT = {
  ...STOREFRONT_PRODUCT_BASE_SELECT,
  variants: {
    where: STOREFRONT_ACTIVE_IN_STOCK_VARIANT_WHERE,
    select: STOREFRONT_LIST_VARIANT_SELECT,
  },
} as const satisfies Prisma.ProductSelect;

// ========== ORDER PROJECTIONS & MAPPERS ==========

const STOREFRONT_ORDER_ITEM_SELECT = {
  id: true,
  variantId: true,
  quantity: true,
  unitPrice: true,
  total: true,
  variant: {
    select: {
      size: true,
      color: true,
      product: {
        select: {
          name: true,
          images: true,
        },
      },
    },
  },
} as const satisfies Prisma.OrderItemSelect;

export const STOREFRONT_CUSTOMER_ORDER_SELECT = {
  id: true,
  orderNumber: true,
  status: true,
  paymentStatus: true,
  subtotal: true,
  discountAmount: true,
  shippingCost: true,
  totalAmount: true,
  paidAmount: true,
  shippingAddress: true,
  cargoTrackingCode: true,
  cargoProvider: true,
  reservationExpiresAt: true,
  contractSnapshot: true,
  deliveredAt: true,
  createdAt: true,
  updatedAt: true,
  items: {
    select: STOREFRONT_ORDER_ITEM_SELECT,
  },
  payments: {
    select: {
      method: true,
      kind: true,
      status: true,
      amount: true,
    },
    orderBy: { createdAt: 'asc' },
  },
  paymentAttempts: {
    select: {
      status: true,
      expiresAt: true,
      createdAt: true,
    },
    orderBy: { createdAt: 'desc' },
  },
  shipments: {
    select: {
      deliveredAt: true,
    },
  },
} as const satisfies Prisma.OrderSelect;

export const STOREFRONT_ORDER_PAYMENT_STATUS_SELECT = {
  id: true,
  orderNumber: true,
  status: true,
  paymentStatus: true,
  totalAmount: true,
  paidAmount: true,
  reservationExpiresAt: true,
  payments: {
    select: {
      method: true,
      kind: true,
      status: true,
    },
    orderBy: { createdAt: 'asc' },
  },
  paymentAttempts: {
    select: {
      status: true,
      expiresAt: true,
      createdAt: true,
    },
    orderBy: { createdAt: 'desc' },
  },
  shipments: {
    select: {
      deliveredAt: true,
    },
  },
} as const satisfies Prisma.OrderSelect;

export const STOREFRONT_TRACK_ORDER_SELECT = {
  id: true,
  orderNumber: true,
  customerId: true,
  status: true,
  paymentStatus: true,
  totalAmount: true,
  paidAmount: true,
  reservationExpiresAt: true,
  cargoTrackingCode: true,
  cargoProvider: true,
  shippingAddress: true,
  createdAt: true,
  customer: {
    select: {
      id: true,
      email: true,
    },
  },
  payments: {
    select: {
      method: true,
      kind: true,
      status: true,
    },
    orderBy: { createdAt: 'asc' },
  },
  paymentAttempts: {
    select: {
      status: true,
      expiresAt: true,
      createdAt: true,
    },
    orderBy: { createdAt: 'desc' },
  },
  items: {
    select: {
      variantId: true,
      quantity: true,
      total: true,
      variant: {
        select: {
          size: true,
          color: true,
          product: {
            select: {
              name: true,
              images: true,
            },
          },
        },
      },
    },
  },
} as const satisfies Prisma.OrderSelect;

export interface OrderPaymentComputationInput {
  status: unknown;
  paymentStatus: unknown;
  paidAmount?: unknown;
  reservationExpiresAt?: Date | string | null;
  payments?: Array<{
    method?: unknown;
    kind?: unknown;
    status?: unknown;
  }>;
  paymentAttempts?: Array<{
    status?: unknown;
    expiresAt?: Date | string | null;
    createdAt?: Date | string | null;
  }>;
}

export function resolveOrderPaymentMethod(
  order: Pick<OrderPaymentComputationInput, 'payments' | 'paymentAttempts'>,
): PaymentMethod | string {
  const payments = order.payments ?? [];
  const chargePayments = payments.filter(
    (p) => !p.kind || p.kind === PaymentKind.CHARGE,
  );

  const completedCharge = chargePayments.find(
    (p) => p.status === PaymentStatus.COMPLETED && typeof p.method === 'string',
  );
  if (completedCharge && typeof completedCharge.method === 'string') {
    return completedCharge.method;
  }

  const firstCharge = chargePayments.find((p) => typeof p.method === 'string');
  if (firstCharge && typeof firstCharge.method === 'string') {
    return firstCharge.method;
  }

  const anyPayment = payments.find((p) => typeof p.method === 'string');
  if (anyPayment && typeof anyPayment.method === 'string') {
    return anyPayment.method;
  }

  if ((order.paymentAttempts?.length ?? 0) > 0) {
    return PaymentMethod.CREDIT_CARD;
  }

  return PaymentMethod.OTHER;
}

function getSortedAttemptsDesc(
  attempts: OrderPaymentComputationInput['paymentAttempts'],
) {
  const list = attempts ?? [];
  if (list.length <= 1) {
    return list;
  }

  const allHaveCreatedAt = list.every(
    (a) =>
      a.createdAt !== undefined &&
      a.createdAt !== null &&
      !Number.isNaN(new Date(a.createdAt).getTime()),
  );
  if (!allHaveCreatedAt) {
    return list;
  }

  return [...list].sort(
    (a, b) =>
      new Date(b.createdAt as Date | string).getTime() -
      new Date(a.createdAt as Date | string).getTime(),
  );
}

function isUnexpiredInitializedAttempt(
  attempt: { status?: unknown; expiresAt?: Date | string | null },
  nowMs: number,
): boolean {
  if (attempt.status !== PaymentAttemptStatus.INITIALIZED) {
    return false;
  }
  if (!attempt.expiresAt) {
    return true;
  }
  const expiresMs = new Date(attempt.expiresAt).getTime();
  return !Number.isNaN(expiresMs) && expiresMs > nowMs;
}

/**
 * Sipariş için kartla ödeme yeniden deneme (retry) uygunluğunu hesaplar.
 * Hem GET /store/orders hem GET /store/orders/:id/payment-status tarafından ortak kullanılır (DRY).
 */
export function canRetryOrderPayment(
  order: OrderPaymentComputationInput,
  now: Date = new Date(),
): boolean {
  if (resolveOrderPaymentMethod(order) !== PaymentMethod.CREDIT_CARD) {
    return false;
  }

  if (
    order.status !== OrderStatus.PENDING ||
    order.paymentStatus !== PaymentStatus.PENDING
  ) {
    return false;
  }

  if (toCents(Number(order.paidAmount ?? 0)) !== 0) {
    return false;
  }

  if (!order.reservationExpiresAt) {
    return false;
  }
  const reservationExpiresMs = new Date(order.reservationExpiresAt).getTime();
  const nowMs = now.getTime();
  if (
    Number.isNaN(reservationExpiresMs) ||
    reservationExpiresMs <= nowMs + MIN_PAYMENT_RETRY_RESERVATION_WINDOW_MS
  ) {
    return false;
  }

  const attempts = order.paymentAttempts ?? [];
  const hasBlockingAttempt = attempts.some((attempt) =>
    RETRY_BLOCKING_PAYMENT_ATTEMPT_STATUSES.has(attempt.status),
  );
  if (hasBlockingAttempt) {
    return false;
  }

  const hasOpenAttempt = attempts.some((attempt) =>
    isUnexpiredInitializedAttempt(attempt, nowMs),
  );

  return !hasOpenAttempt;
}

export function resolveOrderPaymentState(
  order: OrderPaymentComputationInput,
  now: Date = new Date(),
): StorefrontOrderPaymentState {
  if (order.status === OrderStatus.CANCELLED) {
    return 'CANCELLED';
  }

  if (order.paymentStatus === PaymentStatus.COMPLETED) {
    return 'PAID';
  }

  if (order.paymentStatus === PaymentStatus.FAILED) {
    return 'FAILED';
  }

  if (
    order.status === OrderStatus.PENDING &&
    order.paymentStatus === PaymentStatus.PENDING
  ) {
    const nowMs = now.getTime();
    const sortedAttempts = getSortedAttemptsDesc(order.paymentAttempts);
    const hasOpenAttempt = sortedAttempts.some((attempt) =>
      isUnexpiredInitializedAttempt(attempt, nowMs),
    );
    if (hasOpenAttempt) {
      return 'PENDING';
    }

    const latestAttempt = sortedAttempts[0];
    if (
      latestAttempt &&
      FAILED_PAYMENT_ATTEMPT_STATUSES.has(latestAttempt.status)
    ) {
      return 'FAILED';
    }

    return 'PENDING';
  }

  return 'PENDING';
}

export function toStorefrontOrderPaymentStatus(
  order: OrderPaymentComputationInput & {
    id: string;
    orderNumber: string;
    totalAmount: unknown;
  },
  now: Date = new Date(),
): StorefrontOrderPaymentStatus {
  const reservationDate = order.reservationExpiresAt
    ? new Date(order.reservationExpiresAt)
    : null;
  const reservationExpiresAt =
    reservationDate && !Number.isNaN(reservationDate.getTime())
      ? reservationDate.toISOString()
      : null;

  return {
    orderId: order.id,
    orderNumber: order.orderNumber,
    paymentMethod: resolveOrderPaymentMethod(order),
    totalAmount: Number(order.totalAmount),
    paymentState: resolveOrderPaymentState(order, now),
    canRetryPayment: canRetryOrderPayment(order, now),
    reservationExpiresAt,
  };
}

export type StorefrontCustomerOrderRow = Prisma.OrderGetPayload<{
  select: typeof STOREFRONT_CUSTOMER_ORDER_SELECT;
}>;

export function toStorefrontCustomerOrder(
  order: StorefrontCustomerOrderRow,
  returnInfo?: unknown,
  now: Date = new Date(),
) {
  const totalReturnableQuantity =
    returnInfo &&
    typeof returnInfo === 'object' &&
    'totalReturnableQuantity' in returnInfo &&
    typeof (returnInfo as { totalReturnableQuantity?: unknown })
      .totalReturnableQuantity === 'number'
      ? (returnInfo as { totalReturnableQuantity: number })
          .totalReturnableQuantity
      : undefined;

  const returnEligibility = evaluateCustomerReturnEligibility(order, {
    now,
    totalReturnableQuantity,
  });

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    paymentStatus: order.paymentStatus,
    subtotal: order.subtotal,
    discountAmount: order.discountAmount,
    shippingCost: order.shippingCost,
    totalAmount: order.totalAmount,
    paidAmount: order.paidAmount ?? 0,
    shippingAddress: order.shippingAddress ?? null,
    cargoTrackingCode: order.cargoTrackingCode ?? null,
    cargoProvider: order.cargoProvider ?? null,
    reservationExpiresAt: order.reservationExpiresAt ?? null,
    canRetryPayment: canRetryOrderPayment(order, now),
    hasContract: hasFrozenContractDocuments(order.contractSnapshot),
    canReturn: returnEligibility.canReturn,
    returnDeadline: returnEligibility.returnDeadline,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt ?? order.createdAt,
    items: (order.items ?? []).map((item) => ({
      id: item.id,
      variantId: item.variantId,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      total: item.total,
      variant: item.variant
        ? {
            size: item.variant.size ?? null,
            color: item.variant.color ?? null,
            product: item.variant.product
              ? {
                  name: item.variant.product.name,
                  images: item.variant.product.images,
                }
              : null,
          }
        : null,
    })),
    payments: (order.payments ?? []).map((payment) => ({
      method: payment.method,
      status: payment.status,
      amount: payment.amount,
    })),
    returnInfo,
  };
}

export function toStorefrontCustomerReturn(ret: {
  id: string;
  orderId: string;
  status: unknown;
  reason: string;
  refundAmount: unknown;
  createdAt: Date | string;
  updatedAt: Date | string;
  items?: Array<{
    id?: string;
    variantId: string;
    quantity: number;
    reason?: string | null;
    refundAmount?: unknown;
  }>;
}) {
  return {
    id: ret.id,
    orderId: ret.orderId,
    status: ret.status,
    reason: ret.reason,
    refundAmount: Number(ret.refundAmount ?? 0),
    createdAt: ret.createdAt,
    updatedAt: ret.updatedAt,
    items: (ret.items ?? []).map((item) => ({
      id: item.id,
      variantId: item.variantId,
      quantity: item.quantity,
      reason: item.reason ?? null,
      refundAmount:
        item.refundAmount !== undefined ? Number(item.refundAmount) : undefined,
    })),
  };
}

export function toTrackedOrder(
  order: {
    id: string;
    orderNumber: string;
    status: unknown;
    paymentStatus: unknown;
    totalAmount: unknown;
    reservationExpiresAt?: Date | string | null;
    cargoTrackingCode?: string | null;
    cargoProvider?: string | null;
    createdAt: Date | string;
    items?: Array<{
      variantId: string;
      quantity: number;
      total: unknown;
      variant?: {
        size?: string | null;
        color?: string | null;
        product?: {
          name?: string;
          images?: unknown;
        } | null;
      } | null;
    }>;
  },
  returnInfo?: unknown,
  paymentSessionToken?: string,
) {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    paymentStatus: order.paymentStatus,
    totalAmount: order.totalAmount,
    reservationExpiresAt: order.reservationExpiresAt ?? null,
    cargoTrackingCode: order.cargoTrackingCode ?? null,
    cargoProvider: order.cargoProvider ?? null,
    trackingNumber: order.cargoTrackingCode ?? null,
    createdAt: order.createdAt,
    returnInfo,
    items: (order.items ?? []).map((item) => ({
      product: item.variant?.product?.name ?? null,
      variantId: item.variantId,
      image: Array.isArray(item.variant?.product?.images)
        ? (item.variant.product.images[0] as string | undefined)
        : undefined,
      size: item.variant?.size ?? null,
      color: item.variant?.color ?? null,
      quantity: item.quantity,
      price: item.total,
    })),
    ...(paymentSessionToken ? { paymentSessionToken } : {}),
  };
}
