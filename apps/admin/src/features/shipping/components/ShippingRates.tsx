import { useCallback, useEffect, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { MapPin, Plus, Loader2, AlertCircle, RefreshCw, Scale } from 'lucide-react';
import { shippingService } from '../services/shipping.service';
import type { ShippingRate } from '../types';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { DataGrid } from '@/components/shared/DataGrid';
import { formatCurrency } from '@/utils/formatters';

export const ShippingRates = () => {
    const [rates, setRates] = useState<ShippingRate[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);

    const fetchRates = useCallback(async () => {
        try {
            const data = await shippingService.getRates();
            setRates(data || []);
            setError(false);
        } catch {
            setError(true);
            toast.error('Tarifeler yüklenemedi');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchRates();
    }, [fetchRates]);

    const columns: ColumnDef<ShippingRate>[] = [
        {
            accessorKey: 'carrierName',
            header: 'Kargo Firması',
            cell: ({ row }) => (
                <span className="font-semibold text-zinc-900">{row.original.carrierName || 'Kargo'}</span>
            ),
        },
        {
            accessorKey: 'zone',
            header: 'Bölge',
            meta: { hideBelow: 'sm' },
            cell: ({ row }) => <span className="text-zinc-700">{row.original.zone}</span>,
        },
        {
            id: 'weightRange',
            header: 'Ağırlık Aralığı',
            meta: { hideBelow: 'md' },
            cell: ({ row }) => (
                <span className="text-zinc-600 tabular-nums">
                    {row.original.minWeight} kg – {row.original.maxWeight} kg
                </span>
            ),
        },
        {
            accessorKey: 'price',
            header: 'Ücret',
            cell: ({ row }) => (
                <span className="font-bold text-violet-600 tabular-nums whitespace-nowrap">
                    {formatCurrency(Number(row.original.price))}
                </span>
            ),
        },
    ];

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-64 gap-3 text-zinc-500">
                <Loader2 className="w-7 h-7 animate-spin text-zinc-900" />
                <span className="text-sm font-medium">Ücret tarifeleri yükleniyor...</span>
            </div>
        );
    }

    if (error && rates.length === 0) {
        return (
            <div className="p-6 flex flex-col items-center justify-center py-14 text-center gap-3">
                <AlertCircle className="w-8 h-8 text-red-500" />
                <p className="text-sm font-semibold text-zinc-800">Tarifeler yüklenemedi</p>
                <Button variant="secondary" size="sm" icon={<RefreshCw className="w-4 h-4" />} onClick={fetchRates}>
                    Tekrar Dene
                </Button>
            </div>
        );
    }

    return (
        <div className="p-4 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2.5 bg-violet-50 rounded-xl shrink-0">
                        <MapPin className="h-5 w-5 text-violet-600" />
                    </div>
                    <div className="min-w-0">
                        <h2 className="text-base sm:text-lg font-bold text-zinc-900">Kargo Ücret Tarifeleri</h2>
                        <p className="text-xs sm:text-[13px] text-zinc-500">
                            Bölge ve ağırlığa göre kargo ücretlerini belirleyin.
                        </p>
                    </div>
                </div>
                <Button icon={<Plus className="w-4 h-4" />} className="w-full sm:w-auto font-semibold shadow-sm">
                    Tarife Ekle
                </Button>
            </div>

            {rates.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 px-4 text-center bg-zinc-50 rounded-2xl border border-zinc-200/80 gap-2">
                    <MapPin className="w-10 h-10 text-zinc-300" />
                    <p className="text-sm font-semibold text-zinc-700">Henüz tarife eklenmemiş</p>
                    <p className="text-xs text-zinc-500">Bölge ve ağırlık bazlı kargo tarifeleri burada listelenir.</p>
                </div>
            ) : (
                <DataGrid
                    columns={columns}
                    data={rates}
                    renderMobileCard={(rate) => (
                        <div className="space-y-2.5">
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <p className="font-semibold text-sm text-zinc-900 truncate">
                                        {rate.carrierName || 'Kargo'}
                                    </p>
                                    <p className="text-xs text-zinc-500 mt-0.5 truncate">{rate.zone}</p>
                                </div>
                                <span className="font-bold text-sm text-violet-600 tabular-nums shrink-0">
                                    {formatCurrency(Number(rate.price))}
                                </span>
                            </div>
                            <div className="pt-2 border-t border-zinc-100 flex items-center gap-1.5 text-xs text-zinc-600">
                                <Scale className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                                <span>
                                    {rate.minWeight} kg – {rate.maxWeight} kg
                                </span>
                            </div>
                        </div>
                    )}
                />
            )}
        </div>
    );
};
