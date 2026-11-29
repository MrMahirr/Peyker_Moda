import { useState, type FormEvent } from 'react';
import { CreateSupplierDto, UpdateSupplierDto } from '../suppliers.service';
import { Supplier } from '../types';
import { Button } from '@/components/ui/Button';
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
            // Boş stringleri tamamen objeden çıkar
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

    const inputClassName =
        'w-full h-10 px-3 rounded-lg border border-zinc-200 bg-white text-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900 motion-safe:transition-all text-base sm:text-sm';

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={supplier ? 'Tedarikçiyi Düzenle' : 'Yeni Tedarikçi Ekle'}
            size="lg"
            footer={
                <div className="flex justify-end gap-3">
                    <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
                        İptal
                    </Button>
                    <Button type="submit" form="supplier-form" loading={loading} className="px-8">
                        {supplier ? 'Güncelle' : 'Kaydet'}
                    </Button>
                </div>
            }
        >
            <form id="supplier-form" onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <label className="text-sm font-semibold text-zinc-700">Firma / Kişi Adı *</label>
                        <input
                            required
                            type="text"
                            value={formData.name}
                            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                            className={inputClassName}
                            placeholder="Firma Adı"
                        />
                    </div>
                    <div className="space-y-2">
                        <label className="text-sm font-semibold text-zinc-700">Yetkili Kişi</label>
                        <input
                            type="text"
                            value={formData.contactName}
                            onChange={(e) => setFormData({ ...formData, contactName: e.target.value })}
                            className={inputClassName}
                            placeholder="Ad Soyad"
                        />
                    </div>
                    <div className="space-y-2">
                        <label className="text-sm font-semibold text-zinc-700">E-posta</label>
                        <input
                            type="email"
                            value={formData.email}
                            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                            className={inputClassName}
                            placeholder="ornek@firma.com"
                        />
                    </div>
                    <div className="space-y-2">
                        <label className="text-sm font-semibold text-zinc-700">Telefon</label>
                        <input
                            type="text"
                            value={formData.phone}
                            onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                            className={inputClassName}
                            placeholder="+90 555 000 0000"
                        />
                    </div>
                    <div className="space-y-2">
                        <label className="text-sm font-semibold text-zinc-700">Vergi Numarası</label>
                        <input
                            type="text"
                            value={formData.taxNumber}
                            onChange={(e) => setFormData({ ...formData, taxNumber: e.target.value })}
                            className={inputClassName}
                            placeholder="1234567890"
                        />
                    </div>
                    <div className="space-y-2">
                        <label className="text-sm font-semibold text-zinc-700">Vergi Dairesi</label>
                        <input
                            type="text"
                            value={formData.taxOffice}
                            onChange={(e) => setFormData({ ...formData, taxOffice: e.target.value })}
                            className={inputClassName}
                            placeholder="Beyoğlu VD"
                        />
                    </div>
                </div>
                <div className="space-y-2">
                    <label className="text-sm font-semibold text-zinc-700">Adres</label>
                    <textarea
                        value={formData.address}
                        onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                        className="w-full p-3 rounded-lg border border-zinc-200 bg-white text-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900 motion-safe:transition-all text-base sm:text-sm resize-none"
                        rows={3}
                        placeholder="Açık Adres"
                    />
                </div>
                <div className="flex items-center gap-2 pt-2">
                    <input
                        type="checkbox"
                        id="isActive"
                        checked={formData.isActive}
                        onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                        className="w-4 h-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900"
                    />
                    <label htmlFor="isActive" className="text-sm font-medium text-zinc-700 cursor-pointer">
                        Tedarikçi Aktif
                    </label>
                </div>
            </form>
        </Modal>
    );
};
