import type { OrderContractResponse } from "@/lib/legal/types";
import type { ApiOrderStatus } from "@/lib/orders/orderStatus";

export type { ApiOrderStatus, OrderContractResponse };

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  image?: string;
  children?: Category[];
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  description?: string;
  price: number;
  compareAtPrice?: number;
  images: string[];
  category?: {
    id: string;
    name: string;
    slug: string;
  };
  stock: number;
  sku: string;
  variants?: ProductVariant[];
  tags?: string[];
  createdAt: string;
  updatedAt?: string;
}

export interface ProductVariant {
  id: string;
  name: string;
  sku: string;
  price: number;
  listPrice?: number;
  stock: number;
  attributes: Record<string, string>;
}

export interface ShippingInfo {
  freeShippingThreshold: number;
  shippingCost: number;
}

export interface CartItem {
  productId: string;
  variantId?: string;
  quantity: number;
  price: number;
}

export interface CartCalculationRequestItem {
  variantId: string;
  quantity: number;
}

export interface CartCalculationItem {
  variantId: string;
  quantity: number;
  unitPrice: number;
  total: number;
  availableStock: number;
  product?: {
    id: string;
    name: string;
    slug: string;
    images?: unknown;
  };
  variant?: {
    size?: string | null;
    color?: string | null;
  };
}

export type CartUnavailableReason =
  | "NOT_FOUND"
  | "INACTIVE"
  | "OUT_OF_STOCK"
  | "INSUFFICIENT_STOCK";

export interface CartUnavailableItem {
  variantId: string;
  reason: CartUnavailableReason;
  requestedQuantity: number;
  availableStock: number;
  productName: string | null;
  message: string;
}

export interface CartCalculation {
  items: CartCalculationItem[];
  unavailableItems: CartUnavailableItem[];
  subtotal: number;
  discount: number;
  coupon?: {
    code: string;
    discountType?: string;
    discountValue?: number;
  } | null;
  couponError?: string | null;
  shippingCost: number;
  total: number;
  freeShippingThreshold: number;
  remainingForFreeShipping: number;
}

export interface CompanyInfo {
  legalName: string;
  tradeName: string;
  mersisNo: string;
  taxOffice: string;
  taxNumber: string;
  tradeRegistryNo: string;
  address: string;
  city: string;
  district: string;
  postalCode: string;
  phone: string;
  email: string;
  kepAddress: string;
  returnAddress: string;
  customerServiceHours: string;
  websiteUrl: string;
  cargoCompany: string;
  returnShippingPolicy: string;
  isComplete: boolean;
  missingFields: string[];
}

export interface CompanyInfoResponse extends CompanyInfo {
  legalVersion: string;
}

export interface LegalConsentPayload {
  version: string;
  preInformationAccepted: true;
  distanceSalesAccepted: true;
}

export interface CheckoutData {
  items: { variantId: string; quantity: number }[];
  shippingAddress: {
    fullName: string;
    phone: string;
    email?: string;
    address: string;
    city: string;
    district?: string;
    postalCode?: string;
  };
  paymentMethod: "CASH" | "CREDIT_CARD" | "BANK_TRANSFER";
  couponCode?: string;
  notes?: string;
  expectedTotal?: number;
  legalConsent: LegalConsentPayload;
  turnstileToken?: string;
}

export interface PaymentAuthOptions {
  paymentSessionToken?: string | null;
  isGuest?: boolean;
}

export type PaymentState = "PAID" | "PENDING" | "FAILED" | "CANCELLED";

export interface PaymentStatusInfo {
  orderId: string;
  orderNumber: string;
  paymentMethod: "CASH" | "CREDIT_CARD" | "BANK_TRANSFER" | string;
  totalAmount: number;
  paymentState: PaymentState;
  canRetryPayment: boolean;
  reservationExpiresAt: string | null;
}

export interface CancelPendingOrderResult {
  id: string;
  status: string;
}

export interface OrderResult {
  id: string;
  orderNumber: string;
  total: number;
  status: string;
  reservationExpiresAt?: string | null;
  createdAt: string;
  accountExists?: boolean;
  paymentSessionToken?: string;
}

export interface PaymentConfig {
  cardPaymentEnabled: boolean;
}

