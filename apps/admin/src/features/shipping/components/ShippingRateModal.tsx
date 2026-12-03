import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { toast } from 'sonner';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Button } from '@/components/ui/Button';
import { shippingService } from '../services/shipping.service';
import type { Carrier, CreateShippingRatePayload, ShippingRate } from '../types';

const shippingRateSchema = z
    .object({
        carrierId: z.string().min(1, 'Kargo firması seçiniz'),
        zone: z.string().trim().min(2, 'Bölge en az 2 karakter olmalıdır'),
        minWeight: z.coerce
            .number({ message: 'Geçerli bir minimum ağırlık giriniz' })
            .min(0, 'Minimum ağırlık 0 veya daha büyük olmalıdır'),
        maxWeight: z.coerce
            .number({ message: 'Geçerli bir maksimum ağırlık giriniz' })
            .min(0, 'Maksimum ağırlık 0 veya daha büyük olmalıdır'),
        price: z.coerce
            .number({ message: 'Geçerli bir ücret giriniz' })
            .min(0, 'Ücret 0 veya daha büyük olmalıdır'),
    })
    .refine((data) => data.maxWeight >= data.minWeight, {
        message: 'Maksimum ağırlık minimum ağırlıktan küçük olamaz',
        path: ['maxWeight'],
    });

type ShippingRateFormValues = z.infer<typeof shippingRateSchema>;
type ShippingRateFormInput = z.input<typeof shippingRateSchema>;

interface ShippingRateModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    carriers: Carrier[];
    initialRate?: ShippingRate;
}

const getErrorMessage = (error: unknown, fallback: string): string => {
    if (typeof error === 'object' && error !== null && 'response' in error) {
        const response = (error as { response?: { data?: { message?: unknown } } }).response;
        const message = response?.data?.message;
        if (typeof message === 'string' && message.trim()) {
            return message;
        }
        if (Array.isArray(message) && typeof message[0] === 'string' && message[0].trim()) {
            return message[0];
        }
    }
    return fallback;
};

export const ShippingRateModal = ({
    isOpen,
    onClose,
    onSuccess,
    carriers,
    initialRate,
}: ShippingRateModalProps) => {
    const [saving, setSaving] = useState(false);

    const {
        register,
        handleSubmit,
        reset,
        formState: { errors },
    } = useForm<ShippingRateFormInput, unknown, ShippingRateFormValues>({
        resolver: zodResolver(shippingRateSchema),
        defaultValues: {
            carrierId: initialRate?.carrierId ?? carriers[0]?.id ?? '',
            zone: initialRate?.zone ?? '',
            minWeight: initialRate?.minWeight ?? 0,
            maxWeight: initialRate?.maxWeight ?? 5,
            price: initialRate?.price ?? 0,
        },
    });

    useEffect(() => {
        if (!isOpen) return;
        reset({
            carrierId: initialRate?.carrierId ?? carriers[0]?.id ?? '',
            zone: initialRate?.zone ?? '',
            minWeight: initialRate?.minWeight ?? 0,
            maxWeight: initialRate?.maxWeight ?? 5,
            price: initialRate?.price ?? 0,
        });
    }, [isOpen, initialRate, carriers, reset]);

    const onSubmit = async (values: ShippingRateFormValues) => {
        const payload: CreateShippingRatePayload = {
            carrierId: values.carrierId,
            zone: values.zone.trim(),
            minWeight: Number(values.minWeight),
            maxWeight: Number(values.maxWeight),
            price: Number(values.price),
            isActive: initialRate?.isActive ?? true,
        };

        setSaving(true);
        try {
            if (initialRate) {
                await shippingService.updateRate(initialRate.id, payload);
                toast.success('Tarife güncellendi');
            } else {
                await shippingService.createRate(payload);
                toast.success('Tarife eklendi');
            }
            onSuccess();
            onClose();
        } catch (err: unknown) {
            toast.error(
                getErrorMessage(err, initialRate ? 'Tarife güncellenemedi' : 'Tarife eklenemedi'),
            );
        } finally {
            setSaving(false);
        }
    };

    const carrierOptions = [
        { value: '', label: 'Kargo firması seçiniz' },
        ...carriers.map((carrier) => ({
            value: carrier.id,
            label: carrier.isActive ? carrier.name : `${carrier.name} (Pasif)`,
        })),
    ];

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            size="md"
            title={initialRate ? 'Tarifeyi Düzenle' : 'Tarife Ekle'}
            description="Kargo firması, bölge ve ağırlık aralığına göre gönderi ücretini belirleyin."
            footer={
                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 [&>button]:w-full sm:[&>button]:w-auto">
                    <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
                        İptal
                    </Button>
                    <Button
                        type="submit"
                        form="shipping-rate-form"
                        loading={saving}
                        disabled={carriers.length === 0}
                    >
                        {initialRate ? 'Güncelle' : 'Ekle'}
                    </Button>
                </div>
            }
        >
            {carriers.length === 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                    Tarife eklemek için önce en az bir kargo firması tanımlamalısınız.
                </div>
            ) : (
                <form id="shipping-rate-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                    <Select
                        label="Kargo Firması *"
                        options={carrierOptions}
                        error={errors.carrierId?.message}
                        {...register('carrierId')}
                    />

                    <Input
                        label="Bölge *"
                        placeholder="Örn: İstanbul İçi, Türkiye Geneli"
                        error={errors.zone?.message}
                        {...register('zone')}
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Input
                            label="Min. Ağırlık (kg) *"
                            type="number"
                            step="0.01"
                            min="0"
                            error={errors.minWeight?.message}
                            {...register('minWeight')}
                        />
                        <Input
                            label="Maks. Ağırlık (kg) *"
                            type="number"
                            step="0.01"
                            min="0"
                            error={errors.maxWeight?.message}
                            {...register('maxWeight')}
                        />
                    </div>

                    <Input
                        label="Ücret (₺) *"
                        type="number"
                        step="0.01"
                        min="0"
                        error={errors.price?.message}
                        {...register('price')}
                    />
                </form>
            )}
        </Modal>
    );
};
