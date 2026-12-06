import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import {
    Building2,
    Save,
    Loader2,
    Lock,
    AlertCircle,
    AlertTriangle,
    RefreshCcw,
    Phone,
    MapPin,
    Briefcase,
    Truck,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { useAuth } from '@/context/AuthContext';
import { getApiErrorMessage } from '@/utils/apiError';
import {
    COMPANY_FIELD_LABELS,
    DEFAULT_COMPANY_INFO,
    settingsService,
    type CompanyInfo,
} from '../services/settings.service';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TAX_NUMBER_REGEX = /^\d{10}$/;
const MERSIS_NO_REGEX = /^\d{16}$/;
const NO_ANGLE_BRACKETS_REGEX = /^[^<>]*$/;
const ANGLE_BRACKET_ERROR_MESSAGE = 'Künye alanlarında < ve > karakterleri kullanılamaz.';

const FIELD_MAX_LENGTH = 200;
const RETURN_SHIPPING_POLICY_MAX_LENGTH = 300;
const ADDRESS_MAX_LENGTH = 500;

const shortTextField = (label: string) =>
    z
        .string()
        .trim()
        .regex(NO_ANGLE_BRACKETS_REGEX, ANGLE_BRACKET_ERROR_MESSAGE)
        .max(FIELD_MAX_LENGTH, `${label} en fazla ${FIELD_MAX_LENGTH} karakter olabilir.`);

const returnPolicyTextField = (label: string) =>
    z
        .string()
        .trim()
        .regex(NO_ANGLE_BRACKETS_REGEX, ANGLE_BRACKET_ERROR_MESSAGE)
        .max(
            RETURN_SHIPPING_POLICY_MAX_LENGTH,
            `${label} en fazla ${RETURN_SHIPPING_POLICY_MAX_LENGTH} karakter olabilir.`,
        );

const addressTextField = (label: string) =>
    z
        .string()
        .trim()
        .regex(NO_ANGLE_BRACKETS_REGEX, ANGLE_BRACKET_ERROR_MESSAGE)
        .max(ADDRESS_MAX_LENGTH, `${label} en fazla ${ADDRESS_MAX_LENGTH} karakter olabilir.`);

const companyInfoSchema = z.object({
    legalName: shortTextField('Ticari ünvan'),
    tradeName: shortTextField('Marka adı'),
    mersisNo: shortTextField('MERSİS numarası').refine(
        (val) => val === '' || MERSIS_NO_REGEX.test(val),
        { message: 'MERSİS numarası 16 haneli rakam olmalıdır.' },
    ),
    taxOffice: shortTextField('Vergi dairesi'),
    taxNumber: shortTextField('Vergi numarası').refine(
        (val) => val === '' || TAX_NUMBER_REGEX.test(val),
        { message: 'Vergi numarası 10 haneli rakam olmalıdır.' },
    ),
    tradeRegistryNo: shortTextField('Ticaret sicil numarası'),
    address: addressTextField('Açık adres'),
    city: shortTextField('Şehir'),
    district: shortTextField('İlçe'),
    postalCode: shortTextField('Posta kodu'),
    phone: shortTextField('Telefon'),
    email: shortTextField('E-posta adresi').refine(
        (val) => val === '' || EMAIL_REGEX.test(val),
        { message: 'Geçerli bir e-posta adresi giriniz.' },
    ),
    kepAddress: shortTextField('KEP adresi').refine(
        (val) => val === '' || EMAIL_REGEX.test(val),
        { message: 'Geçerli bir KEP adresi giriniz.' },
    ),
    returnAddress: addressTextField('İade adresi'),
    customerServiceHours: shortTextField('Müşteri hizmetleri saatleri'),
    websiteUrl: shortTextField('Web sitesi'),
    cargoCompany: shortTextField('Anlaşmalı kargo firması'),
    returnShippingPolicy: returnPolicyTextField('İade kargo koşulu'),
});

type CompanyInfoFormValues = z.infer<typeof companyInfoSchema>;

const toFormValues = (info: CompanyInfo): CompanyInfoFormValues => ({
    legalName: info.legalName ?? '',
    tradeName: info.tradeName ?? '',
    mersisNo: info.mersisNo ?? '',
    taxOffice: info.taxOffice ?? '',
    taxNumber: info.taxNumber ?? '',
    tradeRegistryNo: info.tradeRegistryNo ?? '',
    address: info.address ?? '',
    city: info.city ?? '',
    district: info.district ?? '',
    postalCode: info.postalCode ?? '',
    phone: info.phone ?? '',
    email: info.email ?? '',
    kepAddress: info.kepAddress ?? '',
    returnAddress: info.returnAddress ?? '',
    customerServiceHours: info.customerServiceHours ?? '',
    websiteUrl: info.websiteUrl ?? '',
    cargoCompany: info.cargoCompany ?? '',
    returnShippingPolicy: info.returnShippingPolicy ?? '',
});

export const CompanyInfoCard = () => {
    const { user } = useAuth();
    const isAdmin = user?.role?.toLowerCase() === 'admin';

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [completeness, setCompleteness] = useState<{
        isComplete: boolean;
        missingFields: string[];
    }>({
        isComplete: DEFAULT_COMPANY_INFO.isComplete,
        missingFields: DEFAULT_COMPANY_INFO.missingFields,
    });

    const {
        register,
        handleSubmit,
        reset,
        formState: { errors, isSubmitting, isDirty },
    } = useForm<CompanyInfoFormValues>({
        resolver: zodResolver(companyInfoSchema),
        defaultValues: toFormValues(DEFAULT_COMPANY_INFO),
    });

    const loadCompanyInfo = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await settingsService.getCompanyInfo();
            reset(toFormValues(data));
            setCompleteness({
                isComplete: Boolean(data.isComplete),
                missingFields: Array.isArray(data.missingFields) ? data.missingFields : [],
            });
        } catch (err) {
            console.error('Company info fetch error:', err);
            setError(getApiErrorMessage(err, 'Şirket künyesi yüklenemedi.'));
        } finally {
            setLoading(false);
        }
    }, [reset]);

    useEffect(() => {
        void loadCompanyInfo();
    }, [loadCompanyInfo]);

    const onSubmit = async (values: CompanyInfoFormValues) => {
        if (!isAdmin) return;

        try {
            const updated = await settingsService.updateCompanyInfo(values);
            reset(toFormValues(updated));
            setCompleteness({
                isComplete: Boolean(updated.isComplete),
                missingFields: Array.isArray(updated.missingFields) ? updated.missingFields : [],
            });
            toast.success('Şirket künyesi güncellendi.', {
                className: 'font-medium',
            });
        } catch (err) {
            console.error('Company info save error:', err);
            toast.error(getApiErrorMessage(err, 'Şirket künyesi güncellenemedi.'), {
                className: 'font-medium',
            });
        }
    };

    const missingLabels = completeness.missingFields.map(
        (field) => COMPANY_FIELD_LABELS[field] ?? field,
    );

    return (
        <section
            id="sirket-kunyesi"
            className="bg-white rounded-2xl border border-zinc-200/80 shadow-sm overflow-hidden scroll-mt-6"
        >
            <div className="bg-zinc-50/50 border-b border-zinc-100 px-4 sm:px-6 py-4 flex items-center gap-2.5">
                <Building2 className="w-5 h-5 text-zinc-400 shrink-0" />
                <div className="min-w-0">
                    <h3 className="text-[15px] font-bold text-zinc-900">Şirket Künyesi</h3>
                    <p className="text-xs text-zinc-500 mt-0.5">
                        Yasal sayfalar, mesafeli satış sözleşmesi ve sipariş e-postalarında kullanılan resmi satıcı bilgileri.
                    </p>
                </div>
            </div>

            {loading ? (
                <div className="p-6 flex items-center justify-center gap-3 h-40">
                    <Loader2 className="w-5 h-5 animate-spin text-zinc-900" />
                    <span className="text-sm font-medium text-zinc-500">
                        Şirket künyesi yükleniyor...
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
                        onClick={() => void loadCompanyInfo()}
                    >
                        Tekrar Dene
                    </Button>
                </div>
            ) : (
                <form onSubmit={handleSubmit(onSubmit)} noValidate>
                    <div className="p-4 sm:p-6 space-y-6">
                        {!completeness.isComplete && (
                            <div
                                role="alert"
                                className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 text-red-800"
                            >
                                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
                                <div className="space-y-1 text-xs leading-relaxed">
                                    <p className="font-semibold text-red-900">
                                        Şirket künyesi tamamlanmadan mağaza sipariş kabul etmez. Yasal sayfalar ve ödeme kuruluşu başvurusu için de zorunludur.
                                    </p>
                                    {missingLabels.length > 0 && (
                                        <p className="text-red-700">
                                            Eksik alanlar: <span className="font-medium">{missingLabels.join(', ')}</span>
                                        </p>
                                    )}
                                </div>
                            </div>
                        )}

                        {!isAdmin && (
                            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200/80 bg-amber-50 px-3.5 py-3 text-xs text-amber-800">
                                <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                                <p className="font-medium leading-relaxed">
                                    Şirket künyesini yalnızca yönetici (admin) yetkisine sahip kullanıcılar değiştirebilir.
                                </p>
                            </div>
                        )}

                        {/* Ticari Bilgiler */}
                        <div className="space-y-4">
                            <div className="flex items-center gap-2 pb-1 border-b border-zinc-100">
                                <Briefcase className="w-4 h-4 text-zinc-400" />
                                <h4 className="text-sm font-semibold text-zinc-900">Ticari Bilgiler</h4>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
                                <Input
                                    id="company-legal-name"
                                    label="Ticari Ünvan *"
                                    placeholder="Peyker Moda Tekstil Ltd. Şti."
                                    maxLength={FIELD_MAX_LENGTH}
                                    disabled={!isAdmin || isSubmitting}
                                    error={errors.legalName?.message}
                                    {...register('legalName')}
                                />

                                <Input
                                    id="company-trade-name"
                                    label="Marka / İşletme Adı"
                                    placeholder="Peyker Moda"
                                    maxLength={FIELD_MAX_LENGTH}
                                    disabled={!isAdmin || isSubmitting}
                                    error={errors.tradeName?.message}
                                    {...register('tradeName')}
                                />

                                <Input
                                    id="company-tax-office"
                                    label="Vergi Dairesi *"
                                    placeholder="Kadıköy Vergi Dairesi"
                                    maxLength={FIELD_MAX_LENGTH}
                                    disabled={!isAdmin || isSubmitting}
                                    error={errors.taxOffice?.message}
                                    {...register('taxOffice')}
                                />

                                <Input
                                    id="company-tax-number"
                                    label="Vergi Numarası (10 hane) *"
                                    placeholder="1234567890"
                                    inputMode="numeric"
                                    maxLength={10}
                                    disabled={!isAdmin || isSubmitting}
                                    error={errors.taxNumber?.message}
                                    {...register('taxNumber')}
                                />

                                <Input
                                    id="company-mersis-no"
                                    label="MERSİS Numarası (16 hane)"
                                    placeholder="0123456789012345"
                                    inputMode="numeric"
                                    maxLength={16}
                                    disabled={!isAdmin || isSubmitting}
                                    error={errors.mersisNo?.message}
                                    {...register('mersisNo')}
                                />

                                <Input
                                    id="company-trade-registry-no"
                                    label="Ticaret Sicil Numarası"
                                    placeholder="123456-5"
                                    maxLength={FIELD_MAX_LENGTH}
                                    disabled={!isAdmin || isSubmitting}
                                    error={errors.tradeRegistryNo?.message}
                                    {...register('tradeRegistryNo')}
                                />
                            </div>
                        </div>

                        {/* İletişim */}
                        <div className="space-y-4">
                            <div className="flex items-center gap-2 pb-1 border-b border-zinc-100">
                                <Phone className="w-4 h-4 text-zinc-400" />
                                <h4 className="text-sm font-semibold text-zinc-900">İletişim</h4>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
                                <Input
                                    id="company-phone"
                                    label="Telefon *"
                                    placeholder="+90 216 555 00 00"
                                    maxLength={FIELD_MAX_LENGTH}
                                    disabled={!isAdmin || isSubmitting}
                                    error={errors.phone?.message}
                                    {...register('phone')}
                                />

                                <Input
                                    id="company-email"
                                    label="E-posta *"
                                    type="email"
                                    placeholder="info@peykermoda.com"
                                    maxLength={FIELD_MAX_LENGTH}
                                    disabled={!isAdmin || isSubmitting}
                                    error={errors.email?.message}
                                    {...register('email')}
                                />

                                <Input
                                    id="company-kep-address"
                                    label="KEP Adresi"
                                    type="email"
                                    placeholder="peykermoda@hs01.kep.tr"
                                    maxLength={FIELD_MAX_LENGTH}
                                    disabled={!isAdmin || isSubmitting}
                                    error={errors.kepAddress?.message}
                                    {...register('kepAddress')}
                                />

                                <Input
                                    id="company-service-hours"
                                    label="Müşteri Hizmetleri Saatleri"
                                    placeholder="Hafta içi 09:00–18:00"
                                    maxLength={FIELD_MAX_LENGTH}
                                    disabled={!isAdmin || isSubmitting}
                                    error={errors.customerServiceHours?.message}
                                    {...register('customerServiceHours')}
                                />

                                <div className="sm:col-span-2">
                                    <Input
                                        id="company-website-url"
                                        label="Web Sitesi"
                                        placeholder="https://peykermoda.com"
                                        maxLength={FIELD_MAX_LENGTH}
                                        disabled={!isAdmin || isSubmitting}
                                        error={errors.websiteUrl?.message}
                                        {...register('websiteUrl')}
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Adresler */}
                        <div className="space-y-4">
                            <div className="flex items-center gap-2 pb-1 border-b border-zinc-100">
                                <MapPin className="w-4 h-4 text-zinc-400" />
                                <h4 className="text-sm font-semibold text-zinc-900">Adresler</h4>
                            </div>

                            <Textarea
                                id="company-address"
                                label="Açık Adres *"
                                placeholder="Merkez işletme adresini giriniz..."
                                maxLength={ADDRESS_MAX_LENGTH}
                                disabled={!isAdmin || isSubmitting}
                                error={errors.address?.message}
                                {...register('address')}
                            />

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5">
                                <Input
                                    id="company-city"
                                    label="Şehir *"
                                    placeholder="İstanbul"
                                    maxLength={FIELD_MAX_LENGTH}
                                    disabled={!isAdmin || isSubmitting}
                                    error={errors.city?.message}
                                    {...register('city')}
                                />

                                <Input
                                    id="company-district"
                                    label="İlçe"
                                    placeholder="Kadıköy"
                                    maxLength={FIELD_MAX_LENGTH}
                                    disabled={!isAdmin || isSubmitting}
                                    error={errors.district?.message}
                                    {...register('district')}
                                />

                                <Input
                                    id="company-postal-code"
                                    label="Posta Kodu"
                                    placeholder="34710"
                                    maxLength={FIELD_MAX_LENGTH}
                                    disabled={!isAdmin || isSubmitting}
                                    error={errors.postalCode?.message}
                                    {...register('postalCode')}
                                />
                            </div>

                            <Textarea
                                id="company-return-address"
                                label="İade Adresi"
                                placeholder="İade gönderileri için farklı bir adres varsa giriniz..."
                                maxLength={ADDRESS_MAX_LENGTH}
                                disabled={!isAdmin || isSubmitting}
                                error={errors.returnAddress?.message}
                                {...register('returnAddress')}
                            />
                        </div>

                        {/* Kargo ve İade Koşulları */}
                        <div className="space-y-4">
                            <div className="flex items-center gap-2 pb-1 border-b border-zinc-100">
                                <Truck className="w-4 h-4 text-zinc-400" />
                                <h4 className="text-sm font-semibold text-zinc-900">
                                    Kargo ve İade Bilgileri
                                </h4>
                            </div>

                            <Input
                                id="company-cargo-company"
                                label="Anlaşmalı Kargo Firması *"
                                placeholder="Örn: Yurtiçi Kargo / Aras Kargo"
                                maxLength={FIELD_MAX_LENGTH}
                                disabled={!isAdmin || isSubmitting}
                                error={errors.cargoCompany?.message}
                                {...register('cargoCompany')}
                            />

                            <Textarea
                                id="company-return-shipping-policy"
                                label="İade Kargo Koşulu *"
                                placeholder="Örn: Cayma hakkı kapsamındaki iadelerde anlaşmalı kargo firmamız ile gönderim ücretsizdir."
                                maxLength={RETURN_SHIPPING_POLICY_MAX_LENGTH}
                                disabled={!isAdmin || isSubmitting}
                                error={errors.returnShippingPolicy?.message}
                                {...register('returnShippingPolicy')}
                            />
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
                            Şirket Künyesini Kaydet
                        </Button>
                    </div>
                </form>
            )}
        </section>
    );
};
