import { useId } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import type {
    CreatePriceListDto,
    PriceListAdjustmentType,
    PriceListMetadata,
    PriceListScopeType,
} from '../services/price-lists.service';
import { adjustmentOptions, scopeOptions } from './priceList.constants';
import { PriceListTargetPicker } from './PriceListTargetPicker';

interface PriceListEditorModalProps {
    isOpen: boolean;
    isEditing: boolean;
    saving: boolean;
    formData: CreatePriceListDto;
    metadata: PriceListMetadata;
    onClose: () => void;
    onChange: (updater: (current: CreatePriceListDto) => CreatePriceListDto) => void;
    onScopeChange: (scopeType: PriceListScopeType) => void;
    onSave: () => void;
}

export const PriceListEditorModal = ({
    isOpen,
    isEditing,
    saving,
    formData,
    metadata,
    onClose,
    onChange,
    onScopeChange,
    onSave,
}: PriceListEditorModalProps) => {
    const activeCheckboxId = useId();

    const customerGroupOptions = [
        { value: '', label: 'Tüm müşteriler' },
        ...metadata.customerGroups.map((group) => ({
            value: group.id,
            label: group.name,
        })),
    ];

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={isEditing ? 'Fiyat Listesini Güncelle' : 'Yeni Fiyat Listesi'}
            description={
                isEditing
                    ? 'Fiyat listesi detaylarını güncelleyin.'
                    : 'Müşterilerinize özel fiyat ve indirim kuralları tanımlayın.'
            }
            size="lg"
            footer={
                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                    <Button
                        variant="secondary"
                        type="button"
                        onClick={onClose}
                        disabled={saving}
                        className="w-full sm:w-auto font-semibold"
                    >
                        İptal
                    </Button>
                    <Button
                        variant="primary"
                        type="button"
                        onClick={onSave}
                        loading={saving}
                        className="w-full sm:w-auto sm:min-w-36 font-semibold"
                    >
                        {isEditing ? 'Güncelle' : 'Kaydet'}
                    </Button>
                </div>
            }
        >
            <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                        label="Liste Adı"
                        placeholder="Örn: VIP Müşteri İndirimi"
                        value={formData.name}
                        onChange={(event) =>
                            onChange((current) => ({ ...current, name: event.target.value }))
                        }
                    />
                    <Select
                        label="Müşteri Grubu"
                        value={formData.customerGroupId ?? ''}
                        onChange={(event) =>
                            onChange((current) => ({
                                ...current,
                                customerGroupId: event.target.value,
                            }))
                        }
                        options={customerGroupOptions}
                    />
                    <Select
                        label="Kapsam"
                        value={formData.scopeType}
                        onChange={(event) =>
                            onScopeChange(event.target.value as PriceListScopeType)
                        }
                        options={scopeOptions}
                    />
                    <Select
                        label="Fiyatlama Tipi"
                        value={formData.adjustmentType}
                        onChange={(event) =>
                            onChange((current) => ({
                                ...current,
                                adjustmentType: event.target.value as PriceListAdjustmentType,
                            }))
                        }
                        options={adjustmentOptions}
                    />

                    <PriceListTargetPicker
                        scopeType={formData.scopeType}
                        categoryId={formData.categoryId ?? ''}
                        productId={formData.productId ?? ''}
                        metadata={metadata}
                        onSelectCategory={(categoryId) =>
                            onChange((current) => ({
                                ...current,
                                categoryId,
                                productId: '',
                            }))
                        }
                        onSelectProduct={(productId) =>
                            onChange((current) => ({
                                ...current,
                                productId,
                                categoryId: '',
                            }))
                        }
                    />

                    <Input
                        label={
                            formData.adjustmentType === 'PERCENTAGE_DISCOUNT'
                                ? 'İndirim Yüzdesi (%)'
                                : 'Tutar (₺)'
                        }
                        type="number"
                        min={0.01}
                        step={0.01}
                        value={String(formData.amount)}
                        onChange={(event) =>
                            onChange((current) => ({
                                ...current,
                                amount: Number(event.target.value) || 0,
                            }))
                        }
                    />
                    <Input
                        label="Öncelik"
                        type="number"
                        min={1}
                        step={1}
                        value={String(formData.priority ?? 1)}
                        onChange={(event) =>
                            onChange((current) => ({
                                ...current,
                                priority: Number(event.target.value) || 1,
                            }))
                        }
                    />
                    <Input
                        label="Başlangıç Tarihi"
                        type="datetime-local"
                        value={formData.startsAt ?? ''}
                        onChange={(event) =>
                            onChange((current) => ({
                                ...current,
                                startsAt: event.target.value,
                            }))
                        }
                        className="min-w-0"
                    />
                    <Input
                        label="Bitiş Tarihi"
                        type="datetime-local"
                        value={formData.endsAt ?? ''}
                        onChange={(event) =>
                            onChange((current) => ({
                                ...current,
                                endsAt: event.target.value,
                            }))
                        }
                        className="min-w-0"
                    />
                </div>

                <Textarea
                    label="Açıklama"
                    placeholder="Liste hakkında opsiyonel notlar..."
                    value={formData.description ?? ''}
                    onChange={(event) =>
                        onChange((current) => ({ ...current, description: event.target.value }))
                    }
                />

                <label
                    htmlFor={activeCheckboxId}
                    className="flex items-center gap-3 min-h-11 bg-zinc-50 px-4 py-3 rounded-xl border border-zinc-200/80 cursor-pointer"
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
                        className="h-5 w-5 text-zinc-900 border-zinc-300 rounded focus:ring-primary/30 shrink-0"
                    />
                    <span className="text-sm font-semibold text-zinc-800">
                        Liste aktif olsun
                    </span>
                </label>
            </div>
        </Modal>
    );
};
