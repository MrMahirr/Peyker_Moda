import { useState, useEffect, useCallback } from 'react';
import type { PageHeader, PageSlug } from '../types/content.types';
import { pageHeaderService } from '../services/contentService';
import { toast } from 'sonner';
import { isAxiosError } from 'axios';

const getErrorMessage = (err: unknown, fallback: string): string => {
    if (isAxiosError(err)) {
        const responseData = err.response?.data;
        if (
            responseData &&
            typeof responseData === 'object' &&
            'message' in responseData
        ) {
            const apiMessage = (responseData as { message: unknown }).message;
            if (Array.isArray(apiMessage)) {
                const combined = apiMessage.map(String).join(', ');
                if (combined.trim().length > 0) {
                    return combined;
                }
            } else if (typeof apiMessage === 'string' && apiMessage.trim().length > 0) {
                return apiMessage;
            }
        }
        return fallback;
    }
    if (err instanceof Error && err.message) {
        return err.message;
    }
    return fallback;
};

export function usePageHeaders() {
    const [headers, setHeaders] = useState<PageHeader[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const loadHeaders = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await pageHeaderService.getAll();
            setHeaders(data);
        } catch (err: unknown) {
            const message = getErrorMessage(err, 'Sayfa başlıkları yüklenemedi');
            setError(getErrorMessage(err, 'Sayfa başlıkları yüklenirken bir hata oluştu'));
            toast.error(message);
        } finally {
            setLoading(false);
        }
    }, []);

    const upsertHeader = async (pageSlug: PageSlug | string, data: Partial<PageHeader>) => {
        try {
            const updatedHeader = await pageHeaderService.upsert(pageSlug, data);
            setHeaders((prev) => {
                const index = prev.findIndex((h) => h.pageSlug === pageSlug);
                if (index === -1) {
                    return [...prev, updatedHeader];
                }
                const newHeaders = [...prev];
                newHeaders[index] = updatedHeader;
                return newHeaders;
            });
            toast.success('Sayfa başlığı başarıyla güncellendi');
            return updatedHeader;
        } catch (err: unknown) {
            toast.error(getErrorMessage(err, 'Sayfa başlığı güncellenemedi'));
            throw err;
        }
    };

    useEffect(() => {
        let cancelled = false;

        const fetchInitial = async () => {
            try {
                const data = await pageHeaderService.getAll();
                if (!cancelled) {
                    setHeaders(data);
                    setError(null);
                }
            } catch (err: unknown) {
                if (!cancelled) {
                    const message = getErrorMessage(err, 'Sayfa başlıkları yüklenemedi');
                    setError(getErrorMessage(err, 'Sayfa başlıkları yüklenirken bir hata oluştu'));
                    toast.error(message);
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        void fetchInitial();
        return () => {
            cancelled = true;
        };
    }, []);

    return {
        headers,
        loading,
        error,
        loadHeaders,
        upsertHeader,
    };
}
