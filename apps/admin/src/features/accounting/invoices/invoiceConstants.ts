import { formatDate } from '@/utils/date';
export const INVOICE_STATUS_MAP: Record<
    string,
    { label: string; variant: 'neutral' | 'info' | 'success' | 'error' }
> = {
    DRAFT: { label: 'Taslak', variant: 'neutral' },
    ISSUED: { label: 'Kesildi', variant: 'info' },
    PAID: { label: 'Ödendi', variant: 'success' },
    CANCELLED: { label: 'İptal', variant: 'error' },
};

export const formatInvoiceDate = (date: string) => {
    return formatDate(date);
};
