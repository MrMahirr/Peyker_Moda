import { useId, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { CmsImagePicker } from '@/features/cms/components/CmsImagePicker';
import { showDeleteConfirm } from '@/utils/swal';
import { AlertCircle, Edit2, Image, Loader2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useBanners } from '../hooks/useBanners';
import type { Banner } from '../types/content.types';

export function SliderManager() {
    const activeCheckboxId = useId();
    const { banners, loading, error, loadBanners, createBanner, updateBanner, deleteBanner } =
        useBanners();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [editingBanner, setEditingBanner] = useState<Banner | null>(null);

    const [formData, setFormData] = useState<Partial<Banner>>({
        title: '',
        subtitle: '',
        imageUrl: '',
        linkUrl: '',
        ctaText: '',
        ctaLink: '',
        position: 1,
        isActive: true,
    });

    const handleOpenModal = (banner?: Banner) => {
        if (banner) {
            setEditingBanner(banner);
            setFormData({
                title: banner.title || '',
                subtitle: banner.subtitle || '',
                imageUrl: banner.imageUrl || '',
                linkUrl: banner.linkUrl || '',
                ctaText: banner.ctaText || '',
                ctaLink: banner.ctaLink || '',
                position: typeof banner.position === 'number' ? banner.position : Number(banner.position) || 1,
                isActive: banner.isActive ?? true,
            });
        } else {
            setEditingBanner(null);
            setFormData({
                title: '',
                subtitle: '',
                imageUrl: '',
                linkUrl: '',
                ctaText: '',
                ctaLink: '',
                position: banners.length + 1,
                isActive: true,
            });
        }
        setIsModalOpen(true);
    };

    const handleSave = async () => {
        setSaving(true);
        try {
            if (editingBanner) {
                await updateBanner(editingBanner.id, formData);
            } else {
                await createBanner(formData);
            }
            setIsModalOpen(false);
        } catch {
            // Error handled by hook
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id: string) => {
        const result = await showDeleteConfirm(
            'Slider Görselini Sil?',
            'Bu slider görselini silmek istediğinize emin misiniz?',
        );
        if (result.isConfirmed) {
            await deleteBanner(id);
        }
    };

    if (loading && banners.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center py-16 gap-3">
                <Loader2 className="h-7 w-7 animate-spin text-zinc-900" />
                <p className="text-sm text-zinc-500">Slider içerikleri yükleniyor...</p>
            </div>
        );
    }

    if (error && banners.length === 0) {
        return (
            <div className="rounded-xl border border-red-200 bg-red-50/60 p-8 text-center">
                <AlertCircle className="mx-auto h-7 w-7 text-red-500 mb-2" />
                <p className="text-sm font-semibold text-red-700">{error}</p>
                <Button
                    variant="secondary"
                    size="sm"
                    className="mt-4"
                    icon={<RefreshCw className="h-4 w-4" />}
                    onClick={() => void loadBanners()}
                >
                    Tekrar Dene
                </Button>
            </div>
        );
    }

    const sortedBanners = [...banners].sort((a, b) => a.position - b.position);

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h3 className="text-base sm:text-lg font-bold text-zinc-900">
                        Ana Sayfa Slider İçerikleri
                    </h3>
                    <p className="text-xs sm:text-sm text-zinc-500 mt-0.5">
                        Vitrin slider görsellerini, başlıklarını ve sıralamasını yönetin.
                    </p>
                </div>
                <Button
                    onClick={() => handleOpenModal()}
                    icon={<Plus className="w-4 h-4" />}
                    className="w-full sm:w-auto font-semibold"
                >
                    Yeni Slider Ekle
                </Button>
            </div>

            {sortedBanners.length === 0 ? (
                <div className="py-14 px-4 text-center rounded-2xl border-2 border-dashed border-zinc-200 bg-zinc-50">
                    <Image className="mx-auto h-10 w-10 text-zinc-300 mb-3" />
                    <p className="text-sm font-semibold text-zinc-700">
                        Henüz slider içeriği eklenmemiş
                    </p>
                    <p className="text-xs text-zinc-500 mt-1">
                        Yeni Slider Ekle butonu ile vitrin görsellerinizi oluşturabilirsiniz.
                    </p>
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                    {sortedBanners.map((banner) => (
                        <article
                            key={banner.id}
                            className="border border-zinc-200/80 rounded-2xl overflow-hidden bg-white shadow-sm flex flex-col hover:border-zinc-300 motion-safe:transition-colors"
                        >
                            <div className="aspect-video relative bg-zinc-100">
                                {banner.imageUrl ? (
                                    <img
                                        src={banner.imageUrl}
                                        alt={banner.title}
                                        className="w-full h-full object-cover"
                                    />
                                ) : (
                                    <div className="w-full h-full flex items-center justify-center text-xs text-zinc-400">
                                        Görsel Yok
                                    </div>
                                )}
                                <div className="absolute top-2.5 right-2.5">
                                    <Badge variant={banner.isActive ? 'success' : 'error'} dot>
                                        {banner.isActive ? 'Aktif' : 'Pasif'}
                                    </Badge>
                                </div>
                            </div>

                            <div className="p-4 flex-1 flex flex-col gap-3">
                                <div className="min-w-0">
                                    <h4 className="font-semibold text-base text-zinc-900 line-clamp-1">
                                        {banner.title}
                                    </h4>
                                    {banner.subtitle && (
                                        <p className="text-xs sm:text-sm text-zinc-500 mt-1 line-clamp-2">
                                            {banner.subtitle}
                                        </p>
                                    )}
                                </div>

                                <div className="mt-auto pt-3 border-t border-zinc-100 flex items-center justify-between gap-2">
                                    <Badge variant="neutral">Sıra: {banner.position}</Badge>
                                    <div className="flex items-center gap-1.5">
                                        <Button
                                            variant="secondary"
                                            size="icon"
                                            className="h-11 w-11"
                                            onClick={() => handleOpenModal(banner)}
                                            aria-label={`${banner.title} sliderını düzenle`}
                                            title="Düzenle"
                                        >
                                            <Edit2 className="w-4 h-4 text-zinc-600" />
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-11 w-11 text-zinc-400 hover:text-red-600 hover:bg-red-50"
                                            onClick={() => void handleDelete(banner.id)}
                                            aria-label={`${banner.title} sliderını sil`}
                                            title="Sil"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </Button>
                                    </div>
                                </div>
                            </div>
                        </article>
                    ))}
                </div>
            )}

            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={editingBanner ? 'Slider Düzenle' : 'Yeni Slider Ekle'}
                description="Ana sayfa vitrin slider görselini ve bağlantı bilgilerini düzenleyin."
                size="lg"
                footer={
                    <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                        <Button
                            variant="secondary"
                            onClick={() => setIsModalOpen(false)}
                            disabled={saving}
                            className="w-full sm:w-auto font-semibold"
                        >
                            İptal
                        </Button>
                        <Button
                            onClick={() => void handleSave()}
                            loading={saving}
                            disabled={!formData.title || !formData.imageUrl}
                            className="w-full sm:w-auto sm:min-w-32 font-semibold"
                        >
                            {editingBanner ? 'Güncelle' : 'Ekle'}
                        </Button>
                    </div>
                }
            >
                <div className="space-y-4">
                    <CmsImagePicker
                        label="Slider Görseli"
                        folder="homepage"
                        value={formData.imageUrl || ''}
                        onChange={(url) => setFormData({ ...formData, imageUrl: url })}
                        helperText="Önerilen oran 16:9. Mobilde butonla cihazınızdan görsel seçebilirsiniz."
                    />

                    <Input
                        label="Başlık"
                        value={formData.title || ''}
                        onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                        placeholder="Yeni Sezonun Işıltısı"
                    />

                    <Input
                        label="Alt Başlık"
                        value={formData.subtitle || ''}
                        onChange={(e) => setFormData({ ...formData, subtitle: e.target.value })}
                        placeholder="Zarafeti yeniden tanımla..."
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Input
                            label="Buton Metni"
                            value={formData.ctaText || ''}
                            onChange={(e) => setFormData({ ...formData, ctaText: e.target.value })}
                            placeholder="Koleksiyonu Keşfet"
                        />
                        <Input
                            label="Buton Linki"
                            value={formData.ctaLink || ''}
                            onChange={(e) => setFormData({ ...formData, ctaLink: e.target.value })}
                            placeholder="/koleksiyonlar/yeni"
                        />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                        <Input
                            label="Sıra No"
                            type="number"
                            min="1"
                            value={formData.position ?? 1}
                            onChange={(e) => {
                                const parsed = parseInt(e.target.value, 10);
                                setFormData({
                                    ...formData,
                                    position: Number.isNaN(parsed) ? 1 : Math.max(1, parsed),
                                });
                            }}
                        />
                        <label
                            htmlFor={activeCheckboxId}
                            className="flex items-center gap-3 min-h-11 rounded-xl border border-zinc-200/80 bg-zinc-50 px-3.5 py-2.5 cursor-pointer"
                        >
                            <input
                                type="checkbox"
                                id={activeCheckboxId}
                                checked={formData.isActive ?? true}
                                onChange={(e) =>
                                    setFormData({ ...formData, isActive: e.target.checked })
                                }
                                className="h-5 w-5 text-zinc-900 border-zinc-300 rounded focus:ring-primary/30 shrink-0"
                            />
                            <span className="text-sm font-medium text-zinc-800">
                                Aktif (Sitede Göster)
                            </span>
                        </label>
                    </div>
                </div>
            </Modal>
        </div>
    );
}
