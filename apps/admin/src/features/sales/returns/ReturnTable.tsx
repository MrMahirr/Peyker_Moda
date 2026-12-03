import { useMemo } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { BadgeCheck, FileText, XCircle } from 'lucide-react';
import { DataGrid } from '@/components/shared/DataGrid';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/utils/formatters';
import type { ReturnRequest } from '../services/returns.service';
import { formatReturnDate } from './returnConstants';
import { ReturnSourceBadge, ReturnStatusBadge } from './ReturnStatusBadges';
import { ReturnMobileCard } from './ReturnMobileCard';

interface ReturnTableProps {
    data: ReturnRequest[];
    onApprove: (ret: ReturnRequest) => void;
    onReject: (ret: ReturnRequest) => void;
    onDetail: (ret: ReturnRequest) => void;
}

export const ReturnTable = ({
    data,
    onApprove,
    onReject,
    onDetail,
}: ReturnTableProps) => {
    const columns = useMemo<ColumnDef<ReturnRequest>[]>(
        () => [
            {
                header: 'İade No',
                accessorKey: 'id',
                meta: { hideBelow: 'md' },
                cell: ({ row }) => (
                    <span className="font-mono text-xs font-bold text-zinc-900 whitespace-nowrap">
                        {row.original.id.slice(0, 8)}
                    </span>
                ),
            },
            {
                header: 'Sipariş No',
                accessorKey: 'orderNumber',
                cell: ({ row }) => (
                    <span className="font-mono text-xs text-zinc-700 font-semibold whitespace-nowrap">
                        {row.original.orderNumber}
                    </span>
                ),
            },
            {
                header: 'Kaynak',
                accessorKey: 'source',
                meta: { hideBelow: 'md' },
                cell: ({ row }) => <ReturnSourceBadge source={row.original.source} />,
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
                header: 'Talep Tarihi',
                accessorKey: 'createdAt',
                meta: { hideBelow: 'lg' },
                cell: ({ row }) => (
                    <span className="text-xs font-medium text-zinc-600 whitespace-nowrap">
                        {formatReturnDate(row.original.createdAt)}
                    </span>
                ),
            },
            {
                header: 'Tutar',
                accessorKey: 'amount',
                cell: ({ row }) => (
                    <span className="font-bold text-sm font-mono text-zinc-900 tabular-nums whitespace-nowrap">
                        {formatCurrency(row.original.amount)}
                    </span>
                ),
            },
            {
                header: 'Kalem',
                accessorKey: 'itemCount',
                meta: { hideBelow: 'lg' },
                cell: ({ row }) => (
                    <span className="rounded bg-zinc-100 px-2 py-1 text-xs font-bold text-zinc-600 tabular-nums">
                        {row.original.itemCount}
                    </span>
                ),
            },
            {
                header: 'Durum',
                accessorKey: 'status',
                cell: ({ row }) => <ReturnStatusBadge status={row.original.status} />,
            },
            {
                header: 'İşlemler',
                id: 'actions',
                enableSorting: false,
                cell: ({ row }) => {
                    const ret = row.original;
                    const canApprove = ret.status === 'PENDING';
                    const canReject = ret.status === 'PENDING' || ret.status === 'APPROVED';

                    return (
                        <div className="flex justify-end items-center gap-1">
                            {canApprove && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="text-zinc-500 hover:text-emerald-600 hover:bg-emerald-50"
                                    onClick={() => onApprove(ret)}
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
                                    className="text-zinc-500 hover:text-red-600 hover:bg-red-50"
                                    onClick={() => onReject(ret)}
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
                                className="text-zinc-500 hover:text-indigo-600 hover:bg-indigo-50"
                                title="Detay"
                                aria-label="İade talebi detayını görüntüle"
                                onClick={() => onDetail(ret)}
                            >
                                <FileText className="h-4 w-4" />
                            </Button>
                        </div>
                    );
                },
            },
        ],
        [onApprove, onDetail, onReject],
    );

    return (
        <DataGrid
            data={data}
            columns={columns}
            renderMobileCard={(ret) => (
                <ReturnMobileCard
                    returnRequest={ret}
                    onApprove={onApprove}
                    onReject={onReject}
                    onDetail={onDetail}
                />
            )}
        />
    );
};
