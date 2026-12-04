import React, { useEffect, useId } from 'react';
import { useForm, useFieldArray, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Textarea';
import { useTaxRate } from '@/hooks/useTaxRate';
import { invoicesService } from '../services/invoices.service';
import { toast } from 'sonner';
import { Save, User, Hash, Info } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
    calculateInvoiceTotals,
    invoiceSchema,
    type InvoiceFormValues,
    INVOICE_STATUS_OPTIONS,
} from './invoiceForm';
import { InvoiceItemsEditor } from './InvoiceItemsEditor';
import { InvoiceSummaryCard } from './InvoiceSummaryCard';

interface InvoiceModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({ isOpen, onClose, onSuccess }) => {
    const formId = useId();
    const { taxRate } = useTaxRate();

    const {
        register,
        control,
        handleSubmit,
        getValues,
        setValue,
        reset,
        formState: { errors, isSubmitting, isDirty },
    } = useForm<InvoiceFormValues>({
        resolver: zodResolver(invoiceSchema),
        defaultValues: {
            type: 'SALES',
            status: 'ISSUED',
            items: [{ productName: '', quantity: 1, unitPrice: 0, taxRate }],
        },
    });

    useEffect(() => {
        if (isOpen && !isDirty) {
            reset({
                type: 'SALES',
                status: 'ISSUED',
                customerName: '',
                invoiceNumber: '',
                notes: '',
                items: [{ productName: '', quantity: 1, unitPrice: 0, taxRate }],
            });
        }
    }, [isOpen, isDirty, taxRate, reset]);

    const { fields, append, remove } = useFieldArray({
        control,
        name: 'items',
    });

    const watchItems = useWatch({ control, name: 'items' });
    const invoiceType = useWatch({ control, name: 'type' });

    const totals = calculateInvoiceTotals(watchItems);

    const onSubmit = async (data: InvoiceFormValues) => {
        const currentItems = getValues('items');
        const submitItems =
            currentItems && currentItems.length > 0 ? currentItems : data.items;
        try {
            // Tutar ve KDV sunucu tarafında satırlardan hesaplanır
            await invoicesService.create({
                type: data.type,
                customerName: data.customerName,
                invoiceNumber: data.invoiceNumber,
                notes: data.notes,
                status: data.status,
                items: submitItems,
            });
            toast.success('Fatura başarıyla oluşturuldu');
            reset({
                type: 'SALES',
                status: 'ISSUED',
                customerName: '',
                invoiceNumber: '',
                notes: '',
                items: [{ productName: '', quantity: 1, unitPrice: 0, taxRate }],
            });
            onSuccess();
            onClose();
        } catch (error) {
            console.error('Invoice creation error:', error);
            toast.error('Fatura oluşturulurken bir hata oluştu');
        }
    };

    const modalFooter = (
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3">
            <Button
                type="button"
                variant="secondary"
                onClick={onClose}
                className="w-full sm:w-auto sm:px-6 font-semibold"
            >
                Vazgeç
            </Button>
            <Button
                type="submit"
                form={formId}
                loading={isSubmitting}
                icon={!isSubmitting ? <Save className="w-4 h-4" /> : undefined}
                className={cn(
                    'w-full sm:w-auto sm:px-8 font-bold shadow-sm motion-safe:transition-all motion-safe:duration-200 text-white',
                    invoiceType === 'SALES'
                        ? 'bg-blue-600 hover:bg-blue-700'
                        : 'bg-orange-600 hover:bg-orange-700',
                )}
            >
                Faturayı Kaydet
            </Button>
        </div>
    );

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Yeni Fatura Kes"
            description="Satış veya alış faturası kaydı oluşturun."
            size="xl"
            footer={modalFooter}
        >
            <form id={formId} onSubmit={handleSubmit(onSubmit)} className="space-y-5 sm:space-y-6">
                {/* Header Information */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-zinc-50 rounded-2xl border border-zinc-200/70">
                    <div className="md:col-span-2">
                        <Input
                            label={invoiceType === 'SALES' ? 'Müşteri / Cari Adı' : 'Tedarikçi Adı'}
                            placeholder="İsim giriniz..."
                            icon={<User className="w-4 h-4" />}
                            error={errors.customerName?.message}
                            {...register('customerName')}
                        />
                    </div>
                    <Input
                        label="Fatura No"
                        placeholder="FAT20240001"
                        icon={<Hash className="w-4 h-4" />}
                        error={errors.invoiceNumber?.message}
                        {...register('invoiceNumber')}
                    />
                </div>

                {/* Invoice Type & Status Switchers */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="grid grid-cols-2 sm:inline-flex p-1 bg-zinc-100 rounded-xl border border-zinc-200/70 gap-1">
                        <button
                            type="button"
                            aria-pressed={invoiceType === 'SALES'}
                            onClick={() => setValue('type', 'SALES')}
                            className={cn(
                                'min-h-11 sm:min-h-9 px-4 rounded-lg text-xs font-bold motion-safe:transition-all motion-safe:duration-200',
                                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                                invoiceType === 'SALES'
                                    ? 'bg-white text-blue-600 shadow-sm border border-zinc-200/70'
                                    : 'text-zinc-600 hover:text-zinc-900 border border-transparent',
                            )}
                        >
                            Satış Faturası
                        </button>
                        <button
                            type="button"
                            aria-pressed={invoiceType === 'PURCHASE'}
                            onClick={() => setValue('type', 'PURCHASE')}
                            className={cn(
                                'min-h-11 sm:min-h-9 px-4 rounded-lg text-xs font-bold motion-safe:transition-all motion-safe:duration-200',
                                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                                invoiceType === 'PURCHASE'
                                    ? 'bg-white text-orange-600 shadow-sm border border-zinc-200/70'
                                    : 'text-zinc-600 hover:text-zinc-900 border border-transparent',
                            )}
                        >
                            Alış Faturası
                        </button>
                    </div>

                    <div className="w-full sm:w-44">
                        <Select
                            aria-label="Fatura durumu"
                            options={INVOICE_STATUS_OPTIONS}
                            {...register('status')}
                        />
                    </div>
                </div>

                {/* Items Editor (Mobile Cards / Desktop Table) */}
                <InvoiceItemsEditor
                    fields={fields}
                    register={register}
                    errors={errors}
                    watchItems={watchItems}
                    onAppend={() =>
                        append({ productName: '', quantity: 1, unitPrice: 0, taxRate })
                    }
                    onRemove={remove}
                />

                {/* Notes & Totals */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6 pt-2">
                    <div className="space-y-4">
                        <Textarea
                            label="Fatura Notları"
                            placeholder="Ödeme koşulları, banka bilgileri vb..."
                            rows={4}
                            {...register('notes')}
                        />
                        <div className="flex items-start gap-2.5 p-3.5 bg-blue-50 rounded-xl border border-blue-200/60">
                            <Info className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                            <p className="text-xs text-blue-700 leading-relaxed font-medium">
                                Bu fatura kaydedildiğinde muhasebe kayıtlarına otomatik olarak
                                işlenecektir. Taslak olarak kaydederseniz daha sonra
                                düzenleyebilirsiniz.
                            </p>
                        </div>
                    </div>

                    <InvoiceSummaryCard totals={totals} />
                </div>
            </form>
        </Modal>
    );
};
