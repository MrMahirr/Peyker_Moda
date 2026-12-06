import api from '../../../lib/axios';

export interface CustomerGroup {
    id: string;
    name: string;
    description?: string | null;
    discount?: number | string | null;
    _count?: {
        customers: number;
    };
}

export interface Customer {
    id: string;
    firstName: string;
    lastName: string;
    phone: string;
    email?: string | null;
    address?: string;
    notes?: string;
    groupId?: string | null;
    group?: {
        id: string;
        name: string;
    } | null;
    totalSpent?: number;
    orderCount?: number;
    kvkkAcknowledgedAt?: string | null;
    marketingConsent?: boolean;
    marketingConsentAt?: string | null;
    marketingConsentChannel?: string | null;
    createdAt: string;
    updatedAt: string;
}

export interface CustomerQueryParams {
    page?: number;
    limit?: number;
    search?: string;
    groupId?: string;
}

export interface PaginatedResponse<T> {
    data: T[];
    meta: {
        total: number;
        page: number;
        limit: number;
        totalPages: number;
    };
}

export interface CreateCustomerDto {
    firstName: string;
    lastName: string;
    phone?: string;
    email?: string;
    address?: string;
    notes?: string;
    groupId?: string;
}

export interface UpdateCustomerDto {
    firstName?: string;
    lastName?: string;
    phone?: string;
    email?: string | null;
    address?: string;
    notes?: string;
    groupId?: string | null;
}

export const customersService = {
    async getAll(params?: CustomerQueryParams): Promise<PaginatedResponse<Customer>> {
        const queryParams = new URLSearchParams();
        if (params?.page) queryParams.append('page', String(params.page));
        if (params?.limit) queryParams.append('limit', String(params.limit));
        if (params?.search) queryParams.append('search', params.search);
        if (params?.groupId) queryParams.append('groupId', params.groupId);

        const query = queryParams.toString();
        const response = await api.get(query ? `/customers?${query}` : '/customers');
        const payload = response.data?.data ?? response.data ?? [];
        const data = Array.isArray(payload) ? payload : [];
        const meta = response.data?.meta ?? {
            total: data.length,
            page: params?.page ?? 1,
            limit: params?.limit ?? data.length,
            totalPages: 1,
        };
        return { data, meta };
    },

    async getById(id: string): Promise<Customer> {
        const response = await api.get(`/customers/${id}`);
        return response.data.data;
    },

    async create(data: CreateCustomerDto): Promise<Customer> {
        const response = await api.post('/customers', data);
        return response.data.data;
    },

    async update(id: string, data: UpdateCustomerDto): Promise<Customer> {
        const response = await api.patch(`/customers/${id}`, data);
        return response.data.data;
    },

    async delete(id: string): Promise<void> {
        await api.delete(`/customers/${id}`);
    },

    async getGroups(): Promise<CustomerGroup[]> {
        const response = await api.get('/customer-groups');
        const payload = response.data?.data ?? response.data ?? [];
        return Array.isArray(payload) ? payload : [];
    },
};
