import api from '@/lib/axios';
import type { PaginatedResponse } from './orders.service';
import type { PaymentAttemptListItem, PaymentAttemptStatus } from '../types';

export interface PaymentAttemptQueryParams {
    page?: number;
    limit?: number;
    status?: PaymentAttemptStatus;
}

const DEFAULT_LIMIT = 20;

export const paymentsService = {
    async getAttempts(
        params?: PaymentAttemptQueryParams,
    ): Promise<PaginatedResponse<PaymentAttemptListItem>> {
        const queryParams = new URLSearchParams();
        if (params?.page) queryParams.append('page', String(params.page));
        if (params?.limit) queryParams.append('limit', String(params.limit));
        if (params?.status) queryParams.append('status', params.status);

        const qs = queryParams.toString();
        const response = await api.get(`/payments/attempts${qs ? `?${qs}` : ''}`);
        const raw = response.data;

        const isNested =
            raw?.data && !Array.isArray(raw.data) && Array.isArray(raw.data.data);
        const data: PaymentAttemptListItem[] = isNested
            ? raw.data.data
            : Array.isArray(raw?.data)
              ? raw.data
              : [];
        const rawMeta = isNested ? raw.data.meta : raw?.meta;

        const meta = rawMeta ?? {
            total: data.length,
            page: params?.page ?? 1,
            limit: params?.limit ?? DEFAULT_LIMIT,
            totalPages: 1,
        };

        return { data, meta };
    },
};
