import { useCallback, useEffect, useState } from 'react';
import {
    CreditCard,
    Save,
    Loader2,
    Lock,
    AlertCircle,
    RefreshCcw,
    Info,
    Copy,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/utils';
import { getApiErrorMessage } from '@/utils/apiError';
import api from '@/lib/axios';
import {
    DEFAULT_PAYMENT_PROVIDER,
    getPaytrCallbackUrl,
    getPaymentProviderLabel,
    PAYMENT_PROVIDER_ENV_KEYS,
    PAYMENT_PROVIDER_KEYS,
} from '../../sales/payments/paymentProviders';
import {
    settingsService,
    type PaymentProviderKey,
    type PaymentSettings,
} from '../services/settings.service';

const FALLBACK_PROVIDERS: PaymentSettings['availableProviders'] = PAYMENT_PROVIDER_KEYS.map((key) => ({
    key,
    label: getPaymentProviderLabel(key),
    configured: false,
}));

export const PaymentSettingsCard = () => {
    const { user } = useAuth();
    const isAdmin = user?.role?.toLowerCase() === 'admin';

    const [serverSettings, setServerSettings] = useState<PaymentSettings | null>(null);
    const [cardEnabled, setCardEnabled] = useState(false);
    const [activeProvider, setActiveProvider] = useState<PaymentProviderKey>(DEFAULT_PAYMENT_PROVIDER);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const loadSettings = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await settingsService.getPaymentSettings();
            setServerSettings(data);
            setCardEnabled(Boolean(data.cardEnabled));
            setActiveProvider(data.activeProvider || DEFAULT_PAYMENT_PROVIDER);
        } catch (err) {
            console.error('Payment settings fetch error:', err);
            setError(getApiErrorMessage(err, 'Ödeme ayarları yüklenemedi.'));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadSettings();
    }, [loadSettings]);

    const providers =
        serverSettings?.availableProviders && serverSettings.availableProviders.length > 0
            ? serverSettings.availableProviders
            : FALLBACK_PROVIDERS;

    const selectedProvider =
        providers.find((provider) => provider.key === activeProvider) ?? providers[0];
    const isProviderConfigured = Boolean(selectedProvider?.configured);
    const selectedProviderKey = selectedProvider?.key ?? activeProvider;
    const requiredEnvironmentKeys = PAYMENT_PROVIDER_ENV_KEYS[selectedProviderKey] ?? [];
    const paytrCallbackUrl = getPaytrCallbackUrl(api.defaults.baseURL ?? '', window.location.origin);

    const isDirty =
        serverSettings !== null &&
        (cardEnabled !== serverSettings.cardEnabled ||
            activeProvider !== serverSettings.activeProvider);

    const effectiveCardAvailable = isDirty
        ? cardEnabled && isProviderConfigured
        : Boolean(serverSettings?.cardPaymentAvailable);

    const closedReason = !cardEnabled && !isProviderConfigured
        ? 'kartla ödeme kapalı ve API anahtarları eksik'
        : !cardEnabled
          ? 'kartla ödeme ayarı kapalı'
          : 'API anahtarları eksik';

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!isAdmin || saving) return;

        setSaving(true);
        try {
            const updated = await settingsService.updatePaymentSettings({
                cardEnabled,
                activeProvider,
            });
            setServerSettings(updated);
            setCardEnabled(Boolean(updated.cardEnabled));
            setActiveProvider(updated.activeProvider || DEFAULT_PAYMENT_PROVIDER);
            toast.success('Ödeme ayarları güncellendi.', {
                className: 'font-medium',
            });
        } catch (err) {
            console.error('Payment settings save error:', err);
            toast.error(getApiErrorMessage(err, 'Ödeme ayarları güncellenemedi.'), {
                className: 'font-medium',
            });
        } finally {
            setSaving(false);
        }
    };

    const copyPaytrCallbackUrl = async () => {
        try {
            await navigator.clipboard.writeText(paytrCallbackUrl);
            toast.success('Bildirim URL’si kopyalandı.');
        } catch {
            toast.error('Bildirim URL’si kopyalanamadı.');
        }
    };

    return (
        <section
            id="odeme-ayarlari"
            className="bg-white rounded-2xl border border-zinc-200/80 shadow-sm overflow-hidden scroll-mt-6"
        >
            <div className="bg-zinc-50/50 border-b border-zinc-100 px-4 sm:px-6 py-4 flex items-center gap-2.5">
                <CreditCard className="w-5 h-5 text-zinc-400 shrink-0" />
                <div className="min-w-0">
                    <h3 className="text-[15px] font-bold text-zinc-900">Ödeme Ayarları</h3>
                    <p className="text-xs text-zinc-500 mt-0.5">
                        Online mağazada kartla ödeme ve ödeme sağlayıcısı durumunu yönetin.
                    </p>
                </div>
            </div>

            {loading ? (
                <div className="p-6 flex items-center justify-center gap-3 h-36">
                    <Loader2 className="w-5 h-5 animate-spin text-zinc-900" />
                    <span className="text-sm font-medium text-zinc-500">
                        Ödeme ayarları yükleniyor...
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
                <form onSubmit={(e) => void handleSubmit(e)} noValidate>
                    <div className="p-4 sm:p-6 space-y-5">
                        {!isAdmin && (
                            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200/80 bg-amber-50 px-3.5 py-3 text-xs text-amber-800">
                                <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                                <p className="font-medium leading-relaxed">
                                    Ödeme ayarlarını yalnızca yönetici (admin) yetkisine sahip kullanıcılar değiştirebilir.
                                </p>
                            </div>
                        )}

                        <div className="flex items-center justify-between gap-4 rounded-xl border border-zinc-200/80 bg-zinc-50/60 px-4 py-3.5 min-h-11">
                            <div className="min-w-0">
                                <label
                                    htmlFor="payment-card-enabled"
                                    className="block text-sm font-semibold text-zinc-900 cursor-pointer"
                                >
                                    Kartla ödeme
                                </label>
                                <p className="text-xs text-zinc-500 mt-0.5">
                                    Online mağazada kredi/banka kartı ile ödeme seçeneğini etkinleştirir.
                                </p>
                            </div>
                            <button
                                id="payment-card-enabled"
                                type="button"
                                role="switch"
                                aria-checked={cardEnabled}
                                aria-label="Kartla ödeme"
                                disabled={!isAdmin || saving}
                                onClick={() => setCardEnabled((prev) => !prev)}
                                className="inline-flex min-h-11 min-w-12 shrink-0 items-center justify-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2 disabled:opacity-50"
                            >
                                <span
                                    aria-hidden="true"
                                    className={cn(
                                        'relative inline-flex h-7 w-12 items-center rounded-full p-0.5 motion-safe:transition-colors',
                                        cardEnabled ? 'bg-emerald-600' : 'bg-zinc-300',
                                    )}
                                >
                                    <span
                                        className={cn(
                                            'inline-block h-6 w-6 rounded-full bg-white shadow-sm motion-safe:transition-transform',
                                            cardEnabled ? 'translate-x-5' : 'translate-x-0',
                                        )}
                                    />
                                </span>
                            </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5 items-end">
                            <Select
                                id="payment-active-provider"
                                label="Aktif Sağlayıcı"
                                value={activeProvider}
                                onChange={(e) =>
                                    setActiveProvider(e.target.value as PaymentProviderKey)
                                }
                                disabled={!isAdmin || saving}
                                options={providers.map((provider) => ({
                                    value: provider.key,
                                    label: provider.label,
                                }))}
                            />

                            <div className="space-y-1.5">
                                <span className="block text-sm font-medium text-zinc-700">
                                    Sağlayıcı Durumu
                                </span>
                                <div className="min-h-11 sm:min-h-10 flex items-center">
                                    {isProviderConfigured ? (
                                        <Badge variant="success" dot>
                                            Yapılandırıldı
                                        </Badge>
                                    ) : (
                                        <Badge variant="warning" dot>
                                            API anahtarları eksik
                                        </Badge>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="space-y-3">
                            {!isProviderConfigured && (
                                <div className="flex items-start gap-2.5 rounded-xl border border-amber-200/80 bg-amber-50 px-3.5 py-3 text-xs text-amber-900">
                                    <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                                    <div className="space-y-1.5 min-w-0">
                                        <p className="font-semibold">
                                            {getPaymentProviderLabel(selectedProviderKey)} için sunucu ortam değişkenleri gerekli:
                                        </p>
                                        <p className="font-mono break-words">
                                            {requiredEnvironmentKeys.join(' · ')}
                                        </p>
                                    </div>
                                </div>
                            )}
                            {selectedProviderKey === 'paytr' && (
                                <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50/60 px-3.5 py-3 text-xs text-zinc-700">
                                    <span className="font-medium shrink-0">Bildirim URL’si:</span>
                                    <code className="min-w-0 break-all">{paytrCallbackUrl}</code>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="min-h-11 w-full sm:w-auto sm:min-h-9"
                                        aria-label="Bildirim URL'sini kopyala"
                                        icon={<Copy className="h-4 w-4" />}
                                        onClick={() => void copyPaytrCallbackUrl()}
                                    >
                                        Kopyala
                                    </Button>
                                </div>
                            )}
                            <p className="text-xs text-zinc-500 leading-relaxed">
                                Sağlayıcı değişikliği yalnızca yeni ödemeleri etkiler; açık ödeme denemeleri başladıkları sağlayıcıda tamamlanır.
                            </p>
                        </div>

                        <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/60 px-4 py-3.5 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-zinc-600">
                                    Mağaza Durumu
                                </span>
                                <div className="flex flex-wrap items-center gap-2">
                                    {effectiveCardAvailable ? (
                                        <Badge variant="success" dot>
                                            Mağazada kartla ödeme açık
                                        </Badge>
                                    ) : (
                                        <Badge
                                            variant={cardEnabled && !isProviderConfigured ? 'warning' : 'neutral'}
                                            dot
                                        >
                                            Mağazada kartla ödeme kapalı ({closedReason})
                                        </Badge>
                                    )}
                                    {isDirty && (
                                        <Badge variant="info">Kaydedilmedi</Badge>
                                    )}
                                </div>
                            </div>

                            {cardEnabled && !isProviderConfigured && (
                                <div className="flex items-start gap-2 pt-1 text-xs text-amber-800">
                                    <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                                    <p className="leading-relaxed">
                                        Sağlayıcı API anahtarları eksik olsa da bu tercih kaydedilebilir; ancak anahtarlar tanımlanana kadar mağazada kartla ödeme kapalı kalır.
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="px-4 sm:px-6 py-4 bg-zinc-50 border-t border-zinc-200/80 flex flex-col sm:flex-row sm:justify-end">
                        <Button
                            type="submit"
                            className="w-full sm:w-auto font-semibold shadow-sm"
                            icon={<Save className="w-4 h-4" />}
                            loading={saving}
                            disabled={!isAdmin || saving || !isDirty}
                        >
                            Ödeme Ayarlarını Kaydet
                        </Button>
                    </div>
                </form>
            )}
        </section>
    );
};
