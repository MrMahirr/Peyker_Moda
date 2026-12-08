import {
  OrderStatus,
  PaymentAttemptStatus,
  PaymentStatus,
  Prisma,
} from '@prisma/client';

export const ADMIN_PAYMENT_ATTEMPT_SELECT = {
  id: true,
  provider: true,
  status: true,
  price: true,
  paidPrice: true,
  installment: true,
  providerPaymentId: true,
  errorMessage: true,
  createdAt: true,
  updatedAt: true,
} as const satisfies Prisma.PaymentAttemptSelect;

export interface AdminPaymentAttemptItem {
  id: string;
  provider: string;
  status: PaymentAttemptStatus;
  price: number;
  paidPrice: number | null;
  installment: number | null;
  providerPaymentId: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminPaymentAttemptOrderSummary {
  id: string;
  orderNumber: string;
  totalAmount: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  customerName: string;
}

export interface AdminPaymentAttemptWithOrderItem
  extends AdminPaymentAttemptItem {
  order: AdminPaymentAttemptOrderSummary;
}

export interface RawAdminPaymentAttempt {
  id: string;
  provider: string;
  status: PaymentAttemptStatus;
  price: Prisma.Decimal | number | string;
  paidPrice?: Prisma.Decimal | number | string | null;
  installment?: number | null;
  providerPaymentId?: string | null;
  errorMessage?: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export function serializeAdminPaymentAttempt(
  attempt: RawAdminPaymentAttempt,
): AdminPaymentAttemptItem {
  return {
    id: attempt.id,
    provider: attempt.provider,
    status: attempt.status,
    price: Number(attempt.price),
    paidPrice:
      attempt.paidPrice !== null && attempt.paidPrice !== undefined
        ? Number(attempt.paidPrice)
        : null,
    installment: attempt.installment ?? null,
    providerPaymentId: attempt.providerPaymentId ?? null,
    errorMessage: attempt.errorMessage ?? null,
    createdAt:
      attempt.createdAt instanceof Date
        ? attempt.createdAt.toISOString()
        : String(attempt.createdAt),
    updatedAt:
      attempt.updatedAt instanceof Date
        ? attempt.updatedAt.toISOString()
        : String(attempt.updatedAt),
  };
}

export function resolveAdminOrderCustomerName(order: {
  customer?: { firstName?: string | null; lastName?: string | null } | null;
  shippingAddress?: unknown;
}): string {
  const fromCustomer = [order.customer?.firstName, order.customer?.lastName]
    .filter((part): part is string => Boolean(part && part.trim()))
    .map((part) => part.trim())
    .join(' ');
  if (fromCustomer) {
    return fromCustomer;
  }

  if (
    order.shippingAddress &&
    typeof order.shippingAddress === 'object' &&
    !Array.isArray(order.shippingAddress)
  ) {
    const fullName = (order.shippingAddress as Record<string, unknown>)
      .fullName;
    if (typeof fullName === 'string' && fullName.trim()) {
      return fullName.trim();
    }
  }

  return 'Misafir Müşteri';
}

const SENSITIVE_CARD_KEYS = new Set([
  'cardtoken',
  'carduserkey',
  'cardnumber',
  'cvc',
  'cvv',
  'expiremonth',
  'expireyear',
  'cardholdername',
  'pan',
  'paymentcard',
  'cardalias',
]);

/**
 * Sağlayıcı ham yanıtından kart güvenlik/saklama alanlarını (cardToken, cardUserKey,
 * tam kart numarası, CVC vb.) özyinelemeli olarak temizler.
 * BIN / son 4 hane gibi hassas olmayan meta veriler korunur.
 */
export function sanitizeProviderResponse(
  raw: unknown,
): Prisma.InputJsonValue | undefined {
  if (raw === undefined || raw === null) {
    return undefined;
  }

  const sanitizeNode = (value: unknown, depth: number): unknown => {
    if (depth > 8 || value === null || value === undefined) {
      return value;
    }
    if (typeof value === 'bigint') {
      return value.toString();
    }
    if (Array.isArray(value)) {
      return value.map((item) => sanitizeNode(item, depth + 1));
    }
    if (typeof value === 'object') {
      const cleaned: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(
        value as Record<string, unknown>,
      )) {
        if (SENSITIVE_CARD_KEYS.has(key.toLowerCase())) {
          continue;
        }
        if (val !== undefined) {
          cleaned[key] = sanitizeNode(val, depth + 1);
        }
      }
      return cleaned;
    }
    return value;
  };

  return sanitizeNode(raw, 0) as Prisma.InputJsonValue;
}
