import { useState, type FormEvent } from 'react';
import type { CreateSupplierDto, UpdateSupplierDto } from '../suppliers.service';
import type { Supplier } from '../types';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Modal } from '@/components/ui/Modal';
import { toast } from 'sonner';

interface SupplierModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (data: CreateSupplierDto | UpdateSupplierDto) => Promise<void>;
    supplier?: Supplier | null;
}

const buildInitialFormData = (supplier?: Supplier | null): CreateSupplierDto => {
    if (supplier) {
        return {
            name: supplier.name,
            contactName: supplier.contactName || '',
            email: supplier.email || '',
            phone: supplier.phone || '',
            address: supplier.address || '',
            taxNumber: supplier.taxNumber || '',
            taxOffice: supplier.taxOffice || '',
            isActive: supplier.isActive,
        };
    }

    return {
        name: '',
        contactName: '',
        email: '',
        phone: '',
        address: '',
        taxNumber: '',
        taxOffice: '',
        isActive: true,
    };
};

const getErrorMessage = (error: unknown): string | undefined => {
    if (typeof error !== 'object' || error === null || !('response' in error)) {
        return undefined;
    }
    const response = (error as { response?: { data?: { message?: unknown } } }).response;
    return typeof response?.data?.message === 'string' ? response.data.message : undefined;
};

export const SupplierModal = ({ isOpen, onClose, onSave, supplier }: SupplierModalProps) => {
    const [formData, setFormData] = useState<CreateSupplierDto>(() => buildInitialFormData(supplier));
    const [loading, setLoading] = useState(false);

    const resetKey = `${isOpen}-${supplier?.id ?? 'new'}`;
    const [prevResetKey, setPrevResetKey] = useState(resetKey);
    if (resetKey !== prevResetKey) {
        setPrevResetKey(resetKey);
        if (isOpen) {
            setFormData(buildInitialFormData(supplier));
        }
    }

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            const cleanData: CreateSupplierDto = {
                name: formData.name,
                isActive: formData.isActive,
                ...(formData.contactName ? { contactName: formData.contactName } : {}),
                ...(formData.email ? { email: formData.email } : {}),
                ...(formData.phone ? { phone: formData.phone } : {}),
                ...(formData.address ? { address: formData.address } : {}),
                ...(formData.taxNumber ? { taxNumber: formData.taxNumber } : {}),
                ...(formData.taxOffice ? { taxOffice: formData.taxOffice } : {}),
            };

            await onSave(cleanData);
            toast.success(supplier ? 'Tedarikçi başarıyla güncellendi' : 'Tedarikçi başarıyla eklendi');
            onClose();
        } catch (error: unknown) {
            console.error('Failed to save supplier', error);
            toast.error(getErrorMessage(error) || 'Tedarikçi kaydedilirken bir hata oluştu');
        } finally {
            setLoading(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={supplier ? 'Tedarikçiyi Düzenle' : 'Yeni Tedarikçi Ekle'}
            description="Tedarikçi firma, iletişim ve vergi bilgilerini girin."
            size="lg"
            footer={
                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 [&>button]:w-full sm:[&>button]:w-auto">
                    <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
                        İptal
                    </Button>
                    <Button type="submit" form="supplier-form" loading={loading}>
                        {supplier ? 'Güncelle' : 'Kaydet'}
                    </Button>
                </div>
            }
        >
            <form id="supplier-form" onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Input
                        label="Firma / Kişi Adı *"
                        required
                        type="text"
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        placeholder="Firma Adı"
                    />
                    <Input
                        label="Yetkili Kişi"
                        type="text"
                        value={formData.contactName}
                        onChange={(e) => setFormData({ ...formData, contactName: e.target.value })}
                        placeholder="Ad Soyad"
                    />
                    <Input
                        label="E-posta"
                        type="email"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        placeholder="ornek@firma.com"
                    />
                    <Input
                        label="Telefon"
                        type="text"
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        placeholder="+90 555 000 0000"
                    />
                    <Input
                        label="Vergi Numarası"
                        type="text"
                        value={formData.taxNumber}
                        onChange={(e) => setFormData({ ...formData, taxNumber: e.target.value })}
                        placeholder="1234567890"
                    />
                    <Input
                        label="Vergi Dairesi"
                        type="text"
                        value={formData.taxOffice}
                        onChange={(e) => setFormData({ ...formData, taxOffice: e.target.value })}
                        placeholder="Beyoğlu VD"
                    />
                </div>

                <Textarea
                    label="Adres"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    rows={3}
                    placeholder="Açık Adres"
                />

                <label
                    htmlFor="isActive"
                    className="min-h-11 inline-flex items-center gap-2.5 text-sm font-medium text-zinc-700 cursor-pointer select-none"
                >
                    <input
                        type="checkbox"
                        id="isActive"
                        checked={formData.isActive}
                        onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                        className="w-4 h-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900"
                    />
                    Tedarikçi Aktif
                </label>
            </form>
        </Modal>
    );
};
