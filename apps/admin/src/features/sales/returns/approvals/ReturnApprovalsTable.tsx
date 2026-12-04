import { useMemo } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import {
    BadgeCheck,
    Banknote,
    ShieldAlert,
    ShieldCheck,
    XCircle,
} from 'lucide-react';
import {
    DataGrid,
    type ServerPaginationProps,
} from '@/components/shared/DataGrid';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/utils/formatters';
import {
    returnsService,
    type ReturnRequest,
} from '../../services/returns.service';
import { formatReturnDate } from '../returnConstants';
import { ReturnSourceBadge, ReturnStatusBadge } from '../ReturnStatusBadges';
import { ReturnApprovalMobileCard } from './ReturnApprovalMobileCard';

interface ReturnApprovalsTableProps {
    data: ReturnRequest[];
    isAdmin: boolean;
    isLoading: boolean;
    serverPagination: ServerPaginationProps;
    onApprove: (ret: ReturnRequest) => void;
    onApproveCashRefund: (ret: ReturnRequest) => void;
    onRefund: (ret: ReturnRequest) => void;
    onReject: (ret: ReturnRequest) => void;
}

export const ReturnApprovalsTable = ({
    data,
    isAdmin,
    isLoading,
    serverPagination,
    onApprove,
    onApproveCashRefund,
    onRefund,
    onReject,
}: ReturnApprovalsTableProps) => {
    const columns = useMemo<ColumnDef<ReturnRequest>[]>(
        () => [
            {
                header: 'Sipariş / İade',
                accessorKey: 'orderNumber',
                cell: ({ row }) => (
                    <div className="space-y-1">
                        <div className="font-mono text-xs font-bold text-zinc-900 whitespace-nowrap">
                            {row.original.orderNumber}
                        </div>
                        <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[11px] text-zinc-500">
                                #{row.original.id.slice(0, 8)}
                            </span>
                            <ReturnSourceBadge source={row.original.source} />
                        </div>
                    </div>
                ),
            },
            {
                header: 'Müşteri',
                accessorKey: 'customer',
                cell: ({ row }) => (
                    <div>
                        <div className="font-semibold text-zinc-900 text-sm">
                            {row.original.customer}
                        </div>
                        {row.original.customerPhone && (
                            <div className="text-xs font-medium text-zinc-500">
                                {row.original.customerPhone}
                            </div>
                        )}
                    </div>
                ),
            },
            {
                header: 'Ürünler',
                id: 'items',
                enableSorting: false,
                meta: { hideBelow: 'lg' },
                cell: ({ row }) => {
                    const items = row.original.items;
                    if (items.length === 0) {
                        return (
                            <span className="text-xs text-zinc-500">
                                {row.original.itemCount} adet
                            </span>
                        );
                    }
                    const first = items[0];
                    const remaining = items.length - 1;
                    return (
                        <div className="max-w-[220px] space-y-0.5">
                            <div className="text-xs font-semibold text-zinc-800 truncate">
                                {first.productName}
                                {first.variantLabel
                                    ? ` (${first.variantLabel})`
                                    : ''}{' '}
                                × {first.quantity}
                            </div>
                            {remaining > 0 && (
                                <div className="text-[11px] font-medium text-zinc-500">
                                    +{remaining} kalem daha ({row.original.itemCount}{' '}
                                    adet)
                                </div>
                            )}
                            <div className="text-[11px] text-zinc-500 truncate">
                                {row.original.reason}
                            </div>
                        </div>
                    );
                },
            },
            {
                header: 'İade Tutarı',
                accessorKey: 'amount',
                cell: ({ row }) => (
                    <span className="font-bold text-sm font-mono text-zinc-900 tabular-nums whitespace-nowrap">
                        {formatCurrency(row.original.amount)}
                    </span>
                ),
            },
            {
                header: 'Ödeme / Talep Edilen',
                id: 'paymentMethods',
                enableSorting: false,
                cell: ({ row }) => {
                    const ret = row.original;
                    const effectiveRefundMethod =
                        ret.refundMethod ?? ret.originalPaymentMethods[0];
                    return (
                        <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-1">
                                <span className="text-[11px] text-zinc-500">
                                    Satış:
                                </span>
                                {ret.originalPaymentMethods.length > 0 ? (
                                    ret.originalPaymentMethods.map((method) => (
                                        <Badge key={method} variant="neutral">
                                            {returnsService.getPaymentMethodLabel(
                                                method,
                                            )}
                                        </Badge>
                                    ))
                                ) : (
                                    <Badge variant="neutral">Bilinmiyor</Badge>
                                )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1">
                                <span className="text-[11px] text-zinc-500">
                                    İade:
                                </span>
                                <Badge
                                    variant={
                                        ret.needsAdminCashApproval
                                            ? 'warning'
                                            : 'info'
                                    }
                                >
                                    {returnsService.getPaymentMethodLabel(
                                        effectiveRefundMethod,
                                    )}
                                </Badge>
                            </div>
                            {ret.needsAdminCashApproval && (
                                <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                                    <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                                    <span>Admin nakit onayı gerekli</span>
                                </div>
                            )}
                            {ret.cashRefundApprovedById && (
                                <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                                    <span>
                                        Nakit onaylı
                                        {ret.cashRefundApprovedByName
                                            ? ` (${ret.cashRefundApprovedByName})`
                                            : ''}
                                    </span>
                                </div>
                            )}
                        </div>
                    );
                },
            },
            {
                header: 'Oluşturan / Tarih',
                accessorKey: 'createdAt',
                meta: { hideBelow: 'lg' },
                cell: ({ row }) => (
                    <div className="space-y-0.5">
                        <div className="text-xs font-semibold text-zinc-800">
                            {row.original.createdByName}
                        </div>
                        <div className="text-[11px] font-medium text-zinc-500 whitespace-nowrap">
                            {formatReturnDate(row.original.createdAt)}
                        </div>
                    </div>
                ),
            },
            {
                header: 'Durum',
                accessorKey: 'status',
                cell: ({ row }) => (
                    <ReturnStatusBadge status={row.original.status} />
                ),
            },
            {
                header: 'İşlemler',
                id: 'actions',
                enableSorting: false,
                cell: ({ row }) => {
                    const ret = row.original;
                    const canApprove = ret.status === 'PENDING';
                    const canRefund = ret.status === 'APPROVED';
                    const canReject =
                        ret.status === 'PENDING' || ret.status === 'APPROVED';
                    const showAdminCashApprove =
                        isAdmin &&
                        ret.paidByCard &&
                        !ret.cashRefundApprovedById &&
                        (ret.status === 'PENDING' || ret.status === 'APPROVED');

                    return (
                        <div className="flex flex-wrap justify-end items-center gap-1.5">
                            {canApprove && (
                                <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    className="border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                                    onClick={() => onApprove(ret)}
                                    icon={<BadgeCheck className="h-3.5 w-3.5" />}
                                >
                                    Onayla
                                </Button>
                            )}

                            {showAdminCashApprove && (
                                <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    className="border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                                    onClick={() => onApproveCashRefund(ret)}
                                    icon={
                                        <ShieldCheck className="h-3.5 w-3.5" />
                                    }
                                    title="Kartla yapılan satışa nakit iade izni ver (Admin)"
                                >
                                    Nakit İadeyi Onayla
                                </Button>
                            )}

                            {canRefund && (
                                <Button
                                    type="button"
                                    variant="primary"
                                    size="sm"
                                    onClick={() => onRefund(ret)}
                                    icon={<Banknote className="h-3.5 w-3.5" />}
                                >
                                    İadeyi Öde
                                </Button>
                            )}

                            {canReject && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="text-zinc-500 hover:text-red-600 hover:bg-red-50"
                                    onClick={() => onReject(ret)}
                                    title="Reddet"
                                    aria-label="İade talebini reddet"
                                >
                                    <XCircle className="h-4 w-4" />
                                </Button>
                            )}
                        </div>
                    );
                },
            },
        ],
        [isAdmin, onApprove, onApproveCashRefund, onRefund, onReject],
    );

    return (
        <DataGrid
            data={data}
            columns={columns}
            isLoading={isLoading}
            serverPagination={serverPagination}
            renderMobileCard={(ret) => (
                <ReturnApprovalMobileCard
                    returnRequest={ret}
                    isAdmin={isAdmin}
                    onApprove={onApprove}
                    onApproveCashRefund={onApproveCashRefund}
                    onRefund={onRefund}
                    onReject={onReject}
                />
            )}
        />
    );
};
