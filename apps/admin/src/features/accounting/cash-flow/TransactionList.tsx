import { useState, useEffect, useCallback, useMemo } from 'react';
import type React from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Plus, Filter, Loader2, AlertCircle, RefreshCcw } from 'lucide-react';
import { toast } from 'sonner';
import { showDeleteConfirm } from '@/utils/swal';
import { transactionsService, type Transaction } from '../services/transactions.service';
import { getTransactionCategoryLabel } from './transactionCategories';
import { TransactionModal } from './TransactionModal';
import { TransactionFilters } from './TransactionFilters';
import { TransactionTable } from './TransactionTable';

interface TransactionListProps {
    onTransactionChange?: () => void;
}

export const TransactionList = ({ onTransactionChange }: TransactionListProps) => {
    const navigate = useNavigate();
    const [searchTerm, setSearchTerm] = useState('');
    const [transactions, setTransactions] = useState<Transaction[]>([]);
    const [loading, setLoading] = useState(true);
    const [hasError, setHasError] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);

    const [isFilterOpen, setIsFilterOpen] = useState(false);
    const [filterType, setFilterType] = useState<string>('ALL');
    const [filterMethod, setFilterMethod] = useState<string>('ALL');

    const loadTransactions = useCallback(async () => {
        try {
            const response = await transactionsService.getAll({ limit: 200 });
            setTransactions(response.data || []);
            setHasError(false);
        } catch (err) {
            console.error('Failed to fetch transactions:', err);
            setHasError(true);
            toast.error('İşlemler yüklenirken bir hata oluştu');
        } finally {
            setLoading(false);
        }
    }, []);

    const refreshTransactions = useCallback(() => {
        setLoading(true);
        setHasError(false);
        void loadTransactions();
    }, [loadTransactions]);

    const handleTransactionMutated = useCallback(() => {
        refreshTransactions();
        onTransactionChange?.();
    }, [refreshTransactions, onTransactionChange]);

    const handleDelete = useCallback(
        async (e: React.MouseEvent, id: string) => {
            e.stopPropagation();
            const result = await showDeleteConfirm(
                'Bu kasa hareketini silmek istediğinize emin misiniz?',
                'Bu işlem geri alınamaz.',
            );
            if (result.isConfirmed) {
                try {
                    await transactionsService.delete(id);
                    toast.success('İşlem başarıyla silindi.');
                    handleTransactionMutated();
                } catch (err) {
                    console.error('Silme işlemi başarısız:', err);
                    toast.error('İşlem silinirken bir hata oluştu.');
                }
            }
        },
        [handleTransactionMutated],
    );

    const handleView = useCallback(
        (id: string) => {
            navigate(`/accounting/transactions/${id}`);
        },
        [navigate],
    );

    useEffect(() => {
        void loadTransactions();
    }, [loadTransactions]);

    const activeFilterCount =
        (filterType !== 'ALL' ? 1 : 0) + (filterMethod !== 'ALL' ? 1 : 0);

    const filteredData = useMemo(
        () =>
            transactions.filter((t) => {
                const query = searchTerm.toLocaleLowerCase('tr');
                const categoryLabel = getTransactionCategoryLabel(t.category).toLocaleLowerCase('tr');
                const matchesSearch =
                    (t.description?.toLocaleLowerCase('tr') || '').includes(query) ||
                    (t.category?.toLocaleLowerCase('tr') || '').includes(query) ||
                    categoryLabel.includes(query);

                const matchesType = filterType === 'ALL' || t.type === filterType;

                let matchesMethod = true;
                if (filterMethod === 'CASH') {
                    matchesMethod = t.paymentMethod === 'CASH';
                } else if (filterMethod === 'BANK') {
                    matchesMethod = t.paymentMethod !== 'CASH';
                }

                return matchesSearch && matchesType && matchesMethod;
            }),
        [transactions, searchTerm, filterType, filterMethod],
    );

    if (loading && transactions.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center h-64 gap-3 p-6">
                <Loader2 className="w-8 h-8 animate-spin text-zinc-900" />
                <p className="text-sm font-medium text-zinc-500">Kasa hareketleri yükleniyor...</p>
            </div>
        );
    }

    return (
        <div className="p-4 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                <h3 className="font-semibold text-base sm:text-lg text-zinc-900 tracking-tight">
                    Kasa Hareketleri
                </h3>
                <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
                    <Button
                        type="button"
                        variant={isFilterOpen || activeFilterCount > 0 ? 'primary' : 'secondary'}
                        onClick={() => setIsFilterOpen((prev) => !prev)}
                        aria-expanded={isFilterOpen}
                        icon={<Filter className="h-4 w-4" />}
                    >
                        <span>Filtrele</span>
                        {activeFilterCount > 0 && (
                            <span className="ml-1 inline-flex items-center justify-center h-5 min-w-5 px-1 rounded-full text-[11px] font-bold bg-white/20">
                                {activeFilterCount}
                            </span>
                        )}
                    </Button>
                    <Button
                        type="button"
                        variant="primary"
                        onClick={() => setIsModalOpen(true)}
                        icon={<Plus className="h-4 w-4" />}
                    >
                        Yeni İşlem
                    </Button>
                </div>
            </div>

            <TransactionFilters
                searchTerm={searchTerm}
                isFilterOpen={isFilterOpen}
                filterType={filterType}
                filterMethod={filterMethod}
                activeFilterCount={activeFilterCount}
                onSearchChange={setSearchTerm}
                onTypeChange={setFilterType}
                onMethodChange={setFilterMethod}
                onResetFilters={() => {
                    setFilterType('ALL');
                    setFilterMethod('ALL');
                }}
            />

            {hasError && transactions.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 py-12 px-4 text-center rounded-xl border border-red-200 bg-red-50/50">
                    <AlertCircle className="h-6 w-6 text-red-600" />
                    <p className="text-sm font-semibold text-red-700">
                        Kasa hareketleri yüklenemedi.
                    </p>
                    <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={refreshTransactions}
                        icon={<RefreshCcw className="h-4 w-4" />}
                    >
                        Tekrar Dene
                    </Button>
                </div>
            ) : (
                <TransactionTable
                    data={filteredData}
                    onView={handleView}
                    onDelete={(e, id) => void handleDelete(e, id)}
                />
            )}

            <TransactionModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onSuccess={handleTransactionMutated}
            />
        </div>
    );
};
