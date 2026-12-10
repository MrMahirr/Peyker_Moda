import { businessDateTimeInputToIso, formatDate, toBusinessDateTimeInputValue } from '@/utils/date';
import type {
    CreatePriceListDto,
    PriceList,
    PriceListEffectiveStatus,
} from '../services/price-lists.service';

export const emptyPriceListForm: CreatePriceListDto = {
    name: '',
    description: '',
    customerGroupId: '',
    scopeType: 'ALL_PRODUCTS',
    categoryId: '',
    productId: '',
    adjustmentType: 'PERCENTAGE_DISCOUNT',
    amount: 0,
    priority: 1,
    isActive: true,
    startsAt: '',
    endsAt: '',
};

export const scopeOptions = [
    { value: 'ALL_PRODUCTS', label: 'Tüm ürünler' },
    { value: 'CATEGORY', label: 'Kategori bazlı' },
    { value: 'PRODUCT', label: 'Ürün bazlı' },
];

export const adjustmentOptions = [
    { value: 'PERCENTAGE_DISCOUNT', label: 'Yüzdesel indirim' },
    { value: 'FIXED_DISCOUNT', label: 'Tutar indirimi' },
    { value: 'FIXED_PRICE', label: 'Sabit fiyat' },
];

export const statusFilterOptions = [
    { value: 'ALL', label: 'Tüm durumlar' },
    { value: 'ACTIVE', label: 'Aktif' },
    { value: 'SCHEDULED', label: 'Zamanlanmış' },
    { value: 'INACTIVE', label: 'Pasif' },
    { value: 'EXPIRED', label: 'Süresi dolmuş' },
];

export const statusVariantMap: Record<
    PriceListEffectiveStatus,
    'success' | 'warning' | 'error' | 'neutral'
> = {
    ACTIVE: 'success',
    INACTIVE: 'neutral',
    SCHEDULED: 'warning',
    EXPIRED: 'error',
};

export const statusLabelMap: Record<PriceListEffectiveStatus, string> = {
    ACTIVE: 'Aktif',
    INACTIVE: 'Pasif',
    SCHEDULED: 'Zamanlanmış',
    EXPIRED: 'Süresi dolmuş',
};

export const toDateTimeInputValue = (value: string): string => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : toBusinessDateTimeInputValue(date);
};

export const toIsoDateTime = (value: string): string => businessDateTimeInputToIso(value);

export const formatPriceListDate = (value?: string): string | null => {
    if (!value) return null;
    return formatDate(value, {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
    });
};

export const sortByPriority = (lists: PriceList[]): PriceList[] =>
    [...lists].sort((left, right) => left.priority - right.priority);

export const buildPriceListPayload = (
    formData: CreatePriceListDto,
): { payload: CreatePriceListDto | null; error?: string } => {
    if (!formData.name.trim()) {
        return { payload: null, error: 'Liste adı zorunludur' };
    }
    if (formData.amount <= 0) {
        return { payload: null, error: 'Tutar sıfırdan büyük olmalıdır' };
    }
    if (formData.scopeType === 'CATEGORY' && !formData.categoryId) {
        return { payload: null, error: 'Kategori seçilmelidir' };
    }
    if (formData.scopeType === 'PRODUCT' && !formData.productId) {
        return { payload: null, error: 'Ürün seçilmelidir' };
    }

    return {
        payload: {
            name: formData.name.trim(),
            description: formData.description?.trim() || undefined,
            customerGroupId: formData.customerGroupId || undefined,
            scopeType: formData.scopeType,
            categoryId:
                formData.scopeType === 'CATEGORY' ? formData.categoryId || undefined : undefined,
            productId:
                formData.scopeType === 'PRODUCT' ? formData.productId || undefined : undefined,
            adjustmentType: formData.adjustmentType,
            amount: Number(formData.amount),
            priority: Number(formData.priority) || 1,
            isActive: formData.isActive ?? true,
            startsAt: formData.startsAt ? toIsoDateTime(formData.startsAt) : undefined,
            endsAt: formData.endsAt ? toIsoDateTime(formData.endsAt) : undefined,
        },
    };
};
