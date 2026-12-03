import React, { useEffect, useId, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { Button } from '@/components/ui/Button';
import {
    customersService,
    type CreateCustomerDto,
    type Customer,
    type CustomerGroup,
    type UpdateCustomerDto,
} from '../api/customerService';
import { toast } from 'sonner';

interface CustomerFormModalProps {
    isOpen: boolean;
    onClose: () => void;
    customerToEdit?: Customer | null;
    onSuccess: () => void;
}

interface CustomerFormState {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    address: string;
    notes: string;
    groupId: string;
}

const buildInitialForm = (customer?: Customer | null): CustomerFormState => {
    if (customer) {
        return {
            firstName: customer.firstName,
            lastName: customer.lastName,
            email: customer.email || '',
            phone: customer.phone || '',
            address: customer.address || '',
            notes: customer.notes || '',
            groupId: customer.groupId || customer.group?.id || '',
        };
    }

    return {
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        address: '',
        notes: '',
        groupId: '',
    };
};

const getErrorMessage = (error: unknown, fallback: string): string => {
    if (typeof error === 'object' && error !== null && 'response' in error) {
        const response = (
            error as { response?: { data?: { message?: string | string[] } } }
        ).response;
        const apiMessage = response?.data?.message;
        if (Array.isArray(apiMessage) && apiMessage.length > 0) {
            return apiMessage.join(', ');
        }
        if (typeof apiMessage === 'string' && apiMessage.trim()) {
            return apiMessage;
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
    const [formData, setFormData] = useState<CustomerFormState>(() =>
        buildInitialForm(customerToEdit),
    );
    const [groups, setGroups] = useState<CustomerGroup[]>([]);
    const [groupsLoadedKey, setGroupsLoadedKey] = useState<number>(0);
    const [groupsFetchCount, setGroupsFetchCount] = useState<number>(0);
    const [loading, setLoading] = useState(false);

    const syncKey = `${isOpen}-${customerToEdit?.id ?? 'new'}`;
    const [prevSyncKey, setPrevSyncKey] = useState(syncKey);

    if (syncKey !== prevSyncKey) {
        setPrevSyncKey(syncKey);
        if (isOpen) {
            setFormData(buildInitialForm(customerToEdit));
            setGroupsFetchCount((prev) => prev + 1);
        }
    }

    const groupsLoading = isOpen && groupsLoadedKey !== groupsFetchCount;

    useEffect(() => {
        if (!isOpen) return;
        let active = true;
        const currentFetch = groupsFetchCount;

        customersService
            .getGroups()
            .then((groupList) => {
                if (active) {
                    setGroups(groupList);
                }
            })
            .catch((err) => {
                console.error('Customer groups load error:', err);
                if (active) {
                    toast.error('Müşteri grupları yüklenemedi');
                }
            })
            .finally(() => {
                if (active) {
                    setGroupsLoadedKey(currentFetch);
                }
            });

        return () => {
            active = false;
        };
    }, [groupsFetchCount, isOpen]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        const firstName = formData.firstName.trim();
        const lastName = formData.lastName.trim();
        const phone = formData.phone.trim();
        const email = formData.email.trim();
        const address = formData.address.trim();
        const notes = formData.notes.trim();
        const groupId = formData.groupId.trim();

        if (!firstName || !lastName || !phone) {
            toast.error('Lütfen zorunlu alanları doldurun (Ad, Soyad, Telefon)');
            return;
        }

        setLoading(true);
        try {
            if (customerToEdit) {
                const updatePayload: UpdateCustomerDto = {
                    firstName,
                    lastName,
                    phone,
                    email: email ? email : null,
                    address,
                    notes,
                    groupId: groupId ? groupId : null,
                };

                await customersService.update(customerToEdit.id, updatePayload);
                toast.success('Müşteri başarıyla güncellendi');
            } else {
                const createPayload: CreateCustomerDto = {
                    firstName,
                    lastName,
                    phone,
                };
                if (email) {
                    createPayload.email = email;
                }
                if (address) {
                    createPayload.address = address;
                }
                if (notes) {
                    createPayload.notes = notes;
                }
                if (groupId) {
                    createPayload.groupId = groupId;
                }

                await customersService.create(createPayload);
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

    const groupOptions = groups.map((group) => {
        const discountValue =
            group.discount !== null && group.discount !== undefined
                ? Number(group.discount)
                : 0;
        const label =
            discountValue > 0 ? `${group.name} (%${discountValue} İndirim)` : group.name;
        return {
            value: group.id,
            label,
        };
    });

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

                <Select
                    label="Müşteri Grubu"
                    placeholder={groupsLoading ? 'Gruplar yükleniyor...' : 'Standart (Grup Yok)'}
                    placeholderSelectable
                    options={groupOptions}
                    value={formData.groupId}
                    onChange={(e) => setFormData({ ...formData, groupId: e.target.value })}
                    disabled={groupsLoading}
                />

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
