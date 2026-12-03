import { useEffect, useMemo, useState } from 'react';
import { showDeleteConfirm } from '@/utils/swal';
import { PageHeader } from '@/components/shared/PageHeader';
import { Button } from '@/components/ui/Button';
import { AlertCircle, Loader2, Plus, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import {
    priceListsService,
    type CreatePriceListDto,
    type PriceList,
    type PriceListMetadata,
    type PriceListScopeType,
} from '../services/price-lists.service';
import {
    buildPriceListPayload,
    emptyPriceListForm,
    sortByPriority,
    toDateTimeInputValue,
} from './priceList.constants';
import { PriceListEditorModal } from './PriceListEditorModal';
import { PriceListList } from './PriceListList';
import { PriceListSummaryCards } from './PriceListSummaryCards';

export const PriceListManager = () => {
    const [priceLists, setPriceLists] = useState<PriceList[]>([]);
    const [metadata, setMetadata] = useState<PriceListMetadata>({
        customerGroups: [],
        categories: [],
        products: [],
    });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [showForm, setShowForm] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [formData, setFormData] = useState<CreatePriceListDto>(emptyPriceListForm);

    useEffect(() => {
        let cancelled = false;

        const fetchInitial = async () => {
            try {
                const [lists, meta] = await Promise.all([
                    priceListsService.getAll(),
                    priceListsService.getMetadata(),
                ]);
                if (!cancelled) {
                    setPriceLists(lists);
                    setMetadata(meta);
                    setError(null);
                }
            } catch {
                if (!cancelled) {
                    setError('Fiyat listesi verileri yüklenemedi.');
                    toast.error('Fiyat listesi verileri yüklenemedi');
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        void fetchInitial();
        return () => {
            cancelled = true;
        };
    }, []);

    const handleRetry = async () => {
        setLoading(true);
        setError(null);
        try {
            const [lists, meta] = await Promise.all([
                priceListsService.getAll(),
                priceListsService.getMetadata(),
            ]);
            setPriceLists(lists);
            setMetadata(meta);
        } catch {
            setError('Fiyat listesi verileri yüklenemedi.');
            toast.error('Fiyat listesi verileri yüklenemedi');
        } finally {
            setLoading(false);
        }
    };

    const nextPriority = useMemo(() => {
        if (priceLists.length === 0) {
            return 1;
        }
        return Math.max(...priceLists.map((priceList) => priceList.priority)) + 1;
    }, [priceLists]);

    const resetForm = () => {
        setEditingId(null);
        setFormData({
            ...emptyPriceListForm,
            priority: nextPriority,
        });
        setShowForm(false);
    };

    const openCreateForm = () => {
        setEditingId(null);
        setFormData({
            ...emptyPriceListForm,
            priority: nextPriority,
        });
        setShowForm(true);
    };

    const openEditForm = (priceList: PriceList) => {
        setEditingId(priceList.id);
        setFormData({
            name: priceList.name,
            description: priceList.description ?? '',
            customerGroupId: priceList.customerGroupId ?? '',
            scopeType: priceList.scopeType,
            categoryId: priceList.categoryId ?? '',
            productId: priceList.productId ?? '',
            adjustmentType: priceList.adjustmentType,
            amount: priceList.amount,
            priority: priceList.priority,
            isActive: priceList.isActive,
            startsAt: priceList.startsAt ? toDateTimeInputValue(priceList.startsAt) : '',
            endsAt: priceList.endsAt ? toDateTimeInputValue(priceList.endsAt) : '',
        });
        setShowForm(true);
    };

    const handleScopeChange = (scopeType: PriceListScopeType) => {
        setFormData((current) => ({
            ...current,
            scopeType,
            categoryId: '',
            productId: '',
        }));
    };

    const handleSave = async () => {
        const { payload, error: validationError } = buildPriceListPayload(formData);
        if (!payload) {
            if (validationError) toast.error(validationError);
            return;
        }

        try {
            setSaving(true);

            if (editingId) {
                const updated = await priceListsService.update(editingId, payload);
                setPriceLists((current) =>
                    sortByPriority(
                        current.map((priceList) => (priceList.id === editingId ? updated : priceList)),
                    ),
                );
                toast.success('Fiyat listesi güncellendi');
            } else {
                const created = await priceListsService.create(payload);
                setPriceLists((current) => sortByPriority([...current, created]));
                toast.success('Fiyat listesi eklendi');
            }

            resetForm();
        } catch {
            toast.error('Fiyat listesi kaydedilemedi');
        } finally {
            setSaving(false);
        }
    };

    const handleToggleActive = async (priceList: PriceList) => {
        try {
            const updated = await priceListsService.update(priceList.id, {
                isActive: !priceList.isActive,
            });
            setPriceLists((current) =>
                current.map((item) => (item.id === priceList.id ? updated : item)),
            );
            toast.success('Durum güncellendi');
        } catch {
            toast.error('Durum güncellenemedi');
        }
    };

    const handleDelete = async (id: string) => {
        const result = await showDeleteConfirm(
            'Fiyat Listesini Sil?',
            'Bu fiyat listesi kalıcı olarak silinecektir.',
        );
        if (result.isConfirmed) {
            try {
                await priceListsService.delete(id);
                setPriceLists((current) => current.filter((priceList) => priceList.id !== id));
                toast.success('Fiyat listesi silindi');
            } catch {
                toast.error('Fiyat listesi silinemedi');
            }
        }
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-64 gap-3">
                <Loader2 className="w-8 h-8 animate-spin text-zinc-900" />
                <p className="text-sm font-medium text-zinc-500">Fiyat listeleri yükleniyor...</p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="space-y-6">
                <PageHeader
                    title="Fiyat Listeleri"
                    subtitle="Müşteri segmentlerine özel fiyat ve indirim listeleri."
                />
                <div className="rounded-2xl border border-red-200 bg-red-50/60 p-8 text-center">
                    <AlertCircle className="mx-auto h-8 w-8 text-red-500 mb-3" />
                    <p className="text-sm font-semibold text-red-700">{error}</p>
                    <Button
                        variant="secondary"
                        className="mt-4"
                        icon={<RefreshCw className="h-4 w-4" />}
                        onClick={() => void handleRetry()}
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
                title="Fiyat Listeleri"
                subtitle="Müşteri segmentlerine özel fiyat ve indirim listeleri."
                actions={
                    <Button icon={<Plus className="w-4 h-4" />} onClick={openCreateForm}>
                        Yeni Liste
                    </Button>
                }
            />

            <PriceListSummaryCards priceLists={priceLists} />

            <PriceListList
                priceLists={priceLists}
                onCreateClick={openCreateForm}
                onToggleActive={(list) => void handleToggleActive(list)}
                onEdit={openEditForm}
                onDelete={(id) => void handleDelete(id)}
            />

            <PriceListEditorModal
                isOpen={showForm}
                isEditing={Boolean(editingId)}
                saving={saving}
                formData={formData}
                metadata={metadata}
                onClose={resetForm}
                onChange={setFormData}
                onScopeChange={handleScopeChange}
                onSave={() => void handleSave()}
            />
        </div>
    );
};
