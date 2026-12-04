import {
    BadgeCheck,
    Banknote,
    ShieldAlert,
    ShieldCheck,
    User,
    XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/utils/formatters';
import {
    returnsService,
    type ReturnRequest,
} from '../../services/returns.service';
import { formatReturnDate } from '../returnConstants';
import { ReturnSourceBadge, ReturnStatusBadge } from '../ReturnStatusBadges';

interface ReturnApprovalMobileCardProps {
    returnRequest: ReturnRequest;
    isAdmin: boolean;
    onApprove: (ret: ReturnRequest) => void;
    onApproveCashRefund: (ret: ReturnRequest) => void;
    onRefund: (ret: ReturnRequest) => void;
    onReject: (ret: ReturnRequest) => void;
}

export const ReturnApprovalMobileCard = ({
    returnRequest,
    isAdmin,
    onApprove,
    onApproveCashRefund,
    onRefund,
    onReject,
}: ReturnApprovalMobileCardProps) => {
    const canApprove = returnRequest.status === 'PENDING';
    const canRefund = returnRequest.status === 'APPROVED';
    const canReject =
        returnRequest.status === 'PENDING' || returnRequest.status === 'APPROVED';
    const showAdminCashApprove =
        isAdmin &&
        returnRequest.paidByCard &&
        !returnRequest.cashRefundApprovedById &&
        (returnRequest.status === 'PENDING' ||
            returnRequest.status === 'APPROVED');

    return (
        <div className="space-y-3">
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-zinc-900 bg-zinc-100 px-2 py-0.5 rounded-md border border-zinc-200/70">
                            {returnRequest.orderNumber}
                        </span>
                        <ReturnStatusBadge status={returnRequest.status} />
                        <ReturnSourceBadge source={returnRequest.source} />
                    </div>
                    <p className="text-sm font-semibold text-zinc-900 truncate">
                        {returnRequest.customer}
                    </p>
                    {returnRequest.customerPhone && (
                        <p className="text-xs text-zinc-500">
                            {returnRequest.customerPhone}
                        </p>
                    )}
                </div>

                <div className="text-right shrink-0 space-y-1">
                    <p className="font-mono text-base font-bold text-zinc-900 tabular-nums">
                        {formatCurrency(returnRequest.amount)}
                    </p>
                    <span className="inline-block rounded bg-zinc-100 px-2 py-0.5 text-[11px] font-bold text-zinc-600">
                        {returnRequest.itemCount} adet
                    </span>
                </div>
            </div>

            {/* Items summary */}
            {returnRequest.items.length > 0 && (
                <div className="rounded-lg bg-zinc-50 border border-zinc-200/70 p-2.5 space-y-1">
                    {returnRequest.items.slice(0, 3).map((item) => (
                        <div
                            key={item.id}
                            className="flex items-center justify-between gap-2 text-xs"
                        >
                            <span className="text-zinc-700 font-medium truncate">
                                {item.productName}
                                {item.variantLabel
                                    ? ` (${item.variantLabel})`
                                    : ''}{' '}
                                × {item.quantity}
                            </span>
                            {item.refundAmount > 0 && (
                                <span className="font-mono font-semibold text-zinc-700 shrink-0 tabular-nums">
                                    {formatCurrency(item.refundAmount)}
                                </span>
                            )}
                        </div>
                    ))}
                    {returnRequest.items.length > 3 && (
                        <p className="text-[11px] text-zinc-500">
                            +{returnRequest.items.length - 3} kalem daha
                        </p>
                    )}
                </div>
            )}

            {/* Payment methods & cash approval state */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-zinc-500 font-medium">Satış:</span>
                {returnRequest.originalPaymentMethods.length > 0 ? (
                    returnRequest.originalPaymentMethods.map((method) => (
                        <Badge key={method} variant="neutral">
                            {returnsService.getPaymentMethodLabel(method)}
                        </Badge>
                    ))
                ) : (
                    <Badge variant="neutral">Bilinmiyor</Badge>
                )}

                <span className="text-zinc-400 mx-0.5">→</span>
                <span className="text-zinc-500 font-medium">İade:</span>
                <Badge
                    variant={
                        returnRequest.needsAdminCashApproval ? 'warning' : 'info'
                    }
                >
                    {returnsService.getPaymentMethodLabel(
                        returnRequest.refundMethod ??
                            returnRequest.originalPaymentMethods[0],
                    )}
                </Badge>
            </div>

            {returnRequest.needsAdminCashApproval && (
                <div className="flex items-center gap-1.5 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-xs font-semibold text-amber-800">
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                    Kart satışına nakit iade için admin onayı gerekli
                </div>
            )}

            {returnRequest.cashRefundApprovedById && (
                <div className="flex items-center gap-1.5 rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 text-xs font-semibold text-emerald-800">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                    Nakit iade onaylı
                    {returnRequest.cashRefundApprovedByName
                        ? ` (${returnRequest.cashRefundApprovedByName})`
                        : ''}
                </div>
            )}

            {/* Meta row */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 pt-1">
                <span className="inline-flex items-center gap-1 font-medium">
                    <User className="h-3.5 w-3.5 text-zinc-400" />
                    {returnRequest.createdByName}
                </span>
                <span>{formatReturnDate(returnRequest.createdAt)}</span>
            </div>

            {/* Action buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-zinc-100">
                {canApprove && (
                    <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        className="flex-1 min-h-10 bg-emerald-600 hover:bg-emerald-700 text-white"
                        onClick={() => onApprove(returnRequest)}
                        icon={<BadgeCheck className="h-4 w-4" />}
                    >
                        Onayla
                    </Button>
                )}

                {showAdminCashApprove && (
                    <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="flex-1 min-h-10 border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                        onClick={() => onApproveCashRefund(returnRequest)}
                        icon={<ShieldCheck className="h-4 w-4" />}
                    >
                        Nakit İadeyi Onayla
                    </Button>
                )}

                {canRefund && (
                    <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        className="flex-1 min-h-10"
                        onClick={() => onRefund(returnRequest)}
                        icon={<Banknote className="h-4 w-4" />}
                    >
                        İadeyi Öde
                    </Button>
                )}

                {canReject && (
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="min-h-10 text-red-600 hover:text-red-700 hover:bg-red-50"
                        onClick={() => onReject(returnRequest)}
                        icon={<XCircle className="h-4 w-4" />}
                    >
                        Reddet
                    </Button>
                )}
            </div>
        </div>
    );
};
