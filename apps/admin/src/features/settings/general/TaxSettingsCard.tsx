import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Percent, Save, Loader2, Lock, AlertCircle, RefreshCcw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/context/AuthContext';
import { useTaxRate } from '@/hooks/useTaxRate';

const taxSettingsSchema = z.object({
    taxRate: z
        .string()
        .trim()
        .min(1, 'KDV oranı zorunludur.')
        .refine((val) => /^-?\d+$/.test(val), {
            message: 'KDV oranı tam sayı olmalıdır.',
        })
        .refine((val) => Number(val) >= 0, {
            message: 'KDV oranı en az 0 olmalıdır.',
        })
        .refine((val) => Number(val) <= 100, {
            message: 'KDV oranı en fazla 100 olmalıdır.',
        }),
});

type TaxSettingsFormValues = z.infer<typeof taxSettingsSchema>;

const getApiErrorMessage = (error: unknown): string | undefined => {
    if (typeof error !== 'object' || error === null || !('response' in error)) {
        return undefined;
    }
    const response = (error as { response?: { data?: { message?: unknown } } }).response;
    const message = response?.data?.message;
    if (typeof message === 'string') return message;
    if (Array.isArray(message) && typeof message[0] === 'string') return message[0];
    return undefined;
};

export const TaxSettingsCard = () => {
    const { user } = useAuth();
    const isAdmin = user?.role?.toLowerCase() === 'admin';
    const { taxRate, isLoaded, loading, error, refresh, updateTaxRate } = useTaxRate();

    const {
        register,
        handleSubmit,
        reset,
        formState: { errors, isSubmitting, isDirty },
    } = useForm<TaxSettingsFormValues>({
        resolver: zodResolver(taxSettingsSchema),
        defaultValues: {
            taxRate: String(taxRate),
        },
    });

    useEffect(() => {
        if (isLoaded) {
            reset({ taxRate: String(taxRate) });
        }
    }, [isLoaded, taxRate, reset]);

    const onSubmit = async (values: TaxSettingsFormValues) => {
        if (!isAdmin) return;

        const nextRate = Number(values.taxRate);
        try {
            const savedRate = await updateTaxRate(nextRate);
            reset({ taxRate: String(savedRate) });
            toast.success(`KDV oranı %${savedRate} olarak güncellendi.`, {
                className: 'font-medium',
            });
        } catch (err) {
            console.error('Tax rate save error:', err);
            toast.error(getApiErrorMessage(err) || 'KDV oranı güncellenemedi.', {
                className: 'font-medium',
            });
        }
    };

    return (
        <section
            id="vergi-ayarlari"
            className="bg-white rounded-2xl border border-zinc-200/80 shadow-sm overflow-hidden scroll-mt-6"
        >
            <div className="bg-zinc-50/50 border-b border-zinc-100 px-4 sm:px-6 py-4 flex items-center gap-2.5">
                <Percent className="w-5 h-5 text-zinc-400 shrink-0" />
                <div className="min-w-0">
                    <h3 className="text-[15px] font-bold text-zinc-900">Vergi</h3>
                    <p className="text-xs text-zinc-500 mt-0.5">
                        POS, fiş çıktıları, faturalar ve muhasebe raporlarında kullanılan tek geçerli KDV oranı.
                    </p>
                </div>
            </div>

            {loading && !isLoaded ? (
                <div className="p-6 flex items-center justify-center gap-3 h-36">
                    <Loader2 className="w-5 h-5 animate-spin text-zinc-900" />
                    <span className="text-sm font-medium text-zinc-500">Vergi ayarları yükleniyor...</span>
                </div>
            ) : error && !isLoaded ? (
                <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-red-700">
                    <div className="flex items-center gap-2.5">
                        <AlertCircle className="w-5 h-5 shrink-0" />
                        <span className="text-sm font-medium">{error}</span>
                    </div>
                    <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        icon={<RefreshCcw className="w-4 h-4" />}
                        onClick={() => void refresh()}
                    >
                        Tekrar Dene
                    </Button>
                </div>
            ) : (
                <form onSubmit={handleSubmit(onSubmit)} noValidate>
                    <div className="p-4 sm:p-6 space-y-4">
                        {!isAdmin && (
                            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200/80 bg-amber-50 px-3.5 py-3 text-xs text-amber-800">
                                <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                                <p className="font-medium leading-relaxed">
                                    KDV oranını yalnızca yönetici (admin) yetkisine sahip kullanıcılar değiştirebilir.
                                </p>
                            </div>
                        )}

                        <div className="max-w-xs">
                            <Input
                                id="store-tax-rate"
                                label="KDV Oranı (%)"
                                type="number"
                                inputMode="numeric"
                                step={1}
                                min={0}
                                max={100}
                                placeholder="20"
                                suffix={<span className="text-xs font-semibold text-zinc-500 pr-1">%</span>}
                                disabled={!isAdmin || isSubmitting}
                                error={errors.taxRate?.message}
                                {...register('taxRate')}
                            />
                            <p className="text-xs text-zinc-500 mt-1.5">
                                0 ile 100 arasında tam sayı giriniz (örn. 1, 10 veya 20).
                            </p>
                        </div>
                    </div>

                    <div className="px-4 sm:px-6 py-4 bg-zinc-50 border-t border-zinc-200/80 flex flex-col sm:flex-row sm:justify-end">
                        <Button
                            type="submit"
                            className="w-full sm:w-auto font-semibold shadow-sm"
                            icon={<Save className="w-4 h-4" />}
                            loading={isSubmitting}
                            disabled={!isAdmin || isSubmitting || !isDirty}
                        >
                            KDV Oranını Kaydet
                        </Button>
                    </div>
                </form>
            )}
        </section>
    );
};
