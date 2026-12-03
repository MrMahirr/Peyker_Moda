import type { Permission } from '../types';

export const RESOURCE_LABELS: Record<string, string> = {
    products: 'Ürün',
    categories: 'Kategori',
    variants: 'Varyant',
    orders: 'Sipariş',
    customers: 'Müşteri',
    'customer-groups': 'Müşteri Grubu',
    transactions: 'İşlem',
    invoices: 'Fatura',
    campaigns: 'Kampanya',
    coupons: 'Kupon',
    pos: 'POS',
    dashboard: 'Gösterge Paneli',
    users: 'Kullanıcı',
    roles: 'Rol',
    settings: 'Ayarlar',
    media: 'Medya',
    'audit-logs': 'Denetim Kaydı',
    cms: 'CMS',
    cargo: 'Kargo',
    suppliers: 'Tedarikçi',
    reports: 'Raporlar',
    inventory: 'Envanter',
};

export const ACTION_LABELS: Record<string, string> = {
    create: 'Oluşturma',
    read: 'Görüntüleme',
    update: 'Güncelleme',
    delete: 'Silme',
    manage: 'Yönetim',
    export: 'Dışa Aktarma',
};

export const formatResourceTitle = (value: string): string => {
    const key = value.toLowerCase();
    if (RESOURCE_LABELS[key]) return RESOURCE_LABELS[key];
    return value
        .split('-')
        .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : part))
        .join(' ');
};

export const formatActionLabel = (action: string): string => {
    const key = action.toLowerCase();
    return ACTION_LABELS[key] || action;
};

export const formatPermissionName = (rawName: string): { resource: string; action: string; label: string } => {
    if (!rawName.includes(':')) {
        return { resource: 'Genel', action: rawName, label: rawName };
    }
    const [resource, action] = rawName.split(':');
    const resourceLabel = formatResourceTitle(resource);
    const actionLabel = formatActionLabel(action);
    return {
        resource: resourceLabel,
        action: actionLabel,
        label: `${resourceLabel} · ${actionLabel}`,
    };
};

export const deduplicatePermissions = (permissions: Permission[]): Permission[] => {
    const map = new Map<string, Permission>();
    permissions.forEach((perm) => {
        const key = perm.name || perm.id;
        if (!key) return;
        if (!map.has(key)) {
            map.set(key, perm);
        }
    });
    return Array.from(map.values());
};

export const getApiErrorMessage = (error: unknown, fallback: string): string => {
    if (typeof error === 'object' && error !== null && 'response' in error) {
        const response = (error as { response?: { data?: { message?: unknown } } }).response;
        if (typeof response?.data?.message === 'string' && response.data.message.trim()) {
            return response.data.message;
        }
    }
    return fallback;
};
