import { useState, useEffect, useCallback } from 'react';
import type { Banner } from '../types/content.types';
import { bannerService } from '../services/contentService';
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

export function useBanners() {
    const [banners, setBanners] = useState<Banner[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const loadBanners = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await bannerService.getAll();
            setBanners(data);
        } catch (err: unknown) {
            const message = getErrorMessage(err, 'Bannerlar yüklenemedi');
            setError(getErrorMessage(err, 'Bannerlar yüklenirken bir hata oluştu'));
            toast.error(message);
        } finally {
            setLoading(false);
        }
    }, []);

    const createBanner = async (data: Partial<Banner>) => {
        try {
            const newBanner = await bannerService.create(data);
            setBanners((prev) => [...prev, newBanner]);
            toast.success('Banner başarıyla oluşturuldu');
            return newBanner;
        } catch (err: unknown) {
            toast.error(getErrorMessage(err, 'Banner oluşturulamadı'));
            throw err;
        }
    };

    const updateBanner = async (id: string, data: Partial<Banner>) => {
        try {
            const updatedBanner = await bannerService.update(id, data);
            setBanners((prev) => prev.map((b) => (b.id === id ? updatedBanner : b)));
            toast.success('Banner başarıyla güncellendi');
            return updatedBanner;
        } catch (err: unknown) {
            toast.error(getErrorMessage(err, 'Banner güncellenemedi'));
            throw err;
        }
    };

    const deleteBanner = async (id: string) => {
        try {
            await bannerService.delete(id);
            setBanners((prev) => prev.filter((b) => b.id !== id));
            toast.success('Banner başarıyla silindi');
        } catch (err: unknown) {
            toast.error(getErrorMessage(err, 'Banner silinemedi'));
            throw err;
        }
    };

    useEffect(() => {
        let cancelled = false;

        const fetchInitial = async () => {
            try {
                const data = await bannerService.getAll();
                if (!cancelled) {
                    setBanners(data);
                    setError(null);
                }
            } catch (err: unknown) {
                if (!cancelled) {
                    const message = getErrorMessage(err, 'Bannerlar yüklenemedi');
                    setError(getErrorMessage(err, 'Bannerlar yüklenirken bir hata oluştu'));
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
        banners,
        loading,
        error,
        loadBanners,
        createBanner,
        updateBanner,
        deleteBanner,
    };
}
