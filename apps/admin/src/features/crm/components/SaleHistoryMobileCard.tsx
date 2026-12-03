import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/utils/formatters';
import { Calendar, Eye, FileText, Package } from 'lucide-react';

export interface SaleRecord {
    id: string;
    orderId: string;
    date: string;
    total: number;
    items: number;
    status: string;
}

interface SaleHistoryMobileCardProps {
    sale: SaleRecord;
    statusInfo: { label: string; variant: 'success' | 'error' | 'neutral' };
    onViewOrder: (orderId: string) => void;
    onPrintReceipt: (orderId: string) => void;
}

export const SaleHistoryMobileCard = ({
    sale,
    statusInfo,
    onViewOrder,
    onPrintReceipt,
}: SaleHistoryMobileCardProps) => (
    <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
            <span className="font-mono font-bold text-sm text-zinc-900">#{sale.id}</span>
            <Badge variant={statusInfo.variant} dot>
                {statusInfo.label}
            </Badge>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
            <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-zinc-400" />
                {sale.date}
            </span>
            <span className="inline-flex items-center gap-1.5">
                <Package className="h-3.5 w-3.5 text-zinc-400" />
                {sale.items} ürün
            </span>
        </div>

        <div className="flex items-center justify-between gap-3 pt-2 border-t border-zinc-100">
            <span className="font-bold font-mono text-base text-zinc-900">
                {formatCurrency(sale.total)}
            </span>
            <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                <Button
                    variant="secondary"
                    size="sm"
                    className="min-h-11 px-3 text-xs"
                    onClick={() => onViewOrder(sale.orderId)}
                    aria-label={`#${sale.id} siparişini görüntüle`}
                >
                    <Eye className="h-4 w-4" />
                    Detay
                </Button>
                <Button
                    variant="ghost"
                    size="icon"
                    className="h-11 w-11 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100"
                    onClick={() => onPrintReceipt(sale.orderId)}
                    aria-label={`#${sale.id} fişini indir`}
                >
                    <FileText className="h-4 w-4" />
                </Button>
            </div>
        </div>
    </div>
);
