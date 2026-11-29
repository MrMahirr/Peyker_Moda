import React, { useId, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Button } from '@/components/ui/Button';
import {
    customersService,
    type CreateCustomerDto,
    type Customer,
} from '../api/customerService';
import { toast } from 'sonner';

interface CustomerFormModalProps {
    isOpen: boolean;
    onClose: () => void;
    customerToEdit?: Customer | null;
    onSuccess: () => void;
}

const buildInitialForm = (customer?: Customer | null): CreateCustomerDto => {
    if (customer) {
        return {
            firstName: customer.firstName,
            lastName: customer.lastName,
            email: customer.email || '',
            phone: customer.phone || '',
            address: customer.address || '',
            notes: customer.notes || '',
        };
    }

    return {
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        address: '',
        notes: '',
    };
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

export const CustomerFormModal: React.FC<CustomerFormModalProps> = ({
    isOpen,
    onClose,
    customerToEdit,
    onSuccess,
}) => {
    const formId = useId();
    const [formData, setFormData] = useState<CreateCustomerDto>(() =>
        buildInitialForm(customerToEdit),
    );
    const [loading, setLoading] = useState(false);

    const syncKey = `${isOpen}-${customerToEdit?.id ?? 'new'}`;
    const [prevSyncKey, setPrevSyncKey] = useState(syncKey);

    if (syncKey !== prevSyncKey) {
        setPrevSyncKey(syncKey);
        if (isOpen) {
            setFormData(buildInitialForm(customerToEdit));
        }
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!formData.firstName || !formData.lastName || !formData.phone) {
            toast.error('Lütfen zorunlu alanları doldurun (Ad, Soyad, Telefon)');
            return;
        }

        const submitData = { ...formData };
        if (submitData.email === '') submitData.email = undefined;

        setLoading(true);
        try {
            if (customerToEdit) {
                await customersService.update(customerToEdit.id, submitData);
                toast.success('Müşteri başarıyla güncellendi');
            } else {
                await customersService.create(submitData);
                toast.success('Yeni müşteri başarıyla eklendi');
            }
            onSuccess();
            onClose();
        } catch (error: unknown) {
            console.error('Customer save error:', error);
            toast.error(getErrorMessage(error, 'Müşteri kaydedilirken bir hata oluştu'));
        } finally {
            setLoading(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={customerToEdit ? 'Müşteriyi Düzenle' : 'Yeni Müşteri Ekle'}
            description="Müşterinin temel iletişim ve detay bilgilerini giriniz."
            size="md"
            footer={
                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                    <Button
                        type="button"
                        variant="secondary"
                        onClick={onClose}
                        disabled={loading}
                        className="w-full sm:w-auto font-semibold"
                    >
                        İptal
                    </Button>
                    <Button
                        type="submit"
                        form={formId}
                        variant="primary"
                        loading={loading}
                        className="w-full sm:w-auto sm:min-w-32 font-semibold"
                    >
                        {customerToEdit ? 'Güncelle' : 'Kaydet'}
                    </Button>
                </div>
            }
        >
            <form id={formId} onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                        label="Ad"
                        value={formData.firstName}
                        onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                        required
                    />
                    <Input
                        label="Soyad"
                        value={formData.lastName}
                        onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                        required
                    />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                        label="Telefon Numarası"
                        type="tel"
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        required
                        placeholder="+90 5XX XXX XX XX"
                    />
                    <Input
                        label="E-posta Adresi"
                        type="email"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        placeholder="Örn: adres@email.com"
                    />
                </div>

                <Input
                    label="Adres"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    placeholder="Tam adres bilgisi"
                />

                <Textarea
                    label="Notlar"
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    placeholder="Müşteri hakkında özel notlar..."
                    className="min-h-24"
                />
            </form>
        </Modal>
    );
};
