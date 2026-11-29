import { useId } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Textarea } from '@/components/ui/Textarea';
import type { CreateCustomPageDto } from '../services/cms.service';

interface CustomPageModalProps {
    isOpen: boolean;
    isEditing: boolean;
    isSystemLocked: boolean;
    saving: boolean;
    formData: CreateCustomPageDto;
    onClose: () => void;
    onChange: (updater: (current: CreateCustomPageDto) => CreateCustomPageDto) => void;
    onSave: () => void;
}

export const CustomPageModal = ({
    isOpen,
    isEditing,
    isSystemLocked,
    saving,
    formData,
    onClose,
    onChange,
    onSave,
}: CustomPageModalProps) => {
    const publishCheckboxId = useId();
    const systemCheckboxId = useId();

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={isEditing ? 'Sayfayı Düzenle' : 'Yeni Sayfa'}
            description="Kurumsal veya sabit sayfa içeriğini yönetin."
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

                <Textarea
                    label="İçerik"
                    className="min-h-[240px]"
                    value={formData.content}
                    onChange={(event) =>
                        onChange((current) => ({ ...current, content: event.target.value }))
                    }
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                        <span className="text-sm font-medium text-zinc-800">Sayfayı yayınla</span>
                    </label>
                    <label
                        htmlFor={systemCheckboxId}
                        className="flex items-center gap-3 min-h-11 rounded-xl border border-zinc-200/80 bg-zinc-50 px-4 py-2.5 cursor-pointer"
                    >
                        <input
                            id={systemCheckboxId}
                            type="checkbox"
                            checked={formData.isSystem ?? false}
                            onChange={(event) =>
                                onChange((current) => ({
                                    ...current,
                                    isSystem: event.target.checked,
                                }))
                            }
                            className="h-5 w-5 rounded border-zinc-300 text-zinc-900 focus:ring-primary/30 shrink-0"
                            disabled={isSystemLocked}
                        />
                        <span className="text-sm font-medium text-zinc-800">Sistem sayfası</span>
                    </label>
                </div>
            </div>
        </Modal>
    );
};
