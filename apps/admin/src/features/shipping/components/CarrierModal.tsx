import { useState, type FormEvent } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { shippingService } from '../services/shipping.service';
import type { CarrierCode } from '../types';
import { toast } from 'sonner';

interface CarrierModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
}

const getErrorMessage = (error: unknown, fallback: string): string => {
    if (typeof error === 'object' && error !== null && 'response' in error) {
        const response = (error as { response?: { data?: { message?: unknown } } }).response;
        if (typeof response?.data?.message === 'string' && response.data.message.trim()) {
            return response.data.message;
        }
    }
    return fallback;
};

export const CarrierModal = ({ isOpen, onClose, onSuccess }: CarrierModalProps) => {
    const [name, setName] = useState('');
    const [code, setCode] = useState('');
    const [saving, setSaving] = useState(false);

    const [wasOpen, setWasOpen] = useState(isOpen);
    if (isOpen !== wasOpen) {
        setWasOpen(isOpen);
        if (isOpen) {
            setName('');
            setCode('');
        }
    }

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        const trimmedName = name.trim();
        const normalizedCode = code.trim().toUpperCase();

        if (!trimmedName || !normalizedCode) {
            toast.error('Firma adı ve kısa kod zorunludur');
            return;
        }

        setSaving(true);
        try {
            await shippingService.createCarrier({
                name: trimmedName,
                code: normalizedCode as CarrierCode,
                isActive: true,
            });
            toast.success('Firma eklendi');
            onSuccess();
            onClose();
        } catch (err: unknown) {
            toast.error(getErrorMessage(err, 'Firma eklenemedi'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            size="sm"
            title="Kargo Firması Ekle"
            description="Gönderilerde kullanılacak yeni bir kargo firması tanımlayın."
            footer={
                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 [&>button]:w-full sm:[&>button]:w-auto">
                    <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
                        İptal
                    </Button>
                    <Button type="submit" form="carrier-form" loading={saving}>
                        Ekle
                    </Button>
                </div>
            }
        >
            <form id="carrier-form" onSubmit={handleSubmit} className="space-y-4">
                <Input
                    label="Firma Adı *"
                    required
                    placeholder="Örn: Yurtiçi Kargo"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                />
                <Input
                    label="Kısa Kod *"
                    required
                    placeholder="Örn: YURTICI"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                />
            </form>
        </Modal>
    );
};
