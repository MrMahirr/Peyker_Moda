import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { showDeleteConfirm } from '@/utils/swal';
import { AlertCircle, HelpCircle, Loader2, Pencil, Plus, RefreshCw, Trash } from 'lucide-react';
import { toast } from 'sonner';
import { cmsService, type CreateFaqItemDto } from '../services/cms.service';
import type { FaqItem } from '../types';
import { FaqModal } from './FaqModal';

const emptyForm: CreateFaqItemDto = {
    question: '',
    answer: '',
    category: 'Genel',
    order: 1,
    isActive: true,
};

export const FaqManager = () => {
    const [faqs, setFaqs] = useState<FaqItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [isOpen, setIsOpen] = useState(false);
    const [editingFaq, setEditingFaq] = useState<FaqItem | null>(null);
    const [formData, setFormData] = useState<CreateFaqItemDto>(emptyForm);

    useEffect(() => {
        let cancelled = false;

        const fetchInitial = async () => {
            try {
                const data = await cmsService.getFaqs();
                if (!cancelled) {
                    setFaqs(data);
                    setError(null);
                }
            } catch {
                if (!cancelled) {
                    setError('S.S.S. verileri yüklenemedi.');
                    toast.error('S.S.S. verileri yüklenemedi');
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
            setFaqs(await cmsService.getFaqs());
        } catch {
            setError('S.S.S. verileri yüklenemedi.');
            toast.error('S.S.S. verileri yüklenemedi');
        } finally {
            setLoading(false);
        }
    };

    const getNextOrder = () => {
        if (faqs.length === 0) {
            return 1;
        }
        return Math.max(...faqs.map((faq) => faq.order)) + 1;
    };

    const openCreate = () => {
        setEditingFaq(null);
        setFormData({
            ...emptyForm,
            order: getNextOrder(),
        });
        setIsOpen(true);
    };

    const openEdit = (faq: FaqItem) => {
        setEditingFaq(faq);
        setFormData({
            question: faq.question,
            answer: faq.answer,
            category: faq.category,
            order: faq.order,
            isActive: faq.isActive,
        });
        setIsOpen(true);
    };

    const closeModal = () => {
        setIsOpen(false);
        setEditingFaq(null);
        setFormData(emptyForm);
    };

    const handleSave = async () => {
        if (!formData.question?.trim() || !formData.answer?.trim()) {
            toast.error('Soru ve cevap zorunludur');
            return;
        }

        try {
            setSaving(true);
            const payload = {
                question: formData.question.trim(),
                answer: formData.answer.trim(),
                category: formData.category?.trim() || 'Genel',
                order: Number(formData.order) || 1,
                isActive: formData.isActive,
            };

            if (editingFaq) {
                const updated = await cmsService.updateFaq(editingFaq.id, payload);
                setFaqs((current) =>
                    current
                        .map((faq) => (faq.id === updated.id ? updated : faq))
                        .sort((left, right) => left.order - right.order),
                );
                toast.success('S.S.S. kaydı güncellendi');
            } else {
                const created = await cmsService.createFaq(payload);
                setFaqs((current) =>
                    [...current, created].sort((left, right) => left.order - right.order),
                );
                toast.success('S.S.S. kaydı eklendi');
            }

            closeModal();
        } catch {
            toast.error('S.S.S. kaydı kaydedilemedi');
        } finally {
            setSaving(false);
        }
    };

    const handleToggleActive = async (faq: FaqItem) => {
        try {
            const updated = await cmsService.updateFaq(faq.id, {
                isActive: !faq.isActive,
            });
            setFaqs((current) =>
                current.map((item) => (item.id === updated.id ? updated : item)),
            );
            toast.success('Durum güncellendi');
        } catch {
            toast.error('Durum güncellenemedi');
        }
    };

    const handleDelete = async (id: string) => {
        const result = await showDeleteConfirm(
            'S.S.S. Kaydını Sil?',
            'Bu soru-cevap kaydı kalıcı olarak silinecektir.',
        );
        if (!result.isConfirmed) return;

        try {
            await cmsService.deleteFaq(id);
            setFaqs((current) => current.filter((faq) => faq.id !== id));
            toast.success('S.S.S. kaydı silindi');
        } catch {
            toast.error('S.S.S. kaydı silinemedi');
        }
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-64 gap-3 p-4">
                <Loader2 className="w-7 h-7 animate-spin text-zinc-900" />
                <p className="text-sm text-zinc-500">Sıkça sorulan sorular yükleniyor...</p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="p-4 sm:p-6">
                <div className="rounded-xl border border-red-200 bg-red-50/60 p-8 text-center">
                    <AlertCircle className="mx-auto h-7 w-7 text-red-500 mb-2" />
                    <p className="text-sm font-semibold text-red-700">{error}</p>
                    <Button
                        variant="secondary"
                        size="sm"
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
        <div className="p-4 sm:p-6 space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h2 className="text-base sm:text-lg font-bold text-zinc-900">
                        Sıkça Sorulan Sorular
                    </h2>
                    <p className="text-xs sm:text-sm text-zinc-500 mt-0.5">
                        Müşterilerinizin en çok merak ettiği soruları ve yanıtları düzenleyin.
                    </p>
                </div>
                <Button
                    icon={<Plus className="w-4 h-4" />}
                    className="w-full sm:w-auto font-semibold"
                    onClick={openCreate}
                >
                    Yeni Soru Ekle
                </Button>
            </div>

            {faqs.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 px-4 text-center bg-zinc-50 rounded-2xl border border-zinc-200/80">
                    <HelpCircle className="w-10 h-10 text-zinc-300 mb-3" />
                    <p className="text-sm font-semibold text-zinc-700">
                        Henüz S.S.S. kaydı bulunmuyor
                    </p>
                </div>
            ) : (
                <div className="space-y-3">
                    {faqs.map((faq) => (
                        <article
                            key={faq.id}
                            className="rounded-2xl border border-zinc-200/80 bg-white p-4 sm:p-5 shadow-sm hover:border-zinc-300 motion-safe:transition-colors"
                        >
                            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                                <div className="space-y-2 min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <h3 className="font-semibold text-zinc-900 break-words">
                                            {faq.question}
                                        </h3>
                                        <Badge variant={faq.isActive ? 'success' : 'neutral'} dot>
                                            {faq.isActive ? 'Aktif' : 'Pasif'}
                                        </Badge>
                                        <Badge variant="info">{faq.category}</Badge>
                                    </div>
                                    <p className="text-sm text-zinc-500 break-words leading-relaxed">
                                        {faq.answer}
                                    </p>
                                    <div className="text-xs text-zinc-400">Sıra: {faq.order}</div>
                                </div>

                                <div className="flex items-center justify-end gap-1.5 pt-3 border-t border-zinc-100 sm:pt-0 sm:border-t-0 shrink-0">
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        className="min-h-11 px-3 text-xs"
                                        onClick={() => void handleToggleActive(faq)}
                                    >
                                        {faq.isActive ? 'Pasifleştir' : 'Aktifleştir'}
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-11 w-11 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100"
                                        onClick={() => openEdit(faq)}
                                        aria-label={`${faq.question} sorusunu düzenle`}
                                        title="Düzenle"
                                    >
                                        <Pencil className="h-4 w-4" />
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-11 w-11 text-zinc-400 hover:text-red-600 hover:bg-red-50"
                                        onClick={() => void handleDelete(faq.id)}
                                        aria-label={`${faq.question} sorusunu sil`}
                                        title="Sil"
                                    >
                                        <Trash className="h-4 w-4" />
                                    </Button>
                                </div>
                            </div>
                        </article>
                    ))}
                </div>
            )}

            <FaqModal
                isOpen={isOpen}
                isEditing={Boolean(editingFaq)}
                saving={saving}
                formData={formData}
                onClose={closeModal}
                onChange={setFormData}
                onSave={() => void handleSave()}
            />
        </div>
    );
};
