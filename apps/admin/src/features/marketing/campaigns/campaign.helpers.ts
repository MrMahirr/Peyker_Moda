import { formatCurrency } from '@/utils/formatters';
import type { Campaign } from '../services/campaigns.service';

export const formatCampaignDate = (date: string): string =>
    new Date(date).toLocaleDateString('tr-TR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
    });

export const getDiscountTypeMeta = (
    type: Campaign['discountType'],
): { label: string; variant: 'neutral' | 'info' | 'success' | 'warning' | 'error' } => {
    if (type === 'PERCENTAGE') return { label: 'Yüzdelik', variant: 'info' };
    if (type === 'FIXED_AMOUNT') return { label: 'Sabit Tutar', variant: 'warning' };
    if (type === 'BUY_X_GET_Y') return { label: 'Al-Kazan', variant: 'success' };
    return { label: type, variant: 'neutral' };
};

export const formatDiscountValue = (campaign: Campaign): string =>
    campaign.discountType === 'PERCENTAGE'
        ? `%${campaign.discountValue}`
        : formatCurrency(campaign.discountValue);
