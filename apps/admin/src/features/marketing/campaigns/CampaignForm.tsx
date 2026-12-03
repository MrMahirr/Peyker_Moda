import React, { useId, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Banknote, Percent, Save } from 'lucide-react';
import { campaignsService } from '../services/campaigns.service';
import { toast } from 'sonner';

interface CampaignModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
}

interface CampaignFormState {
    name: string;
    code: string;
    startDate: string;
    endDate: string;
    type: 'PERCENTAGE' | 'FIXED_AMOUNT';
    discountValue: string;
    isActive: boolean;
}

const initialFormState: CampaignFormState = {
    name: '',
    code: '',
    startDate: '',
    endDate: '',
    type: 'PERCENTAGE',
    discountValue: '',
    isActive: true,
};

const getErrorMessage = (error: unknown, fallback: string): string => {
    if (typeof error === 'object' && error !== null && 'response' in error) {
        const response = (error as { response?: { data?: { message?: string } } }).response;
        if (response?.data?.message) {
            return response.data.message;
        }
    }
    return fallback;
};

export const CampaignModal: React.FC<CampaignModalProps> = ({ isOpen, onClose, onSuccess }) => {
    const formId = useId();
    const activeCheckboxId = useId();
    const [isSaving, setIsSaving] = useState(false);
    const [formData, setFormData] = useState<CampaignFormState>(initialFormState);
    const [prevIsOpen, setPrevIsOpen] = useState(isOpen);

    if (isOpen !== prevIsOpen) {
        setPrevIsOpen(isOpen);
        if (isOpen) {
            setFormData(initialFormState);
        }
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        try {
            await campaignsService.createCampaign({
                name: formData.name,
                code: formData.code || undefined,
                startDate: new Date(formData.startDate).toISOString(),
                endDate: new Date(formData.endDate).toISOString(),
                discountType: formData.type,
                discountValue: parseFloat(formData.discountValue),
                isActive: formData.isActive,
            });
            toast.success('Kampanya başarıyla kaydedildi.', {
                className: 'font-medium py-3 px-4 shadow-xl',
            });
            onSuccess();
            onClose();
        } catch (error: unknown) {
            toast.error(
                getErrorMessage(error, 'Kampanya kaydedilirken bir hata oluştu.'),
                { className: 'font-medium' },
            );
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Yeni Kampanya Oluştur"
            description="Müşterileriniz için yeni bir indirim fırsatı veya kampanya tanımlayın."
            size="lg"
            footer={
                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                    <Button
                        variant="secondary"
                        type="button"
                        onClick={onClose}
                        disabled={isSaving}
                        className="w-full sm:w-auto font-semibold"
                    >
                        İptal
                    </Button>
                    <Button
                        variant="primary"
                        type="submit"
                        form={formId}
                        loading={isSaving}
                        icon={<Save className="w-4 h-4" />}
                        className="w-full sm:w-auto sm:min-w-40 font-semibold"
                    >
                        {isSaving ? 'Kaydediliyor...' : 'Kampanyayı Başlat'}
                    </Button>
                </div>
            }
        >
            <form id={formId} onSubmit={handleSubmit} className="space-y-5">
                <Input
                    label="Kampanya Adı"
                    placeholder="Örn: Yaz İndirimi 2026"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    required
                />

                <Input
                    label="İndirim Kodu (İsteğe Bağlı)"
                    placeholder="Örn: YAZ20"
                    value={formData.code}
                    onChange={(e) =>
                        setFormData({ ...formData, code: e.target.value.toUpperCase() })
                    }
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                        label="Başlangıç Tarihi"
                        type="date"
                        value={formData.startDate}
                        onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                        className="min-w-0"
                        required
                    />
                    <Input
                        label="Bitiş Tarihi"
                        type="date"
                        value={formData.endDate}
                        onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                        className="min-w-0"
                        required
                    />
                </div>

                <div className="space-y-2">
                    <span className="block text-sm font-medium text-zinc-700">İndirim Türü</span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <button
                            type="button"
                            onClick={() => setFormData({ ...formData, type: 'PERCENTAGE' })}
                            className={`min-h-11 flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-sm font-semibold motion-safe:transition-colors motion-safe:duration-150 ${
                                formData.type === 'PERCENTAGE'
                                    ? 'bg-blue-50 border-blue-200 text-blue-700 ring-1 ring-blue-600/20'
                                    : 'bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-50'
                            }`}
                        >
                            <Percent className="w-4 h-4 shrink-0" />
                            <span>Yüzdelik İndirim (%)</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setFormData({ ...formData, type: 'FIXED_AMOUNT' })}
                            className={`min-h-11 flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-sm font-semibold motion-safe:transition-colors motion-safe:duration-150 ${
                                formData.type === 'FIXED_AMOUNT'
                                    ? 'bg-amber-50 border-amber-200 text-amber-700 ring-1 ring-amber-600/20'
                                    : 'bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-50'
                            }`}
                        >
                            <Banknote className="w-4 h-4 shrink-0" />
                            <span>Net Fiyat İndirimi (₺)</span>
                        </button>
                    </div>
                </div>

                <Input
                    label={
                        formData.type === 'PERCENTAGE'
                            ? 'İndirim Oranı (%)'
                            : 'İndirim Tutarı (₺)'
                    }
                    type="number"
                    min="1"
                    max={formData.type === 'PERCENTAGE' ? '100' : undefined}
                    placeholder={formData.type === 'PERCENTAGE' ? 'Örn: 20' : 'Örn: 500'}
                    value={formData.discountValue}
                    onChange={(e) => setFormData({ ...formData, discountValue: e.target.value })}
                    required
                />

                <label
                    htmlFor={activeCheckboxId}
                    className="flex items-center gap-3 min-h-11 bg-zinc-50 px-4 py-3 rounded-xl border border-zinc-200/80 cursor-pointer"
                >
                    <input
                        type="checkbox"
                        id={activeCheckboxId}
                        checked={formData.isActive}
                        onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                        className="w-5 h-5 text-zinc-900 border-zinc-300 rounded focus:ring-primary/30 shrink-0"
                    />
                    <span className="text-sm font-semibold text-zinc-800">
                        Kampanyayı hemen aktif et
                    </span>
                </label>
            </form>
        </Modal>
    );
};
