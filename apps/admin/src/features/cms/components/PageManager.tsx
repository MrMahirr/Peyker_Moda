import { formatDateTime } from '@/utils/date';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { showDeleteConfirm } from '@/utils/swal';
import { AlertCircle, FileText, Loader2, Pencil, Plus, RefreshCw, Trash } from 'lucide-react';
import { toast } from 'sonner';
import { cmsService, type CreateCustomPageDto } from '../services/cms.service';
import type { CustomPage } from '../types';
import { CustomPageModal } from './CustomPageModal';

const emptyForm: CreateCustomPageDto = {
    title: '',
    slug: '',
    content: '',
    isPublished: false,
    isSystem: false,
};

export const PageManager = () => {
    const [pages, setPages] = useState<CustomPage[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [isOpen, setIsOpen] = useState(false);
    const [editingPage, setEditingPage] = useState<CustomPage | null>(null);
    const [formData, setFormData] = useState<CreateCustomPageDto>(emptyForm);

    useEffect(() => {
        let cancelled = false;

        const fetchInitial = async () => {
            try {
                const data = await cmsService.getPages();
                if (!cancelled) {
                    setPages(data);
                    setError(null);
                }
            } catch {
                if (!cancelled) {
                    setError('Sayfa verileri yüklenemedi.');
                    toast.error('Sayfa verileri yüklenemedi');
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
            setPages(await cmsService.getPages());
        } catch {
            setError('Sayfa verileri yüklenemedi.');
            toast.error('Sayfa verileri yüklenemedi');
        } finally {
            setLoading(false);
        }
    };

    const openCreate = () => {
        setEditingPage(null);
        setFormData(emptyForm);
        setIsOpen(true);
    };

    const openEdit = (page: CustomPage) => {
        setEditingPage(page);
        setFormData({
            title: page.title,
            slug: page.slug,
            content: page.content,
            isPublished: page.isPublished,
            isSystem: page.isSystem,
        });
        setIsOpen(true);
    };

    const closeModal = () => {
        setIsOpen(false);
        setEditingPage(null);
        setFormData(emptyForm);
    };

    const handleSave = async () => {
        if (!formData.title.trim() || !formData.content.trim()) {
            toast.error('Başlık ve içerik zorunludur');
            return;
        }

        try {
            setSaving(true);
            const payload = {
                title: formData.title.trim(),
                slug: formData.slug?.trim() || undefined,
                content: formData.content.trim(),
                isPublished: formData.isPublished,
                isSystem: formData.isSystem,
            };

            if (editingPage) {
                const updated = await cmsService.updatePage(editingPage.id, payload);
                setPages((current) =>
                    current.map((page) => (page.id === updated.id ? updated : page)),
                );
                toast.success('Sayfa güncellendi');
            } else {
                const created = await cmsService.createPage(payload);
                setPages((current) =>
                    [...current, created].sort((left, right) =>
                        left.title.localeCompare(right.title, 'tr'),
                    ),
                );
                toast.success('Sayfa eklendi');
            }

            closeModal();
        } catch {
            toast.error('Sayfa kaydedilemedi');
        } finally {
            setSaving(false);
        }
    };

    const handleTogglePublish = async (page: CustomPage) => {
        try {
            const updated = await cmsService.updatePage(page.id, {
                isPublished: !page.isPublished,
            });
            setPages((current) =>
                current.map((item) => (item.id === updated.id ? updated : item)),
            );
            toast.success('Yayın durumu güncellendi');
        } catch {
            toast.error('Yayın durumu güncellenemedi');
        }
    };

    const handleDelete = async (page: CustomPage) => {
        if (page.isSystem) return;
        const result = await showDeleteConfirm(
            'Sayfayı Sil?',
            `"${page.title}" sayfası kalıcı olarak silinecektir.`,
        );
        if (!result.isConfirmed) return;

        try {
            await cmsService.deletePage(page.id);
            setPages((current) => current.filter((item) => item.id !== page.id));
            toast.success('Sayfa silindi');
        } catch {
            toast.error(page.isSystem ? 'Sistem sayfası silinemez' : 'Sayfa silinemedi');
        }
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-64 gap-3 p-4">
                <Loader2 className="w-7 h-7 animate-spin text-zinc-900" />
                <p className="text-sm text-zinc-500">Sabit sayfalar yükleniyor...</p>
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
                    <h2 className="text-base sm:text-lg font-bold text-zinc-900">Sabit Sayfalar</h2>
                    <p className="text-xs sm:text-sm text-zinc-500 mt-0.5">
                        Hakkımızda, KVKK, iade koşulları gibi kurumsal sayfaları yönetin.
                    </p>
                </div>
                <Button
                    icon={<Plus className="w-4 h-4" />}
                    className="w-full sm:w-auto font-semibold"
                    onClick={openCreate}
                >
                    Yeni Sayfa Ekle
                </Button>
            </div>

            {pages.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 px-4 text-center bg-zinc-50 rounded-2xl border border-zinc-200/80">
                    <FileText className="w-10 h-10 text-zinc-300 mb-3" />
                    <p className="text-sm font-semibold text-zinc-700">
                        Henüz sabit sayfa kaydı bulunmuyor
                    </p>
                </div>
            ) : (
                <div className="space-y-3">
                    {pages.map((page) => (
                        <article
                            key={page.id}
                            className="rounded-2xl border border-zinc-200/80 bg-white p-4 sm:p-5 shadow-sm hover:border-zinc-300 motion-safe:transition-colors"
                        >
                            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                                <div className="space-y-2 min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <h3 className="font-semibold text-zinc-900 break-words">
                                            {page.title}
                                        </h3>
                                        <Badge
                                            variant={page.isPublished ? 'success' : 'neutral'}
                                            dot
                                        >
                                            {page.isPublished ? 'Yayında' : 'Taslak'}
                                        </Badge>
                                        {page.isSystem ? (
                                            <Badge variant="warning">Sistem</Badge>
                                        ) : null}
                                    </div>
                                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-zinc-400">
                                        <span className="break-all">Slug: {page.slug}</span>
                                        <span>
                                            {formatDateTime(page.updatedAt)}
                                        </span>
                                    </div>
                                </div>

                                <div className="flex items-center justify-end gap-1.5 pt-3 border-t border-zinc-100 sm:pt-0 sm:border-t-0 shrink-0">
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        className="min-h-11 px-3 text-xs"
                                        onClick={() => void handleTogglePublish(page)}
                                    >
                                        {page.isPublished ? 'Taslağa Al' : 'Yayınla'}
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-11 w-11 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100"
                                        onClick={() => openEdit(page)}
                                        aria-label={`${page.title} sayfasını düzenle`}
                                        title="Düzenle"
                                    >
                                        <Pencil className="h-4 w-4" />
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-11 w-11 text-zinc-400 hover:text-red-600 hover:bg-red-50"
                                        onClick={() => void handleDelete(page)}
                                        disabled={page.isSystem}
                                        aria-label={`${page.title} sayfasını sil`}
                                        title={page.isSystem ? 'Sistem sayfası silinemez' : 'Sil'}
                                    >
                                        <Trash className="h-4 w-4" />
                                    </Button>
                                </div>
                            </div>
                        </article>
                    ))}
                </div>
            )}

            <CustomPageModal
                isOpen={isOpen}
                isEditing={Boolean(editingPage)}
                isSystemLocked={Boolean(editingPage?.isSystem)}
                saving={saving}
                formData={formData}
                onClose={closeModal}
                onChange={setFormData}
                onSave={() => void handleSave()}
            />
        </div>
    );
};
