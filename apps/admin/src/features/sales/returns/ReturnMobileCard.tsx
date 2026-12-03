import { BadgeCheck, FileText, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/utils/formatters';
import type { ReturnRequest } from '../services/returns.service';
import { formatReturnDate } from './returnConstants';
import { ReturnSourceBadge, ReturnStatusBadge } from './ReturnStatusBadges';

interface ReturnMobileCardProps {
    returnRequest: ReturnRequest;
    onApprove: (ret: ReturnRequest) => void;
    onReject: (ret: ReturnRequest) => void;
    onDetail: (ret: ReturnRequest) => void;
}

export const ReturnMobileCard = ({
    returnRequest,
    onApprove,
    onReject,
    onDetail,
}: ReturnMobileCardProps) => {
    const canApprove = returnRequest.status === 'PENDING';
    const canReject =
        returnRequest.status === 'PENDING' || returnRequest.status === 'APPROVED';

    return (
        <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-zinc-900 bg-zinc-100 px-2 py-0.5 rounded-md border border-zinc-200/70">
                            #{returnRequest.id.slice(0, 8)}
                        </span>
                        <ReturnStatusBadge status={returnRequest.status} />
                        <ReturnSourceBadge source={returnRequest.source} />
                    </div>
                    <p className="text-sm font-semibold text-zinc-900 truncate">
                        {returnRequest.customer}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500">
                        <span className="font-mono font-medium text-zinc-600">
                            Sipariş: {returnRequest.orderNumber}
                        </span>
                        {returnRequest.customerPhone && (
                            <>
                                <span aria-hidden="true">•</span>
                                <span>{returnRequest.customerPhone}</span>
                            </>
                        )}
                    </div>
                </div>

                <div className="text-right shrink-0 space-y-1">
                    <p className="font-mono text-base font-bold text-zinc-900 tabular-nums">
                        {formatCurrency(returnRequest.amount)}
                    </p>
                    <span className="inline-block rounded bg-zinc-100 px-2 py-0.5 text-[11px] font-bold text-zinc-600">
                        {returnRequest.itemCount} kalem
                    </span>
                </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-zinc-100">
                <span className="text-xs font-medium text-zinc-500">
                    {formatReturnDate(returnRequest.createdAt)}
                </span>

                <div className="flex items-center gap-1 shrink-0">
                    {canApprove && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="min-h-11 min-w-11 text-zinc-500 hover:text-emerald-600 hover:bg-emerald-50"
                            onClick={() => onApprove(returnRequest)}
                            title="Onayla"
                            aria-label="İade talebini onayla"
                        >
                            <BadgeCheck className="h-4 w-4" />
                        </Button>
                    )}
                    {canReject && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="min-h-11 min-w-11 text-zinc-500 hover:text-red-600 hover:bg-red-50"
                            onClick={() => onReject(returnRequest)}
                            title="Reddet"
                            aria-label="İade talebini reddet"
                        >
                            <XCircle className="h-4 w-4" />
                        </Button>
                    )}
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="min-h-11 min-w-11 text-zinc-500 hover:text-indigo-600 hover:bg-indigo-50"
                        onClick={() => onDetail(returnRequest)}
                        title="Detay"
                        aria-label="İade talebi detayını görüntüle"
                    >
                        <FileText className="h-4 w-4" />
                    </Button>
                </div>
            </div>
        </div>
    );
};
