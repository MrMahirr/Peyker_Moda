import { useCallback, useEffect, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { DataGrid } from '@/components/shared/DataGrid';
import { Truck, Plus, Trash, Loader2, Power, AlertCircle, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { showDeleteConfirm, swal } from '@/utils/swal';
import { shippingService } from '../services/shipping.service';
import type { Carrier } from '../types';
import { CarrierModal } from './CarrierModal';
import { cn } from '@/lib/utils';

const getErrorMessage = (error: unknown, fallback: string): string => {
    if (typeof error === 'object' && error !== null && 'response' in error) {
        const response = (error as { response?: { data?: { message?: unknown } } }).response;
        if (typeof response?.data?.message === 'string' && response.data.message.trim()) {
            return response.data.message;
        }
    }
    return fallback;
};

export const CarrierList = () => {
    const [carriers, setCarriers] = useState<Carrier[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);

    const fetchCarriers = useCallback(async () => {
        try {
            const data = await shippingService.getCarriers();
            setCarriers(data || []);
            setError(false);
        } catch {
            setError(true);
            toast.error('Kargo firmaları yüklenemedi');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchCarriers();
    }, [fetchCarriers]);

    const handleDelete = async (id: string, name: string) => {
        const { isConfirmed } = await showDeleteConfirm(
            'Emin misiniz?',
            `${name} silinecek, onaylıyor musunuz?`,
        );
        if (!isConfirmed) return;

        try {
            await shippingService.deleteCarrier(id);
            toast.success('Firma silindi');
            await fetchCarriers();
        } catch (err: unknown) {
            toast.error(getErrorMessage(err, 'Firma silinemedi'));
        }
    };

    const handleToggleActive = async (carrier: Carrier) => {
        const actionText = carrier.isActive ? 'pasif' : 'aktif';
        const { isConfirmed } = await swal.fire({
            title: 'Emin misiniz?',
            text: `${carrier.name} firmasını ${actionText} duruma getirmek istiyor musunuz?`,
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'Evet, Güncelle',
            cancelButtonText: 'İptal',
        });

        if (!isConfirmed) return;

        try {
            await shippingService.updateCarrier(carrier.id, { isActive: !carrier.isActive });
            toast.success('Firma durumu güncellendi');
            await fetchCarriers();
        } catch (err: unknown) {
            toast.error(getErrorMessage(err, 'Firma durumu güncellenemedi'));
        }
    };

    const columns: ColumnDef<Carrier>[] = [
        {
            accessorKey: 'name',
            header: 'Firma Adı',
            cell: ({ row }) => (
                <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 bg-blue-50 rounded-lg shrink-0">
                        <Truck className="h-4 w-4 text-blue-600" />
                    </div>
                    <span className="font-semibold text-zinc-900 truncate">{row.original.name}</span>
                </div>
            ),
        },
        {
            accessorKey: 'code',
            header: 'Kısa Kod',
            meta: { hideBelow: 'sm' },
            cell: ({ row }) => (
                <span className="font-mono text-xs font-semibold text-zinc-600 bg-zinc-100 px-2 py-1 rounded">
                    {row.original.code}
                </span>
            ),
        },
        {
            accessorKey: 'isActive',
            header: 'Durum',
            cell: ({ row }) => (
                <Badge variant={row.original.isActive ? 'success' : 'neutral'} dot>
                    {row.original.isActive ? 'Aktif' : 'Pasif'}
                </Badge>
            ),
        },
        {
            id: 'actions',
            header: () => <span className="sr-only">İşlemler</span>,
            cell: ({ row }) => {
                const c = row.original;
                return (
                    <div className="flex justify-end gap-1">
                        <button
                            type="button"
                            onClick={() => handleToggleActive(c)}
                            aria-label={c.isActive ? `${c.name} firmasını pasif yap` : `${c.name} firmasını aktif yap`}
                            title={c.isActive ? 'Pasif Yap' : 'Aktif Yap'}
                            className={cn(
                                'min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-zinc-900/40',
                                c.isActive
                                    ? 'text-amber-600 hover:bg-amber-50'
                                    : 'text-emerald-600 hover:bg-emerald-50',
                            )}
                        >
                            <Power className="w-4 h-4" />
                        </button>
                        <button
                            type="button"
                            onClick={() => handleDelete(c.id, c.name)}
                            aria-label={`${c.name} firmasını sil`}
                            title="Sil"
                            className="min-h-11 min-w-11 inline-flex items-center justify-center text-zinc-500 hover:text-red-600 hover:bg-red-50 rounded-lg motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-zinc-900/40"
                        >
                            <Trash className="w-4 h-4" />
                        </button>
                    </div>
                );
            },
        },
    ];

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-64 gap-3 text-zinc-500">
                <Loader2 className="w-7 h-7 animate-spin text-zinc-900" />
                <span className="text-sm font-medium">Kargo firmaları yükleniyor...</span>
            </div>
        );
    }

    if (error && carriers.length === 0) {
        return (
            <div className="p-6 flex flex-col items-center justify-center py-14 text-center gap-3">
                <AlertCircle className="w-8 h-8 text-red-500" />
                <p className="text-sm font-semibold text-zinc-800">Kargo firmaları yüklenemedi</p>
                <Button variant="secondary" size="sm" icon={<RefreshCw className="w-4 h-4" />} onClick={fetchCarriers}>
                    Tekrar Dene
                </Button>
            </div>
        );
    }

    return (
        <div className="space-y-5 p-4 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 className="text-base sm:text-lg font-bold text-zinc-900">Kargo Firmaları</h2>
                    <p className="text-xs text-zinc-500 mt-0.5">Toplam {carriers.length} kayıtlı kargo firması</p>
                </div>
                <Button
                    onClick={() => setIsModalOpen(true)}
                    icon={<Plus className="w-4 h-4" />}
                    className="w-full sm:w-auto font-semibold shadow-sm"
                >
                    Firma Ekle
                </Button>
            </div>

            {carriers.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 px-4 text-center bg-zinc-50 rounded-2xl border border-zinc-200/80 gap-3">
                    <Truck className="w-10 h-10 text-zinc-300" />
                    <div>
                        <p className="text-sm font-semibold text-zinc-700">Henüz kargo firması eklenmemiş</p>
                        <p className="text-xs text-zinc-500 mt-1">Gönderi takibi için kargo firması tanımlayın.</p>
                    </div>
                    <Button size="sm" icon={<Plus className="w-4 h-4" />} onClick={() => setIsModalOpen(true)}>
                        İlk Firmayı Ekle
                    </Button>
                </div>
            ) : (
                <DataGrid
                    columns={columns}
                    data={carriers}
                    searchKey="name"
                    renderMobileCard={(c) => (
                        <div className="space-y-3">
                            <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="p-2.5 bg-blue-50 rounded-xl shrink-0">
                                        <Truck className="h-4 w-4 text-blue-600" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="font-semibold text-sm text-zinc-900 truncate">{c.name}</p>
                                        <span className="font-mono text-xs text-zinc-500">{c.code}</span>
                                    </div>
                                </div>
                                <Badge variant={c.isActive ? 'success' : 'neutral'} dot className="shrink-0">
                                    {c.isActive ? 'Aktif' : 'Pasif'}
                                </Badge>
                            </div>

                            <div className="flex items-center justify-end gap-1 pt-2 border-t border-zinc-100">
                                <button
                                    type="button"
                                    onClick={() => handleToggleActive(c)}
                                    aria-label={c.isActive ? `${c.name} firmasını pasif yap` : `${c.name} firmasını aktif yap`}
                                    className={cn(
                                        'min-h-11 px-3 inline-flex items-center gap-1.5 text-xs font-semibold rounded-lg motion-safe:transition-colors',
                                        c.isActive
                                            ? 'text-amber-600 hover:bg-amber-50'
                                            : 'text-emerald-600 hover:bg-emerald-50',
                                    )}
                                >
                                    <Power className="w-4 h-4" />
                                    {c.isActive ? 'Pasif Yap' : 'Aktif Yap'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleDelete(c.id, c.name)}
                                    aria-label={`${c.name} firmasını sil`}
                                    className="min-h-11 px-3 inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 hover:text-red-600 hover:bg-red-50 rounded-lg motion-safe:transition-colors"
                                >
                                    <Trash className="w-4 h-4" />
                                    Sil
                                </button>
                            </div>
                        </div>
                    )}
                />
            )}

            <CarrierModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onSuccess={fetchCarriers}
            />
        </div>
    );
};
