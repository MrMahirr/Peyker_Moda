import { useState } from 'react';
import { Filter, Search, SlidersHorizontal, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { cn } from '@/lib/utils';
import type {
    ReturnPaymentMethod,
    ReturnStatus,
} from '../../services/returns.service';
import {
    RETURN_APPROVAL_STATUS_OPTIONS,
    RETURN_PAYMENT_METHOD_OPTIONS,
} from '../returnConstants';

interface ReturnApprovalsFiltersProps {
    searchInput: string;
    statusFilter: ReturnStatus | '';
    paymentMethodFilter: ReturnPaymentMethod | '';
    dateFrom: string;
    dateTo: string;
    onSearchInputChange: (value: string) => void;
    onApplySearch: () => void;
    onStatusChange: (value: ReturnStatus | '') => void;
    onPaymentMethodChange: (value: ReturnPaymentMethod | '') => void;
    onDateFromChange: (value: string) => void;
    onDateToChange: (value: string) => void;
    onReset: () => void;
}

export const ReturnApprovalsFilters = ({
    searchInput,
    statusFilter,
    paymentMethodFilter,
    dateFrom,
    dateTo,
    onSearchInputChange,
    onApplySearch,
    onStatusChange,
    onPaymentMethodChange,
    onDateFromChange,
    onDateToChange,
    onReset,
}: ReturnApprovalsFiltersProps) => {
    const [mobilePanelOpen, setMobilePanelOpen] = useState(false);

    const activeFilterCount =
        (statusFilter ? 1 : 0) +
        (paymentMethodFilter ? 1 : 0) +
        (dateFrom ? 1 : 0) +
        (dateTo ? 1 : 0);

    return (
        <div className="space-y-3 bg-zinc-50 p-3 sm:p-4 rounded-xl border border-zinc-200/80 shadow-sm">
            <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="flex-1 min-w-0">
                    <Input
                        icon={<Search className="h-4 w-4" />}
                        placeholder="Sipariş no, müşteri adı veya telefon ara..."
                        value={searchInput}
                        onChange={(e) => onSearchInputChange(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') onApplySearch();
                        }}
                        aria-label="İade onaylarında ara"
                    />
                </div>

                <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
                    <Button
                        type="button"
                        variant={
                            mobilePanelOpen || activeFilterCount > 0
                                ? 'primary'
                                : 'secondary'
                        }
                        onClick={() => setMobilePanelOpen((prev) => !prev)}
                        aria-expanded={mobilePanelOpen}
                        icon={<SlidersHorizontal className="h-4 w-4" />}
                        className="lg:hidden"
                    >
                        <span>Filtreler</span>
                        {activeFilterCount > 0 && (
                            <span className="ml-0.5 inline-flex items-center justify-center h-5 min-w-5 px-1 rounded-full text-[11px] font-bold bg-white/20">
                                {activeFilterCount}
                            </span>
                        )}
                    </Button>

                    <Button
                        type="button"
                        variant="primary"
                        onClick={onApplySearch}
                        icon={<Search className="h-4 w-4" />}
                        className="w-full sm:w-auto"
                    >
                        Ara
                    </Button>
                </div>
            </div>

            <div
                className={cn(
                    mobilePanelOpen ? 'grid' : 'hidden lg:grid',
                    'grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end pt-3 border-t border-zinc-200/70',
                )}
            >
                <Select
                    label="Durum"
                    value={statusFilter}
                    onChange={(e) =>
                        onStatusChange(e.target.value as ReturnStatus | '')
                    }
                    options={RETURN_APPROVAL_STATUS_OPTIONS}
                />

                <Select
                    label="Ödeme Yöntemi"
                    value={paymentMethodFilter}
                    onChange={(e) =>
                        onPaymentMethodChange(
                            e.target.value as ReturnPaymentMethod | '',
                        )
                    }
                    options={RETURN_PAYMENT_METHOD_OPTIONS}
                />

                <Input
                    label="Başlangıç"
                    type="date"
                    value={dateFrom}
                    onChange={(e) => onDateFromChange(e.target.value)}
                />

                <Input
                    label="Bitiş"
                    type="date"
                    value={dateTo}
                    onChange={(e) => onDateToChange(e.target.value)}
                />

                <Button
                    type="button"
                    variant="secondary"
                    onClick={onReset}
                    icon={
                        activeFilterCount > 0 ? (
                            <X className="h-4 w-4" />
                        ) : (
                            <Filter className="h-4 w-4" />
                        )
                    }
                    className="w-full sm:col-span-2 lg:col-span-1"
                >
                    Filtreleri Temizle
                </Button>
            </div>
        </div>
    );
};
