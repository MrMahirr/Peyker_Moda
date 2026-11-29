import { useCallback, useEffect, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { DataGrid } from '@/components/shared/DataGrid';
import {
    Plus,
    Building,
    Edit2,
    Trash2,
    Loader2,
    AlertCircle,
    RefreshCw,
    User as UserIcon,
    Mail,
    Phone,
} from 'lucide-react';
import { suppliersService, type CreateSupplierDto, type UpdateSupplierDto } from '../suppliers.service';
import type { Supplier } from '../types';
import { SupplierModal } from './SupplierModal';
import { toast } from 'sonner';
import { showDeleteConfirm } from '@/utils/swal';

const getErrorMessage = (error: unknown, fallback: string): string => {
    if (typeof error === 'object' && error !== null && 'response' in error) {
        const response = (error as { response?: { data?: { message?: unknown } } }).response;
        if (typeof response?.data?.message === 'string' && response.data.message.trim()) {
            return response.data.message;
        }
    }
    return fallback;
};

export const SupplierList = () => {
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);

    const fetchSuppliers = useCallback(async () => {
        try {
            const data = await suppliersService.findAll();
            setSuppliers(data || []);
            setError(false);
        } catch (err) {
            console.error('Failed to fetch suppliers', err);
            setError(true);
            toast.error('Tedarikçiler yüklenirken bir hata oluştu');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchSuppliers();
    }, [fetchSuppliers]);

    const handleAdd = () => {
        setEditingSupplier(null);
        setIsModalOpen(true);
    };

    const handleEdit = (supplier: Supplier) => {
        setEditingSupplier(supplier);
        setIsModalOpen(true);
    };

    const handleDelete = async (id: string) => {
        const { isConfirmed } = await showDeleteConfirm(
            'Tedarikçiyi Sil',
            'Bu tedarikçiyi kalıcı olarak silmek istediğinizden emin misiniz?',
        );
        if (!isConfirmed) return;

        try {
            await suppliersService.remove(id);
            toast.success('Tedarikçi başarıyla silindi');
            await fetchSuppliers();
        } catch (err: unknown) {
            console.error('Failed to delete supplier', err);
            toast.error(getErrorMessage(err, 'Tedarikçi silinirken bir hata oluştu'));
        }
    };

    const handleSave = async (data: CreateSupplierDto | UpdateSupplierDto) => {
        if (editingSupplier) {
            await suppliersService.update(editingSupplier.id, data);
        } else {
            await suppliersService.create(data as CreateSupplierDto);
        }
        await fetchSuppliers();
    };

    const columns: ColumnDef<Supplier>[] = [
        {
            accessorKey: 'name',
            header: 'Firma Adı',
            cell: ({ row }) => (
                <div className="min-w-0">
                    <p className="font-semibold text-zinc-900 truncate">{row.original.name}</p>
                    {row.original.taxOffice && (
                        <p className="text-xs text-zinc-500 truncate mt-0.5">
                            {row.original.taxOffice}
                            {row.original.taxNumber ? ` · ${row.original.taxNumber}` : ''}
                        </p>
                    )}
                </div>
            ),
        },
        {
            accessorKey: 'contactName',
            header: 'Yetkili',
            meta: { hideBelow: 'md' },
            cell: ({ row }) => (
                <span className="text-zinc-700">{row.original.contactName || '—'}</span>
            ),
        },
        {
            accessorKey: 'email',
            header: 'İletişim',
            meta: { hideBelow: 'lg' },
            cell: ({ row }) => (
                <div className="space-y-0.5">
                    <div className="text-zinc-700 text-sm">{row.original.email || '—'}</div>
                    <div className="text-zinc-500 text-xs">{row.original.phone || '—'}</div>
                </div>
            ),
        },
        {
            accessorKey: 'isActive',
            header: 'Durum',
            cell: ({ row }) => (
                <Badge variant={row.original.isActive ? 'success' : 'error'} dot>
                    {row.original.isActive ? 'Aktif' : 'Pasif'}
                </Badge>
            ),
        },
        {
            id: 'actions',
            header: () => <span className="sr-only">İşlemler</span>,
            cell: ({ row }) => (
                <div className="flex justify-end gap-1">
                    <button
                        type="button"
                        aria-label={`${row.original.name} tedarikçisini düzenle`}
                        title="Düzenle"
                        onClick={() => handleEdit(row.original)}
                        className="min-h-11 min-w-11 inline-flex items-center justify-center text-zinc-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-zinc-900/40"
                    >
                        <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                        type="button"
                        aria-label={`${row.original.name} tedarikçisini sil`}
                        title="Sil"
                        onClick={() => handleDelete(row.original.id)}
                        className="min-h-11 min-w-11 inline-flex items-center justify-center text-zinc-500 hover:text-red-600 hover:bg-red-50 rounded-lg motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-zinc-900/40"
                    >
                        <Trash2 className="w-4 h-4" />
                    </button>
                </div>
            ),
        },
    ];

    return (
        <div className="p-4 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 className="text-base sm:text-lg font-bold text-zinc-900">Tedarikçi Listesi</h2>
                    <p className="text-xs text-zinc-500 mt-0.5">
                        Toplam {suppliers.length} kayıtlı tedarikçi
                    </p>
                </div>
                <Button
                    onClick={handleAdd}
                    icon={<Plus className="w-4 h-4" />}
                    className="w-full sm:w-auto font-semibold shadow-sm"
                >
                    Yeni Tedarikçi
                </Button>
            </div>

            {loading ? (
                <div className="py-16 flex flex-col items-center justify-center gap-3 text-zinc-500">
                    <Loader2 className="w-7 h-7 animate-spin text-zinc-900" />
                    <span className="text-sm font-medium">Tedarikçiler yükleniyor...</span>
                </div>
            ) : error && suppliers.length === 0 ? (
                <div className="py-14 px-4 flex flex-col items-center justify-center text-center gap-3 bg-zinc-50 rounded-2xl border border-zinc-200/80">
                    <AlertCircle className="w-8 h-8 text-red-500" />
                    <div>
                        <p className="text-sm font-semibold text-zinc-800">Tedarikçiler yüklenemedi</p>
                        <p className="text-xs text-zinc-500 mt-1">Bağlantınızı kontrol edip tekrar deneyin.</p>
                    </div>
                    <Button variant="secondary" size="sm" icon={<RefreshCw className="w-4 h-4" />} onClick={fetchSuppliers}>
                        Tekrar Dene
                    </Button>
                </div>
            ) : suppliers.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 px-4 text-center bg-zinc-50 rounded-2xl border border-zinc-200/80 gap-3">
                    <Building className="w-11 h-11 text-zinc-300" />
                    <div>
                        <p className="text-sm font-semibold text-zinc-700">Tedarikçi bulunamadı</p>
                        <p className="text-xs text-zinc-500 mt-1">Sisteme yeni bir tedarikçi ekleyerek başlayın.</p>
                    </div>
                    <Button onClick={handleAdd} size="sm" icon={<Plus className="w-4 h-4" />} className="mt-1">
                        İlk Tedarikçiyi Ekle
                    </Button>
                </div>
            ) : (
                <DataGrid
                    columns={columns}
                    data={suppliers}
                    searchKey="name"
                    renderMobileCard={(supplier) => (
                        <div className="space-y-3">
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <p className="font-semibold text-sm text-zinc-900 truncate">{supplier.name}</p>
                                    {supplier.contactName && (
                                        <p className="text-xs text-zinc-500 mt-0.5 inline-flex items-center gap-1.5 truncate max-w-full">
                                            <UserIcon className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                                            <span className="truncate">{supplier.contactName}</span>
                                        </p>
                                    )}
                                </div>
                                <Badge variant={supplier.isActive ? 'success' : 'error'} dot className="shrink-0">
                                    {supplier.isActive ? 'Aktif' : 'Pasif'}
                                </Badge>
                            </div>

                            {(supplier.email || supplier.phone) && (
                                <div className="space-y-1 text-xs text-zinc-600">
                                    {supplier.email && (
                                        <p className="inline-flex items-center gap-1.5 max-w-full truncate">
                                            <Mail className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                                            <span className="truncate">{supplier.email}</span>
                                        </p>
                                    )}
                                    {supplier.phone && (
                                        <p className="flex items-center gap-1.5">
                                            <Phone className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                                            <span>{supplier.phone}</span>
                                        </p>
                                    )}
                                </div>
                            )}

                            <div className="flex items-center justify-end gap-1 pt-2 border-t border-zinc-100">
                                <button
                                    type="button"
                                    aria-label={`${supplier.name} tedarikçisini düzenle`}
                                    onClick={() => handleEdit(supplier)}
                                    className="min-h-11 px-3 inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-700 hover:text-blue-600 hover:bg-blue-50 rounded-lg motion-safe:transition-colors"
                                >
                                    <Edit2 className="w-4 h-4" />
                                    Düzenle
                                </button>
                                <button
                                    type="button"
                                    aria-label={`${supplier.name} tedarikçisini sil`}
                                    onClick={() => handleDelete(supplier.id)}
                                    className="min-h-11 px-3 inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-700 hover:text-red-600 hover:bg-red-50 rounded-lg motion-safe:transition-colors"
                                >
                                    <Trash2 className="w-4 h-4" />
                                    Sil
                                </button>
                            </div>
                        </div>
                    )}
                />
            )}

            <SupplierModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onSave={handleSave}
                supplier={editingSupplier}
            />
        </div>
    );
};
