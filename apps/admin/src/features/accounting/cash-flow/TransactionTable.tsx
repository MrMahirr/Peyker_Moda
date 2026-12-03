import { useMemo } from 'react';
import type React from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { ArrowDownLeft, ArrowUpRight, CreditCard, Eye, Trash2, Wallet } from 'lucide-react';
import { DataGrid } from '@/components/shared/DataGrid';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/utils/formatters';
import type { Transaction } from '../services/transactions.service';
import { getTransactionCategoryLabel } from './transactionCategories';
import { TransactionMobileCard } from './TransactionMobileCard';

const formatTransactionDate = (date: string) =>
    new Date(date).toLocaleDateString('tr-TR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });

interface TransactionTableProps {
    data: Transaction[];
    onView: (id: string) => void;
    onDelete: (e: React.MouseEvent, id: string) => void;
}

export const TransactionTable = ({ data, onView, onDelete }: TransactionTableProps) => {
    const columns = useMemo<ColumnDef<Transaction>[]>(
        () => [
            {
                header: 'Tarih',
                accessorKey: 'transactionDate',
                meta: { hideBelow: 'md' },
                cell: ({ row }) => (
                    <span className="text-zinc-500 text-xs font-medium whitespace-nowrap">
                        {formatTransactionDate(row.original.transactionDate)}
                    </span>
                ),
            },
            {
                header: 'Tür',
                accessorKey: 'type',
                cell: ({ row }) => {
                    const isIncome = row.original.type === 'INCOME';
                    return isIncome ? (
                        <div className="inline-flex items-center text-emerald-600 text-xs font-bold uppercase tracking-wider">
                            <ArrowUpRight className="h-3.5 w-3.5 mr-1 shrink-0" /> Gelir
                        </div>
                    ) : (
                        <div className="inline-flex items-center text-red-600 text-xs font-bold uppercase tracking-wider">
                            <ArrowDownLeft className="h-3.5 w-3.5 mr-1 shrink-0" /> Gider
                        </div>
                    );
                },
            },
            {
                header: 'Ödeme / Kategori',
                accessorKey: 'category',
                meta: { hideBelow: 'sm' },
                cell: ({ row }) => {
                    const isCash = row.original.paymentMethod === 'CASH';
                    return (
                        <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="neutral">
                                {isCash ? (
                                    <Wallet className="h-3 w-3" />
                                ) : (
                                    <CreditCard className="h-3 w-3" />
                                )}
                                {isCash ? 'Nakit' : 'Banka'}
                            </Badge>
                            {row.original.category && (
                                <Badge variant="outline">
                                    {getTransactionCategoryLabel(row.original.category)}
                                </Badge>
                            )}
                        </div>
                    );
                },
            },
            {
                header: 'Açıklama',
                accessorKey: 'description',
                cell: ({ row }) => (
                    <span className="text-sm font-semibold text-zinc-900">
                        {row.original.description || '-'}
                    </span>
                ),
            },
            {
                header: 'Tutar',
                accessorKey: 'amount',
                cell: ({ row }) => {
                    const isIncome = row.original.type === 'INCOME';
                    const amt = Number(row.original.amount);
                    return (
                        <span
                            className={`font-mono text-sm font-bold tabular-nums whitespace-nowrap ${
                                isIncome ? 'text-emerald-600' : 'text-zinc-900'
                            }`}
                        >
                            {isIncome ? '+' : '-'}
                            {formatCurrency(amt)}
                        </span>
                    );
                },
            },
            {
                header: 'İşlem Yapan',
                id: 'updatedBy',
                meta: { hideBelow: 'lg' },
                cell: ({ row }) => {
                    const user = row.original.user;
                    return (
                        <span className="text-zinc-500 text-xs font-medium whitespace-nowrap">
                            {user ? `${user.firstName} ${user.lastName}` : 'Sistem'}
                        </span>
                    );
                },
            },
            {
                header: '',
                id: 'actions',
                enableSorting: false,
                cell: ({ row }) => (
                    <div className="flex justify-end gap-1">
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100"
                            onClick={(e) => {
                                e.stopPropagation();
                                onView(row.original.id);
                            }}
                            title="Detayı Görüntüle"
                            aria-label="İşlem detayını görüntüle"
                        >
                            <Eye className="h-4 w-4" />
                        </Button>
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="text-zinc-500 hover:text-red-600 hover:bg-red-50"
                            onClick={(e) => onDelete(e, row.original.id)}
                            title="İşlemi Sil"
                            aria-label="İşlemi sil"
                        >
                            <Trash2 className="h-4 w-4" />
                        </Button>
                    </div>
                ),
            },
        ],
        [onDelete, onView],
    );

    return (
        <DataGrid
            data={data}
            columns={columns}
            onRowClick={(tx) => onView(tx.id)}
            renderMobileCard={(tx) => (
                <TransactionMobileCard
                    transaction={tx}
                    formattedDate={formatTransactionDate(tx.transactionDate)}
                    onView={onView}
                    onDelete={onDelete}
                />
            )}
        />
    );
};
