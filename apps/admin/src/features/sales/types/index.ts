export type OrderStatus = 'PENDING' | 'CONFIRMED' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED' | 'RETURNED';

export type PaymentAttemptStatus =
    | 'INITIALIZED'
    | 'SUCCEEDED'
    | 'FAILED'
    | 'EXPIRED'
    | 'REFUND_REQUIRED'
    | 'REFUND_IN_PROGRESS'
    | 'CANCELLED'
    | 'REFUNDED';

export type PaymentProviderKey = 'iyzico' | 'paytr';

export interface PaymentAttempt {
    id: string;
    provider: PaymentProviderKey | (string & {});
    status: PaymentAttemptStatus;
    price: number;
    paidPrice: number | null;
    installment: number | null;
    providerPaymentId: string | null;
    errorMessage: string | null;
    createdAt: string;
    updatedAt: string;
}

export interface PaymentAttemptOrderSummary {
    id: string;
    orderNumber: string;
    totalAmount: number;
    status: string;
    paymentStatus: string;
    customerName: string | null;
}

export interface PaymentAttemptListItem extends PaymentAttempt {
    order: PaymentAttemptOrderSummary;
}

export interface CancelOrderPayload {
    reason?: string;
    providerRefundConfirmed?: boolean;
}

export interface Order {
    id: string;
    orderNumber: string;
    status: OrderStatus;
    customerId?: string;
    customerName?: string;
    items: OrderItem[];
    subtotal: number;
    discountAmount: number;
    taxAmount: number;
    shippingTaxAmount?: number;
    totalAmount: number;
    paymentMethod?: string;
    paymentAttempts?: PaymentAttempt[];
    notes?: string;
    createdAt: string;
    updatedAt: string;
}

export interface OrderItem {
    id: string;
    productName: string;
    variantName?: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
}

export interface OrderNote {
    id: string;
    orderId: string;
    content: string;
    isInternal: boolean;
    userId: string;
    userName?: string;
    createdAt: string;
}

export type ReturnStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'COMPLETED';

export interface ReturnRequest {
    id: string;
    orderId: string;
    orderNumber?: string;
    status: ReturnStatus;
    reason: string;
    items: { productName: string; quantity: number; amount: number }[];
    totalAmount: number;
    createdAt: string;
}
