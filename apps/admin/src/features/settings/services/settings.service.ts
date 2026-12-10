import api from '@/lib/axios';
import type { PaymentProviderKey } from '../../sales/types';

export const DEFAULT_TAX_RATE = 20;

export const DEFAULT_SHIPPING_SETTINGS = {
    standardCost: 29.99,
    freeThreshold: 500,
    taxRate: 20,
} as const;

export const SHIPPING_TAX_RATE_OPTIONS = [0, 1, 10, 20] as const;
export type ShippingTaxRate = (typeof SHIPPING_TAX_RATE_OPTIONS)[number];

export interface ShippingSettings {
    standardCost: number;
    freeThreshold: number;
    taxRate: number;
}

export interface UpdateShippingSettingsDto {
    standardCost?: number;
    freeThreshold?: number;
    taxRate?: ShippingTaxRate;
}

export type { PaymentProviderKey } from '../../sales/types';

export interface PaymentProviderInfo {
    key: PaymentProviderKey;
    label: string;
    configured: boolean;
}

export interface PaymentSettings {
    cardEnabled: boolean;
    activeProvider: PaymentProviderKey;
    availableProviders: PaymentProviderInfo[];
    cardPaymentAvailable: boolean;
}

export interface UpdatePaymentSettingsDto {
    cardEnabled?: boolean;
    activeProvider?: PaymentProviderKey;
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

export type UpdateCompanyInfoDto = Partial<Omit<CompanyInfo, 'isComplete' | 'missingFields'>>;

export const COMPANY_FIELD_LABELS: Record<string, string> = {
    legalName: 'Ticari Ünvan',
    tradeName: 'Marka / İşletme Adı',
    mersisNo: 'MERSİS Numarası',
    taxOffice: 'Vergi Dairesi',
    taxNumber: 'Vergi Numarası',
    tradeRegistryNo: 'Ticaret Sicil Numarası',
    address: 'Açık Adres',
    city: 'Şehir',
    district: 'İlçe',
    postalCode: 'Posta Kodu',
    phone: 'Telefon',
    email: 'E-posta',
    kepAddress: 'KEP Adresi',
    returnAddress: 'İade Adresi',
    customerServiceHours: 'Müşteri Hizmetleri Saatleri',
    websiteUrl: 'Web Sitesi',
    cargoCompany: 'Anlaşmalı Kargo Firması',
    returnShippingPolicy: 'İade Kargo Koşulu',
};

export const DEFAULT_COMPANY_INFO: CompanyInfo = {
    legalName: '',
    tradeName: 'Peyker Moda',
    mersisNo: '',
    taxOffice: '',
    taxNumber: '',
    tradeRegistryNo: '',
    address: '',
    city: '',
    district: '',
    postalCode: '',
    phone: '',
    email: '',
    kepAddress: '',
    returnAddress: '',
    customerServiceHours: 'Hafta içi 09:00–18:00',
    websiteUrl: 'https://peykermoda.com',
    cargoCompany: '',
    returnShippingPolicy: '',
    isComplete: false,
    missingFields: [
        'legalName',
        'taxOffice',
        'taxNumber',
        'address',
        'city',
        'phone',
        'email',
        'cargoCompany',
        'returnShippingPolicy',
    ],
};

export interface TaxRateResponse {
    taxRate: number;
}

export interface StoreSettings {
    id: string;
    storeName: string;
    storeAddress: string;
    storePhone: string;
    storeEmail: string;
    currency: string;
    taxRate: number;
    lowStockThreshold: number;
    receiptHeader: string;
    receiptFooter: string;
    receiptAddress: string;
    receiptPhone: string;
    receiptTaxRate: number;
    receiptShowLogo: boolean;
    storeLogo?: string;
    storeCoverPhoto?: string;
    createdAt: string;
    updatedAt: string;
}

export interface UpdateSettingsDto {
    storeName?: string;
    storeAddress?: string;
    storePhone?: string;
    storeEmail?: string;
    currency?: string;
    lowStockThreshold?: number;
    receiptHeader?: string;
    receiptFooter?: string;
    receiptAddress?: string;
    receiptPhone?: string;
    receiptShowLogo?: boolean;
    storeLogo?: string;
    storeCoverPhoto?: string;
}

export const settingsService = {
    async getTaxRate(): Promise<TaxRateResponse> {
        const response = await api.get('/settings/tax');
        return (response.data?.data ?? response.data) as TaxRateResponse;
    },

    async updateTaxRate(taxRate: number): Promise<TaxRateResponse> {
        const response = await api.patch('/settings/tax', { taxRate });
        return (response.data?.data ?? response.data) as TaxRateResponse;
    },

    async getShippingSettings(): Promise<ShippingSettings> {
        const response = await api.get('/settings/shipping');
        return (response.data?.data ?? response.data) as ShippingSettings;
    },

    async updateShippingSettings(data: UpdateShippingSettingsDto): Promise<ShippingSettings> {
        const response = await api.patch('/settings/shipping', data);
        return (response.data?.data ?? response.data) as ShippingSettings;
    },

    async getPaymentSettings(): Promise<PaymentSettings> {
        const response = await api.get('/settings/payment');
        return (response.data?.data ?? response.data) as PaymentSettings;
    },

    async updatePaymentSettings(data: UpdatePaymentSettingsDto): Promise<PaymentSettings> {
        const response = await api.patch('/settings/payment', data);
        return (response.data?.data ?? response.data) as PaymentSettings;
    },

    async getCompanyInfo(): Promise<CompanyInfo> {
        const response = await api.get('/settings/company');
        return (response.data?.data ?? response.data) as CompanyInfo;
    },

    async updateCompanyInfo(data: UpdateCompanyInfoDto): Promise<CompanyInfo> {
        const response = await api.patch('/settings/company', data);
        return (response.data?.data ?? response.data) as CompanyInfo;
    },

    async getSettings(): Promise<StoreSettings> {
        try {
            const response = await api.get('/settings');
            return response.data.data;
        } catch {
            // Return defaults if settings endpoint doesn't exist
            const now = new Date().toISOString();
            return {
                id: '1',
                storeName: 'Peyker Moda',
                storeAddress: 'Istanbul, Turkiye',
                storePhone: '+90 555 123 4567',
                storeEmail: 'info@peykermoda.com',
                currency: 'TRY',
                taxRate: DEFAULT_TAX_RATE,
                lowStockThreshold: 10,
                receiptHeader: 'Peyker Moda',
                receiptFooter: 'Tesekkur ederiz, yine bekleriz.',
                receiptAddress: 'Istanbul, Turkiye',
                receiptPhone: '+90 555 123 4567',
                receiptTaxRate: DEFAULT_TAX_RATE,
                receiptShowLogo: true,
                storeLogo: '',
                storeCoverPhoto: '',
                createdAt: now,
                updatedAt: now,
            };
        }
    },

    async updateSettings(data: UpdateSettingsDto): Promise<StoreSettings> {
        const response = await api.patch('/settings', data);
        return response.data.data;
    },

    // Profile settings
    async getProfile(): Promise<{ id: string; firstName: string; lastName: string; email: string; avatar?: string | null }> {
        const response = await api.get('/auth/profile');
        return response.data.data;
    },

    async getMyProfile(): Promise<{ id: string; firstName: string; lastName: string; email: string; avatar?: string | null }> {
        const response = await api.get('/users/me');
        return response.data.data;
    },

    async updateProfile(data: { firstName?: string; lastName?: string; email?: string }): Promise<{ id: string; firstName: string; lastName: string; email: string }> {
        const response = await api.patch('/auth/profile', data);
        return response.data.data;
    },

    async uploadAvatar(file: File): Promise<{ id: string; avatar?: string | null }> {
        const formData = new FormData();
        formData.append('file', file);

        const response = await api.post('/users/me/avatar', formData, {
            headers: {
                'Content-Type': 'multipart/form-data',
            },
        });
        return response.data.data;
    },

    async removeAvatar(): Promise<{ id: string; avatar?: string | null }> {
        const response = await api.delete('/users/me/avatar');
        return response.data.data;
    },

    async changePassword(data: { currentPassword: string; newPassword: string }): Promise<void> {
        await api.post('/auth/change-password', data);
    }
};
