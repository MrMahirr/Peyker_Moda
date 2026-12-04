import React, { useEffect, useId } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Textarea';
import { useTaxRate } from '@/hooks/useTaxRate';
import { transactionsService } from '../services/transactions.service';
import { formatLocalDate } from '@/utils/date';
import {
    EXPENSE_CATEGORY_OPTIONS,
    INCOME_CATEGORY_OPTIONS,
} from './transactionCategories';
import { toast } from 'sonner';
import { ArrowUpRight, ArrowDownLeft, Wallet, Calendar, Tag, Percent } from 'lucide-react';
import { cn } from '@/lib/utils';

const transactionSchema = z.object({
    type: z.enum(['INCOME', 'EXPENSE']),
    amount: z
        .string()
        .min(1, 'Tutar zorunludur')
        .refine((val) => !isNaN(Number(val)) && Number(val) > 0, 'Geçerli bir tutar giriniz'),
    taxRate: z
        .string()
        .optional()
        .refine((val) => {
            if (!val || val.trim() === '') return true;
            const parsed = Number(val);
            return Number.isInteger(parsed) && parsed >= 0 && parsed <= 100;
        }, 'KDV oranı 0 ile 100 arasında tam sayı olmalıdır'),
    category: z.string().min(1, 'Kategori seçiniz'),
    description: z.string().optional(),
    transactionDate: z.string().min(1, 'Tarih seçiniz'),
    paymentMethod: z.string().min(1, 'Ödeme yöntemi seçiniz'),
    reference: z.string().optional(),
});

type TransactionFormValues = z.infer<typeof transactionSchema>;

interface TransactionModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
}

const PAYMENT_METHODS = [
    { value: 'CASH', label: 'Nakit' },
    { value: 'BANK_TRANSFER', label: 'Banka Havalesi' },
    { value: 'CREDIT_CARD', label: 'Kredi Kartı' },
    { value: 'CHECK', label: 'Çek' },
];