export interface Order {
  id: string;
  orderNumber?: string;
  status: string;
  paymentStatus?: string;
  subtotal?: number | string;
  discountAmount?: number | string;
  shippingCost?: number | string;
  total?: number | string;
  totalAmount?: number | string;
  paidAmount?: number | string;
  shippingAddress?: string;
  paymentMethod?: string;
  cargoTrackingCode?: string;
  cargoProvider?: string;
  canRetryPayment?: boolean;
  canReturn?: boolean;
  returnDeadline?: string | null;
  hasContract?: boolean;
  reservationExpiresAt?: string | null;
  items?: Array<{
    id?: string;
    variantId?: string;
    productName?: string;
    quantity: number;
    unitPrice: number | string;
    variant?: {
      size?: string;
      color?: string;
      product?: {
        name?: string;
        images?: string[];
      };
    };
  }>;
  returnInfo?: {
    hasReturn: boolean;
    canReturn?: boolean;
    returnDeadline?: string | null;
    latestStatus: string | null;
    returnCount: number;
    totalReturnableQuantity: number;
    totalRequestedQuantity: number;
    totalCompletedQuantity: number;
    returnableAmount: number;
    returnableItems: Array<{
      orderItemId: string;
      variantId: string;
      orderedQuantity: number;
      requestedQuantity: number;
      completedQuantity: number;
      returnableQuantity: number;
      unitRefundAmount: number;
    }>;
    returns: Array<{
      id: string;
      status: string;
      reason: string;
      refundAmount: number | string;
      createdAt: string;
      updatedAt: string;
      items: Array<{
        variantId: string;
        quantity: number;
        reason?: string | null;
      }>;
    }>;
  };
  createdAt: string;
  updatedAt: string;
  payments?: Array<{
    method: string;
    status: string;
    amount: number | string;
  }>;
}

export interface StoreCustomer {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  emailVerified: boolean;
  hasPassword: boolean;
  marketingConsent: boolean;
  kvkkAcknowledgedAt?: string | null;
  marketingConsentAt?: string | null;
}

export type StoreUser = StoreCustomer;

export interface RequestOrderTrackingCodePayload {
  orderNumber: string;
  email: string;
  turnstileToken?: string;
}

export interface VerifyOrderTrackingCodePayload {
  orderNumber: string;
  email: string;
  code: string;
}

export interface TrackedOrderItem {
  name?: string;
  product?: string | null;
  variantId?: string;
  image?: string;
  size?: string | null;
  color?: string | null;
  quantity: number;
  price: number;
}

export interface TrackedOrder {
  id: string;
  orderNumber: string;
  status: ApiOrderStatus;
  paymentStatus?: string;
  total: number;
  reservationExpiresAt?: string | null;
  createdAt: string;
  items?: TrackedOrderItem[];
  shippingAddress?: string;
  trackingNumber?: string | null;
  cargoTrackingCode?: string | null;
  cargoProvider?: string | null;
  paymentSessionToken?: string;
}

export interface CollectionData {
  id: string;
  title: string;
  description: string;
  coverImage: string;
  accentColor: string;
  products: Product[];
}

export interface CardInfo {
  cardHolderName: string;
  cardNumber: string;
  expireMonth: string;
  expireYear: string;
  cvc: string;
}

export interface ProductQueryParams {
  categorySlug?: string;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  onSale?: boolean;
  sizes?: string[];
  colors?: string[];
  minPrice?: number;
  maxPrice?: number;
}

export interface ProductPriceRange {
  min: number;
  max: number;
}

export interface ProductListResult {
  products: Product[];
  total: number;
  page: number;
  totalPages: number;
  priceRange?: ProductPriceRange | null;
}

export interface BannerContent {
  id: string;
  title: string;
  subtitle?: string;
  ctaText?: string;
  ctaLink?: string;
  imageUrl: string;
  link?: string;
  order: number;
  position?: number;
}

export interface PageHeaderContent {
  id: string;
  title: string;
  subtitle?: string;
  imageUrl?: string;
  isActive: boolean;
}

export interface CollectionSummary {
  id: string;
  name: string;
  slug: string;
  imageUrl?: string;
  updatedAt?: string;
}

export interface AttributeResponse {
  sizes: string[];
  colors: Array<{ name: string; value: string }>;
}

export type ApiRecord = Record<string, unknown>;

export interface FavoriteResponse extends ApiRecord {
  id: string;
  name: string;
  slug: string;
  price: number;
  compareAtPrice?: number;
  image: string;
  category?: string;
  inStock: boolean;
}

export interface AddressResponse extends ApiRecord {
  id: string;
  title: string;
  fullName: string;
  phone: string;
  address: string;
  city: string;
  district: string;
  postalCode: string;
  isDefault: boolean;
  type: "home" | "work";
}

export interface AddressPayload {
  title: string;
  fullName: string;
  phone: string;
  address: string;
  city: string;
  district: string;
  postalCode?: string;
  isDefault?: boolean;
  type?: "home" | "work";
}

export interface InvoiceDownloadResult {
  blob: Blob;
  filename: string;
}

export interface ReturnResponse extends ApiRecord {
  error?: boolean;
  message?: string;
}

export interface ReturnRequestPayload {
  reason: string;
  notes?: string;
  items: Array<{
    variantId: string;
    quantity: number;
    reason?: string;
  }>;
}
