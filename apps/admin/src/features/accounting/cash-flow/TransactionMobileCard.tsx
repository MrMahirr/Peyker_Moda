import type React from 'react';
import { ArrowUpRight, ArrowDownLeft, Wallet, CreditCard, Eye, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/utils/formatters';
import type { Transaction } from '../services/transactions.service';
import { getTransactionCategoryLabel } from './transactionCategories';

interface TransactionMobileCardProps {
    transaction: Transaction;
    formattedDate: string;
    onView: (id: string) => void;
    onDelete: (e: React.MouseEvent, id: string) => void;
}

export const TransactionMobileCard = ({
    transaction,
    formattedDate,
    onView,
    onDelete,
}: TransactionMobileCardProps) => {
    const isIncome = transaction.type === 'INCOME';
    const isCash = transaction.paymentMethod === 'CASH';
    const userName = transaction.user
        ? `${transaction.user.firstName} ${transaction.user.lastName}`
        : 'Sistem';

    return (
        <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={isIncome ? 'success' : 'error'}>
                            {isIncome ? (
                                <ArrowUpRight className="h-3 w-3" />
                            ) : (
                                <ArrowDownLeft className="h-3 w-3" />
                            )}
                            {isIncome ? 'Gelir' : 'Gider'}
                        </Badge>
                        <Badge variant="neutral">
                            {isCash ? (
                                <Wallet className="h-3 w-3" />
                            ) : (
                                <CreditCard className="h-3 w-3" />
                            )}
                            {isCash ? 'Nakit' : 'Banka'}
                        </Badge>
                        {transaction.category && (
                            <Badge variant="outline">
                                {getTransactionCategoryLabel(transaction.category)}
                            </Badge>
                        )}
                    </div>
                    <p className="text-sm font-semibold text-zinc-900 break-words">
                        {transaction.description || 'Açıklama belirtilmemiş'}
                    </p>
                </div>

                <span
                    className={`font-mono text-base font-bold tabular-nums shrink-0 ${
                        isIncome ? 'text-emerald-600' : 'text-zinc-900'
                    }`}
                >
                    {isIncome ? '+' : '-'}
                    {formatCurrency(Number(transaction.amount))}
                </span>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-zinc-100">
                <div className="min-w-0 text-xs text-zinc-500 space-y-0.5">
                    <p className="truncate">{formattedDate}</p>
                    <p className="truncate font-medium text-zinc-600">{userName}</p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="min-h-11 min-w-11 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100"
                        onClick={(e) => {
                            e.stopPropagation();
                            onView(transaction.id);
                        }}
                        aria-label="İşlem detayını görüntüle"
                    >
                        <Eye className="h-4 w-4" />
                    </Button>
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="min-h-11 min-w-11 text-zinc-500 hover:text-red-600 hover:bg-red-50"
                        onClick={(e) => onDelete(e, transaction.id)}
                        aria-label="İşlemi sil"
                    >
                        <Trash2 className="h-4 w-4" />
                    </Button>
                </div>
            </div>
        </div>
    );
};