export const TransactionModal: React.FC<TransactionModalProps> = ({
    isOpen,
    onClose,
    onSuccess,
}) => {
    const formId = useId();
    const { taxRate: defaultTaxRate } = useTaxRate();

    const {
        register,
        handleSubmit,
        watch,
        setValue,
        reset,
        formState: { errors, isSubmitting, isDirty },
    } = useForm<TransactionFormValues>({
        resolver: zodResolver(transactionSchema),
        defaultValues: {
            type: 'INCOME',
            taxRate: String(defaultTaxRate),
            transactionDate: formatLocalDate(),
            paymentMethod: 'CASH',
        },
    });

    useEffect(() => {
        if (isOpen && !isDirty) {
            reset({
                type: 'INCOME',
                taxRate: String(defaultTaxRate),
                transactionDate: formatLocalDate(),
                paymentMethod: 'CASH',
                category: '',
                amount: '',
                description: '',
                reference: '',
            });
        }
    }, [isOpen, isDirty, defaultTaxRate, reset]);

    // eslint-disable-next-line react-hooks/incompatible-library -- React Hook Form watch fonksiyonu React Compiler ile uyumsuz
    const transactionType = watch('type');

    const handleTypeChange = (nextType: 'INCOME' | 'EXPENSE') => {
        setValue('type', nextType);
        setValue('taxRate', nextType === 'INCOME' ? String(defaultTaxRate) : '');
    };

    const onSubmit = async (data: TransactionFormValues) => {
        try {
            const trimmedTaxRate = data.taxRate?.trim() ?? '';
            const parsedTaxRate = trimmedTaxRate === '' ? null : Number(trimmedTaxRate);
            await transactionsService.create({
                type: data.type,
                amount: Number(data.amount),
                taxRate: parsedTaxRate,
                category: data.category,
                description: data.description || data.category,
                transactionDate: data.transactionDate,
                paymentMethod: data.paymentMethod,
                reference: data.reference || undefined,
            });
            toast.success('İşlem başarıyla kaydedildi');
            reset({
                type: 'INCOME',
                taxRate: String(defaultTaxRate),
                transactionDate: formatLocalDate(),
                paymentMethod: 'CASH',
                category: '',
                amount: '',
                description: '',
                reference: '',
            });
            onSuccess();
            onClose();
        } catch (error) {
            console.error('Transaction creation error:', error);
            toast.error('İşlem kaydedilirken bir hata oluştu');
        }
    };

    const categories =
        transactionType === 'INCOME' ? INCOME_CATEGORY_OPTIONS : EXPENSE_CATEGORY_OPTIONS;

    const modalFooter = (
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3">
            <Button
                type="button"
                variant="secondary"
                onClick={onClose}
                className="w-full sm:w-auto sm:px-6"
            >
                Vazgeç
            </Button>
            <Button
                type="submit"
                form={formId}
                loading={isSubmitting}
                className={cn(
                    'w-full sm:w-auto sm:px-8 motion-safe:transition-all motion-safe:duration-200',
                    transactionType === 'INCOME'
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        : 'bg-red-600 hover:bg-red-700 text-white',
                )}
            >
                Kaydet
            </Button>
        </div>
    );

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Yeni İşlem Ekle"
            description="Gelir veya gider hareketini sisteme kaydedin."
            size="lg"
            footer={modalFooter}
        >
            <form id={formId} onSubmit={handleSubmit(onSubmit)} className="space-y-5">
                {/* Type Toggle */}
                <div className="grid grid-cols-2 p-1 bg-zinc-100 rounded-xl border border-zinc-200/70 gap-1">
                    <button
                        type="button"
                        aria-pressed={transactionType === 'INCOME'}
                        onClick={() => handleTypeChange('INCOME')}
                        className={cn(
                            'min-h-11 flex items-center justify-center gap-2 rounded-lg text-sm font-bold',
                            'motion-safe:transition-all motion-safe:duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                            transactionType === 'INCOME'
                                ? 'bg-white text-emerald-600 shadow-sm border border-zinc-200/70'
                                : 'text-zinc-500 hover:text-zinc-800 border border-transparent',
                        )}
                    >
                        <ArrowUpRight className="w-4 h-4 shrink-0" />
                        Gelir
                    </button>
                    <button
                        type="button"
                        aria-pressed={transactionType === 'EXPENSE'}
                        onClick={() => handleTypeChange('EXPENSE')}
                        className={cn(
                            'min-h-11 flex items-center justify-center gap-2 rounded-lg text-sm font-bold',
                            'motion-safe:transition-all motion-safe:duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                            transactionType === 'EXPENSE'
                                ? 'bg-white text-red-600 shadow-sm border border-zinc-200/70'
                                : 'text-zinc-500 hover:text-zinc-800 border border-transparent',
                        )}
                    >
                        <ArrowDownLeft className="w-4 h-4 shrink-0" />
                        Gider
                    </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
                    <Input
                        label="Tutar (₺)"
                        placeholder="0.00"
                        inputMode="decimal"
                        icon={<Wallet className="w-4 h-4" />}
                        error={errors.amount?.message}
                        className="font-mono text-base sm:text-lg font-bold tabular-nums"
                        {...register('amount')}
                    />

                    <Input
                        label="KDV Oranı (%)"
                        placeholder={transactionType === 'EXPENSE' ? 'KDV’siz (boş bırakın)' : String(defaultTaxRate)}
                        inputMode="numeric"
                        icon={<Percent className="w-4 h-4" />}
                        error={errors.taxRate?.message}
                        className="font-mono tabular-nums"
                        {...register('taxRate')}
                    />

                    <Input
                        label="İşlem Tarihi"
                        type="date"
                        icon={<Calendar className="w-4 h-4" />}
                        error={errors.transactionDate?.message}
                        {...register('transactionDate')}
                    />

                    <Select
                        label="Kategori"
                        options={categories}
                        placeholder="Kategori Seçiniz"
                        error={errors.category?.message}
                        {...register('category')}
                    />

                    <Select
                        label="Ödeme Yöntemi"
                        options={PAYMENT_METHODS}
                        error={errors.paymentMethod?.message}
                        {...register('paymentMethod')}
                    />

                    <Input
                        label="Referans / Belge No"
                        placeholder="İsteğe bağlı..."
                        icon={<Tag className="w-4 h-4" />}
                        error={errors.reference?.message}
                        {...register('reference')}
                    />
                </div>

                <div className="space-y-4">
                    <Textarea
                        label="Açıklama"
                        placeholder="İşlem ile ilgili detayları buraya yazabilirsiniz..."
                        rows={3}
                        error={errors.description?.message}
                        {...register('description')}
                    />
                </div>
            </form>
        </Modal>
    );
};
