import type { Order, OrderPayment } from '../services/orders.service';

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

export const POS_STATUS_OPTIONS = [
    { value: 'COMPLETED', label: 'Tamamlandı' },
    { value: 'RETURNED', label: 'İade Edildi' },
    { value: 'CANCELLED', label: 'İptal Edildi' },
];

export const ONLINE_STATUS_OPTIONS = [
    { value: 'PENDING', label: 'Beklemede' },
    { value: 'PROCESSING', label: 'Hazırlanıyor' },
    { value: 'SHIPPED', label: 'Kargoda' },
    { value: 'DELIVERED', label: 'Teslim Edildi' },
    { value: 'CANCELLED', label: 'İptal Edildi' },
    { value: 'RETURNED', label: 'İade Edildi' },
];

export const formatOrderDate = (date: string) => {
    return new Date(date).toLocaleDateString('tr-TR', {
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
