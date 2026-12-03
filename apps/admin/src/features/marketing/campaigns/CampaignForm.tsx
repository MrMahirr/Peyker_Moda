import React, { useEffect, useId } from 'react';
import { useForm, useWatch, type SubmitHandler } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Banknote, Percent, Save } from 'lucide-react';
import { toast } from 'sonner';
import {
    campaignsService,
    type Campaign,
    type CreateCampaignDto,
} from '../services/campaigns.service';
import { toDateInputValue } from './campaign.helpers';

const campaignSchema = z
    .object({
        name: z.string().trim().min(1, 'Kampanya adı zorunludur'),
        code: z.string().trim().optional(),
        startDate: z.string().min(1, 'Başlangıç tarihi zorunludur'),
        endDate: z.string().min(1, 'Bitiş tarihi zorunludur'),
        discountType: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']),
        discountValue: z
            .string()
            .min(1, 'İndirim değeri zorunludur')
            .refine(
                (val) => !Number.isNaN(Number(val)) && Number(val) > 0,
                'Geçerli bir indirim değeri giriniz',
            ),
        isActive: z.boolean(),
    })
    .refine(
        (data) => !data.startDate || !data.endDate || data.endDate >= data.startDate,
        {
            message: 'Bitiş tarihi başlangıç tarihinden önce olamaz',
            path: ['endDate'],
        },
    )
    .refine(
        (data) =>
            data.discountType !== 'PERCENTAGE' || Number(data.discountValue) <= 100,
        {
            message: 'Yüzdelik indirim en fazla 100 olabilir',
            path: ['discountValue'],
        },
    );

type CampaignFormValues = z.infer<typeof campaignSchema>;

interface CampaignModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    campaign?: Campaign | null;
}

const emptyFormValues: CampaignFormValues = {
    name: '',
    code: '',
    startDate: '',
    endDate: '',
    discountType: 'PERCENTAGE',
    discountValue: '',
    isActive: true,
};

const getErrorMessage = (error: unknown, fallback: string): string => {
    if (typeof error === 'object' && error !== null && 'response' in error) {
        const response = (
            error as { response?: { data?: { message?: string | string[] } } }
        ).response;
        const message = response?.data?.message;
        if (Array.isArray(message) && message.length > 0) {
            return message[0];
        }
        if (typeof message === 'string' && message.trim()) {
            return message;
        }
    }
    return fallback;
};

