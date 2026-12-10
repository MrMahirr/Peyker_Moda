import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import type { ColumnDef } from '@tanstack/react-table';
import { Eye } from 'lucide-react';
import {
    DataGrid,
    type ServerPaginationProps,
} from '@/components/shared/DataGrid';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/utils/formatters';
import type { PaymentAttemptListItem } from '../types';
import { formatOrderDate } from '../orders/orderConstants';
import { PaymentAttemptStatusBadge } from '../orders/OrderStatusBadge';
import { PaymentRefundMobileCard } from './PaymentRefundMobileCard';
import { PaymentProviderBadge } from './PaymentProviderBadge';

interface PaymentRefundsTableProps {
    data: PaymentAttemptListItem[];
    isLoading: boolean;
    serverPagination: ServerPaginationProps;
    onOpenOrder: (orderId: string) => void;
}

export const PaymentRefundsTable = ({
    data,
    isLoading,
    serverPagination,
    onOpenOrder,
}: PaymentRefundsTableProps) => {
    const columns = useMemo<ColumnDef<PaymentAttemptListItem>[]>(
        () => [
            {
                accessorKey: 'order.orderNumber',
                header: 'Sipariş No',
                cell: ({ row }) => {
                    const { order } = row.original;
                    return (
                        <div className="space-y-1">
                            <Link
                                to={`/sales/orders/${order.id}`}
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center font-mono text-xs font-bold text-zinc-900 bg-zinc-100 hover:bg-zinc-200/80 px-2 py-1 rounded-md border border-zinc-200/70 whitespace-nowrap transition-colors"
                            >
                                {order.orderNumber}
                            </Link>
                            {order.customerName && (
                                <div className="text-xs font-medium text-zinc-500 truncate max-w-[200px]">
                                    {order.customerName}
                                </div>
                            )}
                        </div>
                    );
                },
            },
            {
                accessorKey: 'status',
                header: 'Durum',
                cell: ({ row }) => (
                    <PaymentAttemptStatusBadge status={row.original.status} />
                ),
            },
            {
                accessorKey: 'provider',
                header: 'Sağlayıcı',
                cell: ({ row }) => (
                    <PaymentProviderBadge provider={row.original.provider} />
                ),
            },
            {
                accessorKey: 'providerPaymentId',
                header: 'İşlem no',
                enableSorting: false,
                cell: ({ row }) => row.original.providerPaymentId ? (
                    <span className="block max-w-[180px] font-mono text-xs text-zinc-700 break-all">
                        {row.original.providerPaymentId}
                    </span>
                ) : <span className="text-xs text-zinc-400">—</span>,
            },
            {
                accessorKey: 'price',
                header: 'Tutar',
                cell: ({ row }) => {
                    const { price, paidPrice, installment } = row.original;
                    const hasInstallment =
                        installment !== null &&
                        installment !== undefined &&
                        installment > 1;
                    return (
                        <div className="whitespace-nowrap">
                            <div className="font-bold text-sm font-mono text-zinc-900 tabular-nums">
                                {formatCurrency(Number(price))}
                            </div>
                            {paidPrice !== null && paidPrice !== undefined && hasInstallment && (
                                <div className="text-xs text-zinc-500 font-mono tabular-nums">
                                    {formatCurrency(Number(paidPrice))} ({installment} taksit)
                                </div>
                            )}
                        </div>
                    );
                },
            },
            {
                accessorKey: 'errorMessage',
                header: 'Hata Mesajı',
                enableSorting: false,
                cell: ({ row }) => {
                    const message = row.original.errorMessage;
                    if (!message) {
                        return <span className="text-xs text-zinc-400">—</span>;
                    }
                    return (
                        <p
                            title={message}
                            className="text-xs text-red-700 max-w-xs line-clamp-2 break-words"
                        >
                            {message}
                        </p>
                    );
                },
            },
            {
                accessorKey: 'createdAt',
                header: 'Tarih',
                meta: { hideBelow: 'md' },
                cell: ({ row }) => (
                    <span className="text-xs font-medium text-zinc-500 whitespace-nowrap">
                        {formatOrderDate(row.original.createdAt)}
                    </span>
                ),
            },
            {
                id: 'actions',
                enableSorting: false,
                cell: ({ row }) => (
                    <div className="flex justify-end">
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100"
                            onClick={(e) => {
                                e.stopPropagation();
                                onOpenOrder(row.original.order.id);
                            }}
                            aria-label={`Sipariş ${row.original.order.orderNumber} detayını aç`}
                        >
                            <Eye className="h-4 w-4" />
                        </Button>
                    </div>
                ),
            },
        ],
        [onOpenOrder],
    );

    return (
        <DataGrid
            columns={columns}
            data={data}
            isLoading={isLoading}
            serverPagination={serverPagination}
            onRowClick={(item) => onOpenOrder(item.order.id)}
            renderMobileCard={(item) => (
                <PaymentRefundMobileCard
                    attempt={item}
                    onOpenOrder={onOpenOrder}
                />
            )}
        />
    );
};
