import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Calendar, Pencil, ToggleLeft, ToggleRight, Trash, Users } from 'lucide-react';
import type { Campaign } from '../services/campaigns.service';
import {
    formatCampaignDate,
    formatDiscountValue,
    getDiscountTypeMeta,
} from './campaign.helpers';

interface CampaignMobileCardProps {
    campaign: Campaign;
    onEdit: (campaign: Campaign) => void;
    onToggleStatus: (campaign: Campaign) => void;
    onDelete: (id: string) => void;
}

export const CampaignMobileCard = ({
    campaign,
    onEdit,
    onToggleStatus,
    onDelete,
}: CampaignMobileCardProps) => {
    const typeMeta = getDiscountTypeMeta(campaign.discountType);

    return (
        <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1.5">
                    <h3 className="font-semibold text-sm text-zinc-900 break-words">
                        {campaign.name}
                    </h3>
                    <div className="flex flex-wrap items-center gap-1.5">
                        {campaign.code && (
                            <span className="text-[11px] font-mono font-bold tracking-widest bg-zinc-100 text-zinc-600 px-2 py-0.5 rounded border border-zinc-200/80">
                                {campaign.code}
                            </span>
                        )}
                        <Badge variant={typeMeta.variant}>{typeMeta.label}</Badge>
                    </div>
                </div>
                <Badge
                    variant={campaign.isActive ? 'success' : 'error'}
                    dot
                    className="shrink-0"
                >
                    {campaign.isActive ? 'Aktif' : 'Pasif'}
                </Badge>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg bg-zinc-50 px-3 py-2.5 border border-zinc-100">
                <span className="text-xs font-medium text-zinc-500">İndirim Değeri</span>
                <span className="font-bold text-sm font-mono text-indigo-600">
                    {formatDiscountValue(campaign)}
                </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
                <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                    {formatCampaignDate(campaign.startDate)} – {formatCampaignDate(campaign.endDate)}
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium text-zinc-600">
                    <Users className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                    {campaign.usageCount} / {campaign.maxUsage || 'Sınırsız'}
                </span>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-zinc-100">
                <Button
                    variant="secondary"
                    size="sm"
                    className="min-h-11 px-3 text-xs"
                    onClick={() => onEdit(campaign)}
                    aria-label={`${campaign.name} kampanyasını düzenle`}
                >
                    <Pencil className="h-3.5 w-3.5 text-zinc-600" />
                    Düzenle
                </Button>
                <Button
                    variant="secondary"
                    size="sm"
                    className="min-h-11 px-3 text-xs"
                    onClick={() => onToggleStatus(campaign)}
                    aria-label={
                        campaign.isActive
                            ? `${campaign.name} kampanyasını durdur`
                            : `${campaign.name} kampanyasını başlat`
                    }
                >
                    {campaign.isActive ? (
                        <>
                            <ToggleRight className="h-4 w-4 text-emerald-600" />
                            Durdur
                        </>
                    ) : (
                        <>
                            <ToggleLeft className="h-4 w-4 text-zinc-400" />
                            Başlat
                        </>
                    )}
                </Button>
                <Button
                    variant="ghost"
                    size="icon"
                    className="h-11 w-11 text-zinc-400 hover:text-red-600 hover:bg-red-50"
                    onClick={() => onDelete(campaign.id)}
                    aria-label={`${campaign.name} kampanyasını sil`}
                >
                    <Trash className="h-4 w-4" />
                </Button>
            </div>
        </div>
    );
};
