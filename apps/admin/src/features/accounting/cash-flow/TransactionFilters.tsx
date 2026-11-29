import { Search } from 'lucide-react';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Button } from '@/components/ui/Button';

const TYPE_OPTIONS = [
    { value: 'ALL', label: 'Tümü' },
    { value: 'INCOME', label: 'Sadece Gelirler' },
    { value: 'EXPENSE', label: 'Sadece Giderler' },
];

const METHOD_OPTIONS = [
    { value: 'ALL', label: 'Tümü' },
    { value: 'CASH', label: 'Nakit Kasa' },
    { value: 'BANK', label: 'Banka İşlemleri' },
];

interface TransactionFiltersProps {
    searchTerm: string;
    isFilterOpen: boolean;
    filterType: string;
    filterMethod: string;
    activeFilterCount: number;
    onSearchChange: (value: string) => void;
    onTypeChange: (value: string) => void;
    onMethodChange: (value: string) => void;
    onResetFilters: () => void;
}

export const TransactionFilters = ({
    searchTerm,
    isFilterOpen,
    filterType,
    filterMethod,
    activeFilterCount,
    onSearchChange,
    onTypeChange,
    onMethodChange,
    onResetFilters,
}: TransactionFiltersProps) => {
    return (
        <div className="flex flex-col gap-3">
            <div className="bg-zinc-50 p-2.5 sm:p-3 rounded-xl border border-zinc-200/80">
                <div className="w-full sm:max-w-md">
                    <Input
                        icon={<Search className="h-4 w-4" />}
                        placeholder="Açıklama veya kategori ara..."
                        value={searchTerm}
                        onChange={(e) => onSearchChange(e.target.value)}
                        aria-label="Açıklama veya kategori ara"
                    />
                </div>
            </div>

            {isFilterOpen && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-end p-4 bg-surface rounded-xl border border-zinc-200/80 shadow-sm motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-2 motion-safe:duration-200">
                    <Select
                        label="İşlem Tipi"
                        value={filterType}
                        onChange={(e) => onTypeChange(e.target.value)}
                        options={TYPE_OPTIONS}
                    />
                    <Select
                        label="Ödeme Yöntemi"
                        value={filterMethod}
                        onChange={(e) => onMethodChange(e.target.value)}
                        options={METHOD_OPTIONS}
                    />
                    {activeFilterCount > 0 && (
                        <Button
                            type="button"
                            variant="ghost"
                            onClick={onResetFilters}
                            className="w-full sm:w-auto justify-self-start text-red-600 hover:text-red-700 hover:bg-red-50"
                        >
                            Filtreleri Temizle
                        </Button>
                    )}
                </div>
            )}
        </div>
    );
};
