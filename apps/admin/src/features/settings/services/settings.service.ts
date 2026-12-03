import api from '@/lib/axios';

export const DEFAULT_TAX_RATE = 20;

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
