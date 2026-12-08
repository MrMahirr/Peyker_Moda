import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { ImageUpload } from '@/components/shared/ImageUpload';
import { Store, MapPin, Phone, Mail, Save, Loader2, AlertCircle } from 'lucide-react';
import { settingsService } from '../services/settings.service';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/PageHeader';
import { SettingsTabs } from '../components/SettingsTabs';
import { TaxSettingsCard } from './TaxSettingsCard';
import { ShippingSettingsCard } from './ShippingSettingsCard';
import { PaymentSettingsCard } from './PaymentSettingsCard';
import { CompanyInfoCard } from './CompanyInfoCard';

type UploadedImageItem = string | { url?: string };

interface StoreSettingsForm {
    storeName: string;
    storeAddress: string;
    storePhone: string;
    storeEmail: string;
    storeLogo: UploadedImageItem[];
    storeCoverPhoto: UploadedImageItem[];
}

export const StoreSettings = () => {
    const location = useLocation();
    const [form, setForm] = useState<StoreSettingsForm>({
        storeName: '',
        storeAddress: '',
        storePhone: '',
        storeEmail: '',
        storeLogo: [],
        storeCoverPhoto: [],
    });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        let isMounted = true;

        const loadSettings = async () => {
            try {
                const data = await settingsService.getSettings();
                if (isMounted) {
                    setForm({
                        storeName: data.storeName || '',
                        storeAddress: data.storeAddress || '',
                        storePhone: data.storePhone || '',
                        storeEmail: data.storeEmail || '',
                        storeLogo: data.storeLogo ? [data.storeLogo] : [],
                        storeCoverPhoto: data.storeCoverPhoto ? [data.storeCoverPhoto] : [],
                    });
                    setError(false);
                }
            } catch (err) {
                console.error('Settings fetch error:', err);
                if (isMounted) {
                    setError(true);
                    toast.error('Mağaza ayarları yüklenemedi.', { className: 'font-medium' });
                }
            } finally {
                if (isMounted) {
                    setLoading(false);
                }
            }
        };

        loadSettings();
        return () => {
            isMounted = false;
        };
    }, []);

    useEffect(() => {
        if (
            !loading &&
            (location.hash === '#vergi-ayarlari' || location.hash === '#sirket-kunyesi')
        ) {
            document
                .getElementById(location.hash.slice(1))
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }, [loading, location.hash]);

    const handleSave = async () => {
        setSaving(true);
        try {
            const extractUrl = (images: UploadedImageItem[]) => {
                if (!images || images.length === 0) return '';
                const img = images[0];
                return typeof img === 'string' ? img : img.url || '';
            };

            const updated = await settingsService.updateSettings({
                storeName: form.storeName,
                storeAddress: form.storeAddress,
                storePhone: form.storePhone,
                storeEmail: form.storeEmail,
                storeLogo: extractUrl(form.storeLogo),
                storeCoverPhoto: extractUrl(form.storeCoverPhoto),
            });
            setForm({
                storeName: updated.storeName || '',
                storeAddress: updated.storeAddress || '',
                storePhone: updated.storePhone || '',
                storeEmail: updated.storeEmail || '',
                storeLogo: updated.storeLogo ? [updated.storeLogo] : [],
                storeCoverPhoto: updated.storeCoverPhoto ? [updated.storeCoverPhoto] : [],
            });
            toast.success('Ayarlar kaydedildi.', { className: 'font-medium' });
        } catch (err) {
            console.error('Settings save error:', err);
            toast.error('Ayarlar kaydedilemedi.', { className: 'font-medium' });
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="space-y-6 max-w-4xl min-w-0">
            <PageHeader
                title="Mağaza Ayarları"
                subtitle="Sistem üzerindeki genel mağaza bilgilerinizi yönetin."
            />

            <SettingsTabs />

            <CompanyInfoCard />

            {loading ? (
                <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-sm flex items-center justify-center h-64 gap-3">
                    <Loader2 className="w-5 h-5 animate-spin text-zinc-900" />
                    <span className="text-sm font-medium text-zinc-500">Ayarlar yükleniyor...</span>
                </div>
            ) : error ? (
                <div className="bg-white rounded-2xl border border-red-200 shadow-sm p-6 flex items-center gap-3 text-red-700">
                    <AlertCircle className="w-5 h-5 shrink-0" />
                    <span className="text-sm font-medium">Mağaza ayarları yüklenirken bir hata oluştu.</span>
                </div>
            ) : (
                <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-sm overflow-hidden">
                    <div className="bg-zinc-50/50 border-b border-zinc-100 px-4 sm:px-6 py-4 flex items-center gap-2.5">
                        <Store className="w-5 h-5 text-zinc-400 shrink-0" />
                        <h3 className="text-[15px] font-bold text-zinc-900">Temel Bilgiler</h3>
                    </div>

                    <div className="p-4 sm:p-6 space-y-6">
                        <Input
                            label="Mağaza Adı"
                            placeholder="Peyker Moda"
                            value={form.storeName}
                            onChange={(e) => setForm((prev) => ({ ...prev, storeName: e.target.value }))}
                        />

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-2 min-w-0">
                                <label className="block text-sm font-medium text-zinc-700">Mağaza Logosu</label>
                                <ImageUpload
                                    maxFiles={1}
                                    value={form.storeLogo}
                                    onChange={(val) => setForm((prev) => ({ ...prev, storeLogo: val }))}
                                />
                            </div>

                            <div className="space-y-2 min-w-0">
                                <label className="block text-sm font-medium text-zinc-700">Mağaza Kapak Fotoğrafı</label>
                                <ImageUpload
                                    maxFiles={1}
                                    value={form.storeCoverPhoto}
                                    onChange={(val) => setForm((prev) => ({ ...prev, storeCoverPhoto: val }))}
                                />
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label
                                htmlFor="store-address"
                                className="text-sm font-medium text-zinc-700 flex items-center gap-1.5"
                            >
                                <MapPin className="w-4 h-4 text-zinc-400" />
                                Adres
                            </label>
                            <Textarea
                                id="store-address"
                                placeholder="Açık adres bilgilerini buraya giriniz..."
                                value={form.storeAddress}
                                onChange={(e) => setForm((prev) => ({ ...prev, storeAddress: e.target.value }))}
                            />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                            <Input
                                label={
                                    <span className="inline-flex items-center gap-1.5">
                                        <Phone className="w-3.5 h-3.5 text-zinc-400" />
                                        Telefon
                                    </span>
                                }
                                id="store-phone"
                                placeholder="+90 555 555 55 55"
                                value={form.storePhone}
                                onChange={(e) => setForm((prev) => ({ ...prev, storePhone: e.target.value }))}
                            />
                            <Input
                                label={
                                    <span className="inline-flex items-center gap-1.5">
                                        <Mail className="w-3.5 h-3.5 text-zinc-400" />
                                        E-posta
                                    </span>
                                }
                                id="store-email"
                                type="email"
                                placeholder="info@peykermoda.com"
                                value={form.storeEmail}
                                onChange={(e) => setForm((prev) => ({ ...prev, storeEmail: e.target.value }))}
                            />
                        </div>
                    </div>

                    <div className="px-4 sm:px-6 py-4 bg-zinc-50 border-t border-zinc-200/80 flex flex-col sm:flex-row sm:justify-end">
                        <Button
                            className="w-full sm:w-auto font-semibold shadow-sm"
                            icon={<Save className="w-4 h-4" />}
                            onClick={handleSave}
                            loading={saving}
                        >
                            Değişiklikleri Kaydet
                        </Button>
                    </div>
                </div>
            )}

            <TaxSettingsCard />
            <ShippingSettingsCard />
            <PaymentSettingsCard />
        </div>
    );
};
