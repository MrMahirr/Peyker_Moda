import { Prisma } from '@prisma/client';

// ========== CUSTOMER PROJECTIONS & MAPPERS ==========

/**
 * CustomerJwtStrategy tarafından auth doğrulaması ve dahili fiyat listesi
 * (groupId) çözümlemesi için çekilen güvenli alanlar.
 * password, googleId, notes, totalSpent, loyaltyPoints gibi hassas/iç alanları ASLA çekmez.
 */
export const CUSTOMER_AUTH_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  phone: true,
  isActive: true,
  groupId: true,
} as const satisfies Prisma.CustomerSelect;

export type AuthenticatedCustomer = Prisma.CustomerGetPayload<{
  select: typeof CUSTOMER_AUTH_SELECT;
}>;

export interface PublicCustomer {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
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
}): PublicCustomer {
  return {
    id: customer.id,
    firstName: customer.firstName,
    lastName: customer.lastName,
    email: customer.email ?? null,
    phone: customer.phone ?? null,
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
  category: { select: STOREFRONT_CATEGORY_SELECT },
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
  createdAt: true,
  updatedAt: true,
  items: {
    select: STOREFRONT_ORDER_ITEM_SELECT,
  },
  payments: {
    select: {
      method: true,
      status: true,
      amount: true,
    },
  },
} as const satisfies Prisma.OrderSelect;

export const STOREFRONT_TRACK_ORDER_SELECT = {
  id: true,
  orderNumber: true,
  status: true,
  paymentStatus: true,
  totalAmount: true,
  reservationExpiresAt: true,
  cargoTrackingCode: true,
  cargoProvider: true,
  createdAt: true,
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

export function toStorefrontCustomerOrder(
  order: {
    id: string;
    orderNumber: string;
    status: unknown;
    paymentStatus: unknown;
    subtotal: unknown;
    discountAmount: unknown;
    shippingCost: unknown;
    totalAmount: unknown;
    paidAmount?: unknown;
    shippingAddress?: unknown;
    cargoTrackingCode?: string | null;
    cargoProvider?: string | null;
    reservationExpiresAt?: Date | string | null;
    createdAt: Date | string;
    updatedAt?: Date | string;
    items?: Array<{
      id?: string;
      variantId: string;
      quantity: number;
      unitPrice: unknown;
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
    payments?: Array<{
      method: unknown;
      status: unknown;
      amount: unknown;
    }>;
  },
  returnInfo?: unknown,
) {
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
  };
}
