import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Truck, Save, Loader2, Lock, AlertCircle, RefreshCcw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useAuth } from '@/context/AuthContext';
import { getApiErrorMessage } from '@/utils/apiError';
import {
    DEFAULT_SHIPPING_SETTINGS,
    SHIPPING_TAX_RATE_OPTIONS,
    settingsService,
    type ShippingTaxRate,
} from '../services/settings.service';

const ALLOWED_TAX_RATES = new Set<string>(SHIPPING_TAX_RATE_OPTIONS.map(String));

const parseNumericInput = (val: string): number => Number(val.replace(',', '.'));

const shippingSettingsSchema = z.object({
    standardCost: z
        .string()
        .trim()
        .min(1, 'Standart kargo ücreti zorunludur.')
        .refine((val) => /^\d+([.,]\d{1,2})?$/.test(val), {
            message: 'Geçerli bir tutar giriniz (en fazla 2 ondalık basamak).',
        })
        .refine((val) => {
            const num = parseNumericInput(val);
            return Number.isFinite(num) && num >= 0 && num <= 10000;
        }, {
            message: 'Standart kargo ücreti 0 ile 10.000 TL arasında olmalıdır.',
        }),
    freeThreshold: z
        .string()
        .trim()
        .min(1, 'Ücretsiz kargo eşiği zorunludur.')
        .refine((val) => /^\d+([.,]\d{1,2})?$/.test(val), {
            message: 'Geçerli bir tutar giriniz (en fazla 2 ondalık basamak).',
        })
        .refine((val) => {
            const num = parseNumericInput(val);
            return Number.isFinite(num) && num >= 0 && num <= 1000000;
        }, {
            message: 'Ücretsiz kargo eşiği 0 ile 1.000.000 TL arasında olmalıdır.',
        }),
    taxRate: z
        .string()
        .refine((val) => ALLOWED_TAX_RATES.has(val), {
            message: 'Geçerli bir KDV oranı seçiniz (%0, %1, %10 veya %20).',
        }),
});

type ShippingSettingsFormValues = z.infer<typeof shippingSettingsSchema>;

const TAX_RATE_SELECT_OPTIONS = SHIPPING_TAX_RATE_OPTIONS.map((rate) => ({
    value: String(rate),
    label: `%${rate}`,
}));

const toFormValues = (settings: {
    standardCost: number;
    freeThreshold: number;
    taxRate: number;
}): ShippingSettingsFormValues => ({
    standardCost: String(settings.standardCost),
    freeThreshold: String(settings.freeThreshold),
    taxRate: ALLOWED_TAX_RATES.has(String(settings.taxRate))
        ? String(settings.taxRate)
        : String(DEFAULT_SHIPPING_SETTINGS.taxRate),
});

export const ShippingSettingsCard = () => {
    const { user } = useAuth();
    const isAdmin = user?.role?.toLowerCase() === 'admin';

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const {
        register,
        handleSubmit,
        reset,
        formState: { errors, isSubmitting, isDirty },
    } = useForm<ShippingSettingsFormValues>({
        resolver: zodResolver(shippingSettingsSchema),
        defaultValues: toFormValues(DEFAULT_SHIPPING_SETTINGS),
    });

    const loadSettings = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await settingsService.getShippingSettings();
            reset(toFormValues(data));
        } catch (err) {
            console.error('Shipping settings fetch error:', err);
            setError(getApiErrorMessage(err, 'Kargo ayarları yüklenemedi.'));
        } finally {
            setLoading(false);
        }
    }, [reset]);

    useEffect(() => {
        void loadSettings();
    }, [loadSettings]);

    const onSubmit = async (values: ShippingSettingsFormValues) => {
        if (!isAdmin) return;

        try {
            const updated = await settingsService.updateShippingSettings({
                standardCost: parseNumericInput(values.standardCost),
                freeThreshold: parseNumericInput(values.freeThreshold),
                taxRate: Number(values.taxRate) as ShippingTaxRate,
            });
            reset(toFormValues(updated));
            toast.success('Kargo ayarları güncellendi.', {
                className: 'font-medium',
            });
        } catch (err) {
            console.error('Shipping settings save error:', err);
            toast.error(getApiErrorMessage(err, 'Kargo ayarları güncellenemedi.'), {
                className: 'font-medium',
            });
        }
    };

    return (
        <section
            id="kargo-ayarlari"
            className="bg-white rounded-2xl border border-zinc-200/80 shadow-sm overflow-hidden scroll-mt-6"
        >
            <div className="bg-zinc-50/50 border-b border-zinc-100 px-4 sm:px-6 py-4 flex items-center gap-2.5">
                <Truck className="w-5 h-5 text-zinc-400 shrink-0" />
                <div className="min-w-0">
                    <h3 className="text-[15px] font-bold text-zinc-900">Kargo Ayarları</h3>
                    <p className="text-xs text-zinc-500 mt-0.5">
                        Kargo ücreti KDV dahildir.
                    </p>
                </div>
            </div>

            {loading ? (
                <div className="p-6 flex items-center justify-center gap-3 h-36">
                    <Loader2 className="w-5 h-5 animate-spin text-zinc-900" />
                    <span className="text-sm font-medium text-zinc-500">
                        Kargo ayarları yükleniyor...
                    </span>
                </div>
            ) : error ? (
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
                        onClick={() => void loadSettings()}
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
                                    Kargo ayarlarını yalnızca yönetici (admin) yetkisine sahip kullanıcılar değiştirebilir.
                                </p>
                            </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5">
                            <Input
                                id="shipping-standard-cost"
                                label="Standart Kargo Ücreti (TL)"
                                type="number"
                                inputMode="decimal"
                                step="0.01"
                                min={0}
                                max={10000}
                                placeholder="29.99"
                                suffix={<span className="text-xs font-semibold text-zinc-500 pr-1">₺</span>}
                                disabled={!isAdmin || isSubmitting}
                                error={errors.standardCost?.message}
                                {...register('standardCost')}
                            />

                            <Input
                                id="shipping-free-threshold"
                                label="Ücretsiz Kargo Eşiği (TL)"
                                type="number"
                                inputMode="decimal"
                                step="0.01"
                                min={0}
                                max={1000000}
                                placeholder="500"
                                suffix={<span className="text-xs font-semibold text-zinc-500 pr-1">₺</span>}
                                disabled={!isAdmin || isSubmitting}
                                error={errors.freeThreshold?.message}
                                {...register('freeThreshold')}
                            />

                            <Select
                                id="shipping-tax-rate"
                                label="Kargo KDV Oranı"
                                options={TAX_RATE_SELECT_OPTIONS}
                                disabled={!isAdmin || isSubmitting}
                                error={errors.taxRate?.message}
                                {...register('taxRate')}
                            />
                        </div>

                        <p className="text-xs text-zinc-500">
                            Kargo ücreti KDV dahildir. Sepet tutarı ücretsiz kargo eşiğine ulaştığında kargo ücretsiz uygulanır.
                        </p>
                    </div>

                    <div className="px-4 sm:px-6 py-4 bg-zinc-50 border-t border-zinc-200/80 flex flex-col sm:flex-row sm:justify-end">
                        <Button
                            type="submit"
                            className="w-full sm:w-auto font-semibold shadow-sm"
                            icon={<Save className="w-4 h-4" />}
                            loading={isSubmitting}
                            disabled={!isAdmin || isSubmitting || !isDirty}
                        >
                            Kargo Ayarlarını Kaydet
                        </Button>
                    </div>
                </form>
            )}
        </section>
    );
};
