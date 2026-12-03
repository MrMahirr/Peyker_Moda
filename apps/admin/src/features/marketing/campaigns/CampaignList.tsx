import { useCallback, useEffect, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { DataGrid } from '@/components/shared/DataGrid';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { showDeleteConfirm } from '@/utils/swal';
import {
    AlertCircle,
    Loader2,
    Pencil,
    Plus,
    RefreshCw,
    ToggleLeft,
    ToggleRight,
    Trash,
} from 'lucide-react';
import { toast } from 'sonner';
import { campaignsService, type Campaign } from '../services/campaigns.service';
import {
    formatCampaignDate,
    formatDiscountValue,
    getDiscountTypeMeta,
} from './campaign.helpers';
import { CampaignModal } from './CampaignForm';
import { CampaignMobileCard } from './CampaignMobileCard';

export const CampaignList = () => {
    const [campaigns, setCampaigns] = useState<Campaign[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingCampaign, setEditingCampaign] = useState<Campaign | null>(null);

    const fetchCampaigns = useCallback(async () => {
        try {
            const data = await campaignsService.getAllCampaigns();
            setCampaigns(data || []);
            setError(null);
        } catch (err) {
            console.error('Campaigns fetch error:', err);
            setError('Kampanyalar yüklenemedi.');
            toast.error('Kampanyalar yüklenemedi', { className: 'font-medium' });
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        let cancelled = false;

        const loadInitial = async () => {
            try {
                const data = await campaignsService.getAllCampaigns();
                if (!cancelled) {
                    setCampaigns(data || []);
                    setError(null);
                }
            } catch (err) {
                console.error('Campaigns fetch error:', err);
                if (!cancelled) {
                    setError('Kampanyalar yüklenemedi.');
                    toast.error('Kampanyalar yüklenemedi', { className: 'font-medium' });
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        void loadInitial();
        return () => {
            cancelled = true;
        };
    }, []);

    const handleOpenCreate = () => {
        setEditingCampaign(null);
        setIsModalOpen(true);
    };

    const handleOpenEdit = (campaign: Campaign) => {
        setEditingCampaign(campaign);
        setIsModalOpen(true);
    };

    const handleCloseModal = () => {
        setIsModalOpen(false);
        setEditingCampaign(null);
    };

    const handleRetry = () => {
        setLoading(true);
        setError(null);
        void fetchCampaigns();
    };

    const handleDelete = async (id: string) => {
        const result = await showDeleteConfirm('Kampanyayı Sil?', 'Bu işlem geri alınamaz!');
        if (result.isConfirmed) {
            try {
                await campaignsService.deleteCampaign(id);
                toast.success('Kampanya silindi', { className: 'font-medium' });
                void fetchCampaigns();
            } catch (err) {
                console.error('Delete error:', err);
                toast.error('Kampanya silinemedi', { className: 'font-medium' });
            }
        }
    };

    const handleToggleStatus = async (campaign: Campaign) => {
        try {
            await campaignsService.updateCampaign(campaign.id, { isActive: !campaign.isActive });
            toast.success(
                campaign.isActive ? 'Kampanya durduruldu.' : 'Kampanya aktifleştirildi.',
                { className: 'font-medium py-3 px-4 shadow-xl' },
            );
            void fetchCampaigns();
        } catch (err) {
            console.error('Toggle error:', err);
            toast.error('Durum değiştirilemedi', { className: 'font-medium' });
        }
    };

    const columns: ColumnDef<Campaign>[] = [
        {
            accessorKey: 'name',
            header: 'Kampanya Detayı',
            cell: ({ row }) => (
                <div className="flex flex-col py-1 min-w-0">
                    <div className="font-semibold text-sm text-zinc-900">{row.original.name}</div>
                    {row.original.code && (
                        <div className="mt-1">
                            <span className="text-[11px] font-mono font-bold tracking-widest bg-zinc-100 text-zinc-600 px-2 py-0.5 rounded border border-zinc-200/80">
                                {row.original.code}
                            </span>
                        </div>
                    )}
                </div>
            ),
        },
        {
            accessorKey: 'discountType',
            header: 'Tür',
            meta: { hideBelow: 'md' },
            cell: ({ row }) => {
                const meta = getDiscountTypeMeta(row.original.discountType);
                return <Badge variant={meta.variant}>{meta.label}</Badge>;
            },
        },
        {
            accessorKey: 'discountValue',
            header: 'Değer',
            cell: ({ row }) => (
                <span className="font-bold text-sm font-mono text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-md">
                    {formatDiscountValue(row.original)}
                </span>
            ),
        },
        {
            accessorKey: 'isActive',
            header: 'Durum',
            cell: ({ row }) => (
                <Badge
                    variant={row.original.isActive ? 'success' : 'error'}
                    dot
                    className={row.original.isActive ? '' : 'opacity-75'}
                >
                    {row.original.isActive ? 'Aktif' : 'Pasif'}
                </Badge>
            ),
        },
        {
            accessorKey: 'startDate',
            header: 'Tarih Aralığı',
            meta: { hideBelow: 'lg' },
            cell: ({ row }) => (
                <div className="flex flex-col text-xs font-medium text-zinc-500 gap-0.5">
                    <span>{formatCampaignDate(row.original.startDate)}</span>
                    <span className="text-zinc-400">
                        – {formatCampaignDate(row.original.endDate)}
                    </span>
                </div>
            ),
        },
        {
            accessorKey: 'usageCount',
            header: 'Kullanım',
            meta: { hideBelow: 'lg' },
            cell: ({ row }) => (
                <span className="font-semibold text-xs text-zinc-700">
                    {row.original.usageCount}{' '}
                    <span className="text-zinc-400 font-normal">
                        / {row.original.maxUsage || 'Sınırsız'}
                    </span>
                </span>
            ),
        },
        {
            id: 'actions',
            header: '',
            cell: ({ row }) => (
                <div className="flex justify-end gap-1">
                    <Button
                        variant="ghost"
                        size="icon"
                        className="h-11 w-11 text-zinc-500 hover:text-indigo-600 hover:bg-indigo-50"
                        onClick={() => handleOpenEdit(row.original)}
                        aria-label={`${row.original.name} kampanyasını düzenle`}
                        title="Düzenle"
                    >
                        <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                        variant="ghost"
                        size="icon"
                        className={`h-11 w-11 ${
                            row.original.isActive
                                ? 'text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700'
                                : 'text-zinc-400 hover:text-emerald-600 hover:bg-emerald-50'
                        }`}
                        onClick={() => void handleToggleStatus(row.original)}
                        aria-label={
                            row.original.isActive
                                ? `${row.original.name} kampanyasını durdur`
                                : `${row.original.name} kampanyasını başlat`
                        }
                        title={row.original.isActive ? 'Durdur' : 'Başlat'}
                    >
                        {row.original.isActive ? (
                            <ToggleRight className="h-5 w-5" />
                        ) : (
                            <ToggleLeft className="h-5 w-5" />
                        )}
                    </Button>
                    <Button
                        variant="ghost"
                        size="icon"
                        className="h-11 w-11 text-zinc-400 hover:text-red-600 hover:bg-red-50"
                        onClick={() => void handleDelete(row.original.id)}
                        aria-label={`${row.original.name} kampanyasını sil`}
                        title="Sil"
                    >
                        <Trash className="h-4 w-4" />
                    </Button>
                </div>
            ),
        },
    ];

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-64 gap-3">
                <Loader2 className="w-8 h-8 animate-spin text-zinc-900" />
                <p className="text-sm font-medium text-zinc-500">Kampanyalar yükleniyor...</p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="space-y-6">
                <PageHeader
                    title="Pazarlama Kampanyaları"
                    subtitle="İndirimleri, fırsatları ve kupon kodlarını yönetin."
                />
                <div className="rounded-2xl border border-red-200 bg-red-50/60 p-8 text-center">
                    <AlertCircle className="mx-auto h-8 w-8 text-red-500 mb-3" />
                    <p className="text-sm font-semibold text-red-700">{error}</p>
                    <Button
                        variant="secondary"
                        className="mt-4"
                        icon={<RefreshCw className="h-4 w-4" />}
                        onClick={handleRetry}
                    >
                        Tekrar Dene
                    </Button>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <PageHeader
                title="Pazarlama Kampanyaları"
                subtitle="İndirimleri, fırsatları ve kupon kodlarını yönetin."
                actions={
                    <Button
                        onClick={handleOpenCreate}
                        variant="primary"
                        icon={<Plus className="w-4 h-4" />}
                    >
                        Yeni Kampanya
                    </Button>
                }
            />

            <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-sm p-4 sm:p-6">
                <DataGrid
                    columns={columns}
                    data={campaigns}
                    searchKey="name"
                    renderMobileCard={(campaign) => (
                        <CampaignMobileCard
                            campaign={campaign}
                            onEdit={handleOpenEdit}
                            onToggleStatus={(item) => void handleToggleStatus(item)}
                            onDelete={(id) => void handleDelete(id)}
                        />
                    )}
                />
            </div>

            <CampaignModal
                isOpen={isModalOpen}
                campaign={editingCampaign}
                onClose={handleCloseModal}
                onSuccess={() => void fetchCampaigns()}
            />
        </div>
    );
};