export const CampaignModal: React.FC<CampaignModalProps> = ({
    isOpen,
    onClose,
    onSuccess,
    campaign,
}) => {
    const formId = useId();
    const activeCheckboxId = useId();
    const isEditMode = Boolean(campaign);

    const {
        register,
        control,
        handleSubmit,
        setValue,
        reset,
        formState: { errors, isSubmitting },
    } = useForm<CampaignFormValues>({
        resolver: zodResolver(campaignSchema),
        defaultValues: emptyFormValues,
    });

    const discountType = useWatch({ control, name: 'discountType' });
    const startDate = useWatch({ control, name: 'startDate' });

    useEffect(() => {
        if (!isOpen) return;

        if (campaign) {
            const normalizedType: 'PERCENTAGE' | 'FIXED_AMOUNT' =
                campaign.discountType === 'FIXED_AMOUNT'
                    ? 'FIXED_AMOUNT'
                    : 'PERCENTAGE';

            reset({
                name: campaign.name,
                code: campaign.code ?? '',
                startDate: toDateInputValue(campaign.startDate),
                endDate: toDateInputValue(campaign.endDate),
                discountType: normalizedType,
                discountValue: String(campaign.discountValue ?? ''),
                isActive: campaign.isActive,
            });
        } else {
            reset(emptyFormValues);
        }
    }, [isOpen, campaign, reset]);

    const onSubmit: SubmitHandler<CampaignFormValues> = async (data) => {
        const trimmedCode = data.code?.trim().toUpperCase() ?? '';
        const originalCode = campaign?.code?.trim().toUpperCase() ?? '';
        const basePayload: Omit<CreateCampaignDto, 'code'> = {
            name: data.name.trim(),
            startDate: data.startDate,
            endDate: data.endDate,
            discountType: data.discountType,
            discountValue: Number(data.discountValue),
            isActive: data.isActive,
        };

        try {
            if (isEditMode && campaign) {
                const updatePayload: Partial<CreateCampaignDto> =
                    trimmedCode === originalCode
                        ? basePayload
                        : { ...basePayload, code: trimmedCode };
                await campaignsService.updateCampaign(campaign.id, updatePayload);
                toast.success('Kampanya başarıyla güncellendi.', {
                    className: 'font-medium py-3 px-4 shadow-xl',
                });
            } else {
                const createPayload: CreateCampaignDto = {
                    ...basePayload,
                    code: trimmedCode || undefined,
                };
                await campaignsService.createCampaign(createPayload);
                toast.success('Kampanya başarıyla kaydedildi.', {
                    className: 'font-medium py-3 px-4 shadow-xl',
                });
            }
            onSuccess();
            onClose();
        } catch (error: unknown) {
            toast.error(
                getErrorMessage(
                    error,
                    isEditMode
                        ? 'Kampanya güncellenirken bir hata oluştu.'
                        : 'Kampanya kaydedilirken bir hata oluştu.',
                ),
                { className: 'font-medium' },
            );
        }
    };

    const codeField = register('code');

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={isEditMode ? 'Kampanyayı Düzenle' : 'Yeni Kampanya Oluştur'}
            description={
                isEditMode
                    ? 'Mevcut kampanya bilgilerini, indirim değerini ve tarih aralığını güncelleyin.'
                    : 'Müşterileriniz için yeni bir indirim fırsatı veya kampanya tanımlayın.'
            }
            size="lg"
            footer={
                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                    <Button
                        variant="secondary"
                        type="button"
                        onClick={onClose}
                        disabled={isSubmitting}
                        className="w-full sm:w-auto font-semibold"
                    >
                        İptal
                    </Button>
                    <Button
                        variant="primary"
                        type="submit"
                        form={formId}
                        loading={isSubmitting}
                        icon={<Save className="w-4 h-4" />}
                        className="w-full sm:w-auto sm:min-w-40 font-semibold"
                    >
                        {isSubmitting
                            ? 'Kaydediliyor...'
                            : isEditMode
                                ? 'Değişiklikleri Kaydet'
                                : 'Kampanyayı Başlat'}
                    </Button>
                </div>
            }
        >
            <form
                id={formId}
                onSubmit={(event) => void handleSubmit(onSubmit)(event)}
                className="space-y-5"
                noValidate
            >
                <Input
                    label="Kampanya Adı"
                    placeholder="Örn: Yaz İndirimi 2026"
                    error={errors.name?.message}
                    {...register('name')}
                />

                <Input
                    label="İndirim Kodu (İsteğe Bağlı)"
                    placeholder="Örn: YAZ20"
                    error={errors.code?.message}
                    {...codeField}
                    onChange={(event) => {
                        event.target.value = event.target.value.toUpperCase();
                        void codeField.onChange(event);
                    }}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                        label="Başlangıç Tarihi"
                        type="date"
                        className="min-w-0"
                        error={errors.startDate?.message}
                        {...register('startDate')}
                    />
                    <Input
                        label="Bitiş Tarihi"
                        type="date"
                        min={startDate || undefined}
                        className="min-w-0"
                        error={errors.endDate?.message}
                        {...register('endDate')}
                    />
                </div>

                <div className="space-y-2">
                    <span className="block text-sm font-medium text-zinc-700">
                        İndirim Türü
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <button
                            type="button"
                            onClick={() =>
                                setValue('discountType', 'PERCENTAGE', {
                                    shouldValidate: true,
                                })
                            }
                            className={`min-h-11 flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-sm font-semibold motion-safe:transition-colors motion-safe:duration-150 ${
                                discountType === 'PERCENTAGE'
                                    ? 'bg-blue-50 border-blue-200 text-blue-700 ring-1 ring-blue-600/20'
                                    : 'bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-50'
                            }`}
                        >
                            <Percent className="w-4 h-4 shrink-0" />
                            <span>Yüzdelik İndirim (%)</span>
                        </button>
                        <button
                            type="button"
                            onClick={() =>
                                setValue('discountType', 'FIXED_AMOUNT', {
                                    shouldValidate: true,
                                })
                            }
                            className={`min-h-11 flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-sm font-semibold motion-safe:transition-colors motion-safe:duration-150 ${
                                discountType === 'FIXED_AMOUNT'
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
                        discountType === 'PERCENTAGE'
                            ? 'İndirim Oranı (%)'
                            : 'İndirim Tutarı (₺)'
                    }
                    type="number"
                    min="1"
                    max={discountType === 'PERCENTAGE' ? '100' : undefined}
                    step="any"
                    placeholder={
                        discountType === 'PERCENTAGE' ? 'Örn: 20' : 'Örn: 500'
                    }
                    error={errors.discountValue?.message}
                    {...register('discountValue')}
                />

                <label
                    htmlFor={activeCheckboxId}
                    className="flex items-center gap-3 min-h-11 bg-zinc-50 px-4 py-3 rounded-xl border border-zinc-200/80 cursor-pointer"
                >
                    <input
                        type="checkbox"
                        id={activeCheckboxId}
                        className="w-5 h-5 text-zinc-900 border-zinc-300 rounded focus:ring-primary/30 shrink-0"
                        {...register('isActive')}
                    />
                    <span className="text-sm font-semibold text-zinc-800">
                        {isEditMode
                            ? 'Kampanya aktif'
                            : 'Kampanyayı hemen aktif et'}
                    </span>
                </label>
            </form>
        </Modal>
    );
};
