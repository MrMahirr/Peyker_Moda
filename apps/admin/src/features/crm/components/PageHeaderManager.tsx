import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { CmsImagePicker } from '@/features/cms/components/CmsImagePicker';
import { AlertCircle, Loader2, RefreshCw, Save } from 'lucide-react';
import { usePageHeaders } from '../hooks/usePageHeaders';
import type { PageHeader, PageSlug } from '../types/content.types';

const PAGE_SLUGS: { slug: PageSlug; label: string; desc: string }[] = [
    {
        slug: 'cok-satanlar',
        label: 'Çok Satanlar',
        desc: 'Çok satanlar sayfasının tepe görseli ve metinleri',
    },
    {
        slug: 'giyim',
        label: 'Giyim Kategorisi',
        desc: 'Giyim kategorisi sayfasının tepe görseli ve metinleri',
    },
    {
        slug: 'indirim',
        label: 'İndirim Kategorisi',
        desc: 'İndirim kategorisi sayfasının tepe görseli ve metinleri',
    },
    {
        slug: 'aksesuar',
        label: 'Aksesuar Kategorisi',
        desc: 'Aksesuar kategorisi sayfasının tepe görseli ve metinleri',
    },
];

export function PageHeaderManager() {
    const { headers, loading, error, loadHeaders, upsertHeader } = usePageHeaders();

    const [forms, setForms] = useState<Record<string, Partial<PageHeader>>>({});
    const [savingState, setSavingState] = useState<Record<string, boolean>>({});

    const getFormData = (slug: PageSlug): Partial<PageHeader> => {
        if (forms[slug]) return forms[slug];

        const existing = headers.find((h) => h.pageSlug === slug);
        if (existing) {
            return {
                title: existing.title || '',
                subtitle: existing.subtitle || '',
                imageUrl: existing.imageUrl || '',
                iconName: existing.iconName || '',
                isActive: existing.isActive ?? true,
                pageSlug: slug,
            };
        }

        return {
            title: '',
            subtitle: '',
            imageUrl: '',
            iconName: '',
            isActive: true,
            pageSlug: slug,
        };
    };

    const handleFormChange = <K extends keyof PageHeader>(
        slug: PageSlug,
        field: K,
        value: PageHeader[K],
    ) => {
        setForms((prev) => ({
            ...prev,
            [slug]: {
                ...getFormData(slug),
                [field]: value,
            },
        }));
    };

    const handleSave = async (slug: PageSlug) => {
        setSavingState((prev) => ({ ...prev, [slug]: true }));
        try {
            const dataToSave = getFormData(slug);
            await upsertHeader(slug, dataToSave);
        } finally {
            setSavingState((prev) => ({ ...prev, [slug]: false }));
        }
    };

    if (loading && headers.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center py-16 gap-3">
                <Loader2 className="h-7 w-7 animate-spin text-zinc-900" />
                <p className="text-sm text-zinc-500">Kategori bannerları yükleniyor...</p>
            </div>
        );
    }

    if (error && headers.length === 0) {
        return (
            <div className="rounded-xl border border-red-200 bg-red-50/60 p-8 text-center">
                <AlertCircle className="mx-auto h-7 w-7 text-red-500 mb-2" />
                <p className="text-sm font-semibold text-red-700">{error}</p>
                <Button
                    variant="secondary"
                    size="sm"
                    className="mt-4"
                    icon={<RefreshCw className="h-4 w-4" />}
                    onClick={() => void loadHeaders()}
                >
                    Tekrar Dene
                </Button>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div>
                <h3 className="text-base sm:text-lg font-bold text-zinc-900">
                    Kategori Sayfası Başlıkları
                </h3>
                <p className="text-xs sm:text-sm text-zinc-500 mt-0.5">
                    Kategori sayfalarının üst kısımlarındaki hero banner alanlarını yönetin.
                </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
                {PAGE_SLUGS.map((pageConfig) => {
                    const formData = getFormData(pageConfig.slug);
                    const isSaving = Boolean(savingState[pageConfig.slug]);

                    return (
                        <article
                            key={pageConfig.slug}
                            className="border border-zinc-200/80 rounded-2xl bg-white shadow-sm overflow-hidden flex flex-col"
                        >
                            <div className="bg-zinc-50 px-4 py-3.5 border-b border-zinc-200/80 flex flex-wrap justify-between items-center gap-3">
                                <div className="min-w-0">
                                    <h4 className="font-semibold text-zinc-900">
                                        {pageConfig.label}
                                    </h4>
                                    <p className="text-xs text-zinc-500 mt-0.5">
                                        {pageConfig.desc}
                                    </p>
                                </div>
                                <label
                                    htmlFor={`active-${pageConfig.slug}`}
                                    className="inline-flex items-center gap-2 min-h-11 px-2.5 rounded-lg hover:bg-zinc-100 cursor-pointer shrink-0"
                                >
                                    <input
                                        type="checkbox"
                                        id={`active-${pageConfig.slug}`}
                                        checked={formData.isActive !== false}
                                        onChange={(e) =>
                                            handleFormChange(
                                                pageConfig.slug,
                                                'isActive',
                                                e.target.checked,
                                            )
                                        }
                                        className="h-4 w-4 text-zinc-900 border-zinc-300 rounded focus:ring-primary/30"
                                    />
                                    <span className="text-sm font-medium text-zinc-700">Aktif</span>
                                </label>
                            </div>

                            <div className="p-4 sm:p-5 space-y-4 flex-1 flex flex-col">
                                <CmsImagePicker
                                    label="Arka Plan Görseli"
                                    folder="page-headers"
                                    value={formData.imageUrl || ''}
                                    onChange={(url) =>
                                        handleFormChange(pageConfig.slug, 'imageUrl', url)
                                    }
                                    helperText="Geniş ekran kategori başlık görseli yükleyin."
                                />

                                <div className="space-y-3">
                                    <Input
                                        label="Sayfa Başlığı"
                                        value={formData.title || ''}
                                        onChange={(e) =>
                                            handleFormChange(
                                                pageConfig.slug,
                                                'title',
                                                e.target.value,
                                            )
                                        }
                                        placeholder="Örn: En Çok Satanlar"
                                    />
                                    <Input
                                        label="Açıklama"
                                        value={formData.subtitle || ''}
                                        onChange={(e) =>
                                            handleFormChange(
                                                pageConfig.slug,
                                                'subtitle',
                                                e.target.value,
                                            )
                                        }
                                        placeholder="Sezonun favori parçaları..."
                                    />
                                </div>

                                <div className="mt-auto pt-4 border-t border-zinc-100 flex justify-end">
                                    <Button
                                        onClick={() => void handleSave(pageConfig.slug)}
                                        loading={isSaving}
                                        disabled={isSaving || !formData.title}
                                        icon={!isSaving ? <Save className="w-4 h-4" /> : undefined}
                                        className="w-full sm:w-auto font-semibold"
                                    >
                                        {isSaving ? 'Kaydediliyor...' : 'Kaydet'}
                                    </Button>
                                </div>
                            </div>
                        </article>
                    );
                })}
            </div>
        </div>
    );
}
