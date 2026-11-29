import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Calendar, Layers, Pencil, Target, ToggleLeft, ToggleRight, Trash } from 'lucide-react';
import type { PriceList } from '../services/price-lists.service';
import {
    formatPriceListDate,
    statusLabelMap,
    statusVariantMap,
} from './priceList.constants';

interface PriceListItemCardProps {
    priceList: PriceList;
    onToggleActive: (priceList: PriceList) => void;
    onEdit: (priceList: PriceList) => void;
    onDelete: (id: string) => void;
}

export const PriceListItemCard = ({
    priceList,
    onToggleActive,
    onEdit,
    onDelete,
}: PriceListItemCardProps) => {
    const startDate = formatPriceListDate(priceList.startsAt);
    const endDate = formatPriceListDate(priceList.endsAt);

    return (
        <article className="rounded-2xl border border-zinc-200/80 bg-white p-4 sm:p-5 shadow-sm hover:border-zinc-300 motion-safe:transition-colors motion-safe:duration-150">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-3 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold text-zinc-900 break-words">
                            {priceList.name}
                        </h3>
                        <Badge variant={statusVariantMap[priceList.effectiveStatus]} dot>
                            {statusLabelMap[priceList.effectiveStatus]}
                        </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="info">{priceList.scopeLabel}</Badge>
                        <Badge variant="neutral">
                            {priceList.customerGroupName ?? 'Tüm müşteriler'}
                        </Badge>
                        <Badge variant="warning">{priceList.adjustmentLabel}</Badge>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1 text-xs text-zinc-500">
                        <div className="flex items-center gap-1.5 min-w-0">
                            <Target className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                            <span className="truncate">
                                <span className="font-medium text-zinc-700">Hedef:</span>{' '}
                                {priceList.targetName ?? 'Tüm ürünler'}
                            </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <Layers className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                            <span>
                                <span className="font-medium text-zinc-700">Öncelik:</span>{' '}
                                {priceList.priority}
                            </span>
                        </div>
                        {(startDate || endDate) && (
                            <div className="flex items-center gap-1.5 min-w-0">
                                <Calendar className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                                <span className="truncate">
                                    {startDate ?? '—'} – {endDate ?? 'Süresiz'}
                                </span>
                            </div>
                        )}
                    </div>

                    {priceList.description && (
                        <p className="text-sm text-zinc-600 leading-relaxed break-words">
                            {priceList.description}
                        </p>
                    )}
                </div>

                <div className="flex items-center justify-end gap-1.5 pt-3 border-t border-zinc-100 sm:pt-0 sm:border-t-0 shrink-0">
                    <Button
                        variant="ghost"
                        size="icon"
                        className={`h-11 w-11 ${
                            priceList.isActive
                                ? 'text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700'
                                : 'text-zinc-400 hover:bg-emerald-50 hover:text-emerald-600'
                        }`}
                        onClick={() => onToggleActive(priceList)}
                        aria-label={
                            priceList.isActive
                                ? `${priceList.name} listesini pasifleştir`
                                : `${priceList.name} listesini aktifleştir`
                        }
                        title={priceList.isActive ? 'Pasifleştir' : 'Aktifleştir'}
                    >
                        {priceList.isActive ? (
                            <ToggleRight className="h-5 w-5" />
                        ) : (
                            <ToggleLeft className="h-5 w-5" />
                        )}
                    </Button>
                    <Button
                        variant="ghost"
                        size="icon"
                        className="h-11 w-11 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100"
                        onClick={() => onEdit(priceList)}
                        aria-label={`${priceList.name} listesini düzenle`}
                        title="Düzenle"
                    >
                        <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                        variant="ghost"
                        size="icon"
                        className="h-11 w-11 text-zinc-400 hover:text-red-600 hover:bg-red-50"
                        onClick={() => onDelete(priceList.id)}
                        aria-label={`${priceList.name} listesini sil`}
                        title="Sil"
                    >
                        <Trash className="h-4 w-4" />
                    </Button>
                </div>
            </div>
        </article>
    );
};
