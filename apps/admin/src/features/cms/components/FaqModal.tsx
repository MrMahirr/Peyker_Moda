import { useId } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Textarea } from '@/components/ui/Textarea';
import type { CreateFaqItemDto } from '../services/cms.service';

interface FaqModalProps {
    isOpen: boolean;
    isEditing: boolean;
    saving: boolean;
    formData: CreateFaqItemDto;
    onClose: () => void;
    onChange: (updater: (current: CreateFaqItemDto) => CreateFaqItemDto) => void;
    onSave: () => void;
}

export const FaqModal = ({
    isOpen,
    isEditing,
    saving,
    formData,
    onClose,
    onChange,
    onSave,
}: FaqModalProps) => {
    const activeCheckboxId = useId();

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={isEditing ? 'S.S.S. Kaydını Düzenle' : 'Yeni S.S.S. Kaydı'}
            description="Soru, cevap ve görünürlük ayarlarını yönetin."
            size="lg"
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
                <Input
                    label="Soru"
                    value={formData.question ?? ''}
                    onChange={(event) =>
                        onChange((current) => ({ ...current, question: event.target.value }))
                    }
                />
                <Textarea
                    label="Cevap"
                    value={formData.answer ?? ''}
                    onChange={(event) =>
                        onChange((current) => ({ ...current, answer: event.target.value }))
                    }
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                        label="Kategori"
                        value={formData.category ?? ''}
                        onChange={(event) =>
                            onChange((current) => ({ ...current, category: event.target.value }))
                        }
                    />
                    <Input
                        label="Sıra"
                        type="number"
                        min={1}
                        value={String(formData.order ?? 1)}
                        onChange={(event) =>
                            onChange((current) => ({
                                ...current,
                                order: Number(event.target.value) || 1,
                            }))
                        }
                    />
                </div>
                <label
                    htmlFor={activeCheckboxId}
                    className="flex items-center gap-3 min-h-11 rounded-xl border border-zinc-200/80 bg-zinc-50 px-4 py-2.5 cursor-pointer"
                >
                    <input
                        id={activeCheckboxId}
                        type="checkbox"
                        checked={formData.isActive ?? true}
                        onChange={(event) =>
                            onChange((current) => ({
                                ...current,
                                isActive: event.target.checked,
                            }))
                        }
                        className="h-5 w-5 rounded border-zinc-300 text-zinc-900 focus:ring-primary/30 shrink-0"
                    />
                    <span className="text-sm font-medium text-zinc-800">Kayıt aktif</span>
                </label>
            </div>
        </Modal>
    );
};
