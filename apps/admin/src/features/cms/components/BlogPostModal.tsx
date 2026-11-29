import { useId, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Textarea } from '@/components/ui/Textarea';
import { ImageOff, X } from 'lucide-react';
import type { CreateBlogPostDto } from '../services/cms.service';

interface BlogPostModalProps {
    isOpen: boolean;
    isEditing: boolean;
    saving: boolean;
    formData: CreateBlogPostDto;
    onClose: () => void;
    onChange: (updater: (current: CreateBlogPostDto) => CreateBlogPostDto) => void;
    onSave: () => void;
}

export const BlogPostModal = ({
    isOpen,
    isEditing,
    saving,
    formData,
    onClose,
    onChange,
    onSave,
}: BlogPostModalProps) => {
    const publishCheckboxId = useId();
    const [brokenPreviewUrl, setBrokenPreviewUrl] = useState<string | null>(null);

    const previewImageUrl = formData.image?.trim() || '';
    const isPreviewBroken = Boolean(previewImageUrl && brokenPreviewUrl === previewImageUrl);

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={isEditing ? 'Blog Yazısını Düzenle' : 'Yeni Blog Yazısı'}
            description="Blog içeriğini ve yayın durumunu yönetin."
            size="xl"
            footer={
                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                    <Button
                        type="button"
                        variant="secondary"
                        onClick={onClose}
                        disabled={saving}
                        className="w-full sm:w-auto font-semibold"
                    >
                        İptal
                    </Button>
                    <Button
                        type="button"
                        loading={saving}
                        onClick={onSave}
                        className="w-full sm:w-auto sm:min-w-32 font-semibold"
                    >
                        {isEditing ? 'Güncelle' : 'Kaydet'}
                    </Button>
                </div>
            }
        >
            <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                        label="Başlık"
                        value={formData.title}
                        onChange={(event) =>
                            onChange((current) => ({ ...current, title: event.target.value }))
                        }
                    />
                    <Input
                        label="Slug"
                        value={formData.slug ?? ''}
                        onChange={(event) =>
                            onChange((current) => ({ ...current, slug: event.target.value }))
                        }
                        placeholder="Boş bırakılabilir"
                    />
                </div>

                <div className="space-y-2.5">
                    <Input
                        label="Kapak Görseli URL"
                        value={formData.image ?? ''}
                        onChange={(event) => {
                            setBrokenPreviewUrl(null);
                            onChange((current) => ({ ...current, image: event.target.value }));
                        }}
                        placeholder="https://..."
                    />

                    {previewImageUrl && (
                        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 space-y-2.5">
                            <div className="aspect-video w-full max-w-md overflow-hidden rounded-lg border border-zinc-200 bg-white">
                                {isPreviewBroken ? (
                                    <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-zinc-400">
                                        <ImageOff className="h-6 w-6" />
                                        <span className="text-xs">
                                            Görsel önizlemesi yüklenemedi
                                        </span>
                                    </div>
                                ) : (
                                    <img
                                        src={previewImageUrl}
                                        alt="Kapak görseli önizlemesi"
                                        onError={() => setBrokenPreviewUrl(previewImageUrl)}
                                        className="h-full w-full object-cover"
                                    />
                                )}
                            </div>
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                icon={<X className="h-4 w-4" />}
                                className="min-h-11 text-red-600 hover:bg-red-50 hover:text-red-700"
                                onClick={() => {
                                    setBrokenPreviewUrl(null);
                                    onChange((current) => ({ ...current, image: '' }));
                                }}
                            >
                                Görseli Kaldır
                            </Button>
                        </div>
                    )}
                </div>

                <Textarea
                    label="Özet"
                    value={formData.excerpt}
                    onChange={(event) =>
                        onChange((current) => ({ ...current, excerpt: event.target.value }))
                    }
                />
                <Textarea
                    label="İçerik"
                    className="min-h-[220px]"
                    value={formData.content}
                    onChange={(event) =>
                        onChange((current) => ({ ...current, content: event.target.value }))
                    }
                />

                <label
                    htmlFor={publishCheckboxId}
                    className="flex items-center gap-3 min-h-11 rounded-xl border border-zinc-200/80 bg-zinc-50 px-4 py-2.5 cursor-pointer"
                >
                    <input
                        id={publishCheckboxId}
                        type="checkbox"
                        checked={formData.isPublished ?? false}
                        onChange={(event) =>
                            onChange((current) => ({
                                ...current,
                                isPublished: event.target.checked,
                            }))
                        }
                        className="h-5 w-5 rounded border-zinc-300 text-zinc-900 focus:ring-primary/30 shrink-0"
                    />
                    <span className="text-sm font-medium text-zinc-800">Yazıyı yayınla</span>
                </label>
            </div>
        </Modal>
    );
};
