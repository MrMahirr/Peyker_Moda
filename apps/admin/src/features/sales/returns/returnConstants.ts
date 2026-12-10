import { formatDateTime } from '@/utils/date';
import type {
    ReturnPaymentMethod,
    ReturnSource,
    ReturnStatus,
} from '../services/returns.service';

export type ReturnBadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'error';

export const RETURN_STATUS_OPTIONS: Array<{ value: ReturnStatus | ''; label: string }> = [
    { value: '', label: 'Tüm durumlar' },
    { value: 'PENDING', label: 'Bekliyor' },
    { value: 'APPROVED', label: 'Onaylandı' },
    { value: 'COMPLETED', label: 'Tamamlandı' },
    { value: 'REJECTED', label: 'Reddedildi' },
];

export const RETURN_APPROVAL_STATUS_OPTIONS: Array<{ value: ReturnStatus | ''; label: string }> = [
    { value: '', label: 'Bekleyen ve Onaylılar' },
    { value: 'PENDING', label: 'Onay Bekleyenler' },
    { value: 'APPROVED', label: 'İade Ödemesi Bekleyenler' },
];

export const RETURN_PAYMENT_METHOD_OPTIONS: Array<{
    value: ReturnPaymentMethod | '';
    label: string;
}> = [
    { value: '', label: 'Tüm ödeme yöntemleri' },
    { value: 'CASH', label: 'Nakit' },
    { value: 'CREDIT_CARD', label: 'Kredi Kartı' },
    { value: 'DEBIT_CARD', label: 'Banka Kartı' },
    { value: 'BANK_TRANSFER', label: 'Havale / EFT' },
    { value: 'STORE_CREDIT', label: 'Mağaza Kredisi' },
    { value: 'OTHER', label: 'Diğer' },
];

export const RETURN_SOURCE_OPTIONS: Array<{ value: ReturnSource | ''; label: string }> = [
    { value: '', label: 'Tüm kaynaklar' },
    { value: 'POS', label: 'POS' },
    { value: 'ONLINE', label: 'Online' },
    { value: 'PHONE', label: 'Telefon' },
];

export const getReturnStatusVariant = (status: ReturnStatus): ReturnBadgeTone => {
    if (status === 'PENDING') return 'warning';
    if (status === 'APPROVED') return 'info';
    if (status === 'COMPLETED') return 'success';
    if (status === 'REJECTED') return 'error';
    return 'neutral';
};

export const getReturnSourceVariant = (source: ReturnSource): ReturnBadgeTone => {
    if (source === 'POS') return 'neutral';
    if (source === 'ONLINE') return 'info';
    if (source === 'PHONE') return 'warning';
    return 'neutral';
};

export const formatReturnDate = (value: string) =>
    formatDateTime(value, {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
