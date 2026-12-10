import { formatDate } from '@/utils/date';
import type { Order, OrderPayment } from '../services/orders.service';
import type { PaymentAttemptStatus } from '../types';

export type OrderSourceView = 'ONLINE' | 'POS';

export interface OrderSourceStat {
    count: number;
    listedCount: number;
    total: number;
    paid: number;
}

export type BadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'error';

export const ORDER_SOURCE_META: Record<
    OrderSourceView,
    {
        title: string;
        description: string;
        emptyMessage: string;
    }
> = {
    ONLINE: {
        title: 'Web Satışları',
        description: 'Web sayfasından gelen siparişler',
        emptyMessage: 'Web satışı bulunamadı.',
    },
    POS: {
        title: 'Mağaza POS İşlemleri',
        description: 'Mağaza kasasından yapılan satışlar',
        emptyMessage: 'POS işlemi bulunamadı.',
    },
};

export const ORDER_STATUS_MAP: Record<string, { label: string; variant: BadgeTone }> = {
    PENDING: { label: 'Beklemede', variant: 'warning' },
    CONFIRMED: { label: 'Onaylandı', variant: 'info' },
    PROCESSING: { label: 'Hazırlanıyor', variant: 'info' },
    SHIPPED: { label: 'Kargoda', variant: 'neutral' },
    DELIVERED: { label: 'Teslim Edildi', variant: 'success' },
    COMPLETED: { label: 'Tamamlandı', variant: 'success' },
    CANCELLED: { label: 'İptal Edildi', variant: 'error' },
    RETURNED: { label: 'İade Edildi', variant: 'error' },
};

export const PAYMENT_STATUS_MAP: Record<string, { label: string; variant: BadgeTone }> = {
    PENDING: { label: 'Bekliyor', variant: 'warning' },
    PARTIAL: { label: 'Kısmi Ödeme', variant: 'info' },
    COMPLETED: { label: 'Ödendi', variant: 'success' },
    FAILED: { label: 'Başarısız', variant: 'error' },
    REFUNDED: { label: 'İade', variant: 'neutral' },
};

export const PAYMENT_ATTEMPT_STATUS_MAP: Record<
    PaymentAttemptStatus,
    { label: string; variant: BadgeTone }
> = {
    INITIALIZED: { label: 'Başlatıldı', variant: 'neutral' },
    SUCCEEDED: { label: 'Başarılı', variant: 'success' },
    FAILED: { label: 'Başarısız', variant: 'error' },
    EXPIRED: { label: 'Süresi doldu', variant: 'neutral' },
    REFUND_REQUIRED: { label: 'İade gerekli', variant: 'error' },
    REFUND_IN_PROGRESS: { label: 'İade sürüyor', variant: 'warning' },
    CANCELLED: { label: 'İptal edildi', variant: 'neutral' },
    REFUNDED: { label: 'İade edildi', variant: 'info' },
};

const ALLOWED_NEXT_ORDER_STATUSES: Record<Order['status'], Order['status'][]> = {
    PENDING: ['CONFIRMED'],
    CONFIRMED: ['PROCESSING'],
    PROCESSING: ['SHIPPED'],
    SHIPPED: ['DELIVERED'],
    DELIVERED: [],
    COMPLETED: [],
    CANCELLED: [],
    RETURNED: [],
};

const getOriginalOrderPayment = (payments?: OrderPayment[]): OrderPayment | undefined => {
    if (!payments || payments.length === 0) {
        return undefined;
    }

    const allHaveTimestamps = payments.every(
        (payment) => typeof payment.createdAt === 'string' && payment.createdAt.length > 0,
    );
    if (allHaveTimestamps) {
        return [...payments].sort(
            (a, b) => new Date(a.createdAt!).getTime() - new Date(b.createdAt!).getTime(),
        )[0];
    }

    return payments[0];
};

export const isOnlinePaymentSatisfiedForFulfillment = (order: Order): boolean => {
    const isOnlineOrder =
        order.source === 'ONLINE' ||
        (order.source === 'POS' && Boolean(order.shippingAddress));
    if (!isOnlineOrder) {
        return true;
    }

    const originalPayment = getOriginalOrderPayment(order.payments);
    const isCashOnDelivery = originalPayment?.method === 'CASH';
    if (isCashOnDelivery) {
        return true;
    }

    const total = Number(order.totalAmount || 0);
    const paid = Number(order.paidAmount || 0);
    return order.paymentStatus === 'COMPLETED' || (total > 0 && paid >= total);
};

export const getAllowedNextStatuses = (order: Order): Order['status'][] => {
    const candidates = ALLOWED_NEXT_ORDER_STATUSES[order.status] ?? [];
    return candidates.filter((nextStatus) => {
        if (nextStatus === 'SHIPPED' || nextStatus === 'DELIVERED') {
            return isOnlinePaymentSatisfiedForFulfillment(order);
        }
        return true;
    });
};

export const getOrderStatusSelectOptions = (order: Order) => {
    const allowedNext = getAllowedNextStatuses(order);
    const statuses: Order['status'][] = [order.status, ...allowedNext];

    return statuses.map((status) => ({
        value: status,
        label: ORDER_STATUS_MAP[status]?.label ?? status,
    }));
};

export const formatOrderDate = (date: string) => {
    return formatDate(date, {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
};

export const getOrderTotal = (order: Order) => Number(order.totalAmount || 0);
export const getPaidTotal = (order: Order) => Number(order.paidAmount || 0);

export const getPaymentMethodLabel = (method: OrderPayment['method']) => {
    switch (method) {
        case 'CASH':
            return 'Nakit';
        case 'CREDIT_CARD':
            return 'Kredi Kartı';
        case 'DEBIT_CARD':
            return 'Banka Kartı';
        case 'BANK_TRANSFER':
            return 'Havale/EFT';
        default:
            return 'Diğer';
    }
};
