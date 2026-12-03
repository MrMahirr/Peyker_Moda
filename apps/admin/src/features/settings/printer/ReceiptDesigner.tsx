import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Printer, Save, Loader2, AlertCircle, AlertTriangle, ArrowUpRight } from 'lucide-react';
import { toast } from 'sonner';
import { settingsService } from '../services/settings.service';
import { PageHeader } from '@/components/shared/PageHeader';
import { Receipt, type ReceiptLineItem } from '@/components/shared/Receipt';
import { PrintPageStyle } from '@/hooks/usePrintPageSize';
import { DEFAULT_TAX_RATE, useTaxRate } from '@/hooks/useTaxRate';
import { SettingsTabs } from '../components/SettingsTabs';

// Ayarlar sayfasındaki önizleme, POS'ta gerçekte basılan fişle birebir aynı
// bileşeni (Receipt) kullanır — böylece "Test Yazdır" gerçek çıktıyı yansıtır.
const PREVIEW_CART: ReceiptLineItem[] = [
    { id: 'preview-1', name: 'Keten Gömlek (M)', price: 450, quantity: 1, lineType: 'SALE' },
    { id: 'preview-2', name: 'Kot Pantolon (32)', price: 600, quantity: 2, lineType: 'SALE' },
];
const PREVIEW_TOTAL = PREVIEW_CART.reduce((sum, item) => sum + item.price * item.quantity, 0);

export const ReceiptDesigner = () => {
    const { taxRate, status: taxRateStatus, retry: retryTaxRate } = useTaxRate();
    const [headerText, setHeaderText] = useState('Peyker Moda');
    const [footerText, setFooterText] = useState('Teşekkür ederiz, yine bekleriz.');
    const [address, setAddress] = useState('Bağdat Cad. No:123\nKadıköy / İstanbul');
    const [phone, setPhone] = useState('(555) 123 45 67');
    const [showLogo, setShowLogo] = useState(true);
    const [logoUrl, setLogoUrl] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        let isMounted = true;

        const loadSettings = async () => {
            try {
                const data = await settingsService.getSettings();
                if (!isMounted) return;

                setHeaderText(data.receiptHeader || data.storeName || 'Peyker Moda');
                setFooterText(data.receiptFooter || 'Teşekkür ederiz, yine bekleriz.');
                setAddress(data.receiptAddress || data.storeAddress || '');
                setPhone(data.receiptPhone || data.storePhone || '');
                setShowLogo(data.receiptShowLogo ?? true);
                setLogoUrl(data.storeLogo || null);
                setError(false);
            } catch (err) {
                console.error('Receipt settings fetch error:', err);
                if (isMounted) {
                    setError(true);
                    toast.error('Yazıcı ayarları yüklenemedi.', { className: 'font-medium' });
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

    const handleSave = async () => {
        setSaving(true);
        try {
            await settingsService.updateSettings({
                receiptHeader: headerText,
                receiptFooter: footerText,
                receiptAddress: address,
                receiptPhone: phone,
                receiptShowLogo: showLogo,
            });
            toast.success('Yazıcı ayarları kaydedildi.', { className: 'font-medium' });
        } catch (err) {
            console.error('Receipt settings save error:', err);
            toast.error('Yazıcı ayarları kaydedilemedi.', { className: 'font-medium' });
        } finally {
            setSaving(false);
        }
    };

    const handlePrint = () => {
        window.print();
    };

    const receiptProps = {
        cart: PREVIEW_CART,
        total: PREVIEW_TOTAL,
        paymentMethod: 'cash',
        date: new Date(),
        receiptNo: 'PM-20260824-14907',
        barcodeValue: '26082414907',
        cashierName: 'Ahmet Yılmaz',
        headerText,
        address,
        phone,
        footerText,
        taxRate,
        taxRateStatus,
        showLogo,
        logoUrl: logoUrl || undefined,
    };

    return (
        <div className="space-y-6 min-w-0">
            <PageHeader
                title="Fiş Tasarımı"
                subtitle="Müşteri fişlerinin görünümünü ve termal yazıcı çıktılarını özelleştirin."
                actions={
                    <>
                        <Button
                            variant="secondary"
                            icon={<Printer className="w-4 h-4" />}
                            onClick={handlePrint}
                            disabled={loading}
                        >
                            Test Yazdır
                        </Button>
                        <Button
                            icon={<Save className="w-4 h-4" />}
                            onClick={handleSave}
                            loading={saving}
                            disabled={loading}
                        >
                            Kaydet
                        </Button>
                    </>
                }
            />

            <SettingsTabs />

            {loading ? (
                <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-sm flex items-center justify-center h-64 gap-3">
                    <Loader2 className="w-5 h-5 animate-spin text-zinc-900" />
                    <span className="text-sm font-medium text-zinc-500">Yazıcı ayarları yükleniyor...</span>
                </div>
            ) : error ? (
                <div className="bg-white rounded-2xl border border-red-200 shadow-sm p-6 flex items-center gap-3 text-red-700">
                    <AlertCircle className="w-5 h-5 shrink-0" />
                    <span className="text-sm font-medium">Yazıcı ayarları yüklenirken bir hata oluştu.</span>
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                    {/* Editor Settings */}
                    <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-sm overflow-hidden min-w-0">
                        <div className="px-4 sm:px-6 py-4 bg-zinc-50/50 border-b border-zinc-100">
                            <h3 className="text-[15px] font-bold text-zinc-900">Tasarım Ayarları</h3>
                        </div>

                        <div className="p-4 sm:p-6 space-y-4">
                            <Input
                                label="Başlık Metni"
                                value={headerText}
                                onChange={(e) => setHeaderText(e.target.value)}
                            />

                            <Textarea
                                label="Adres"
                                value={address}
                                onChange={(e) => setAddress(e.target.value)}
                                className="min-h-[88px]"
                            />

                            <Input
                                label="Telefon"
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                            />

                            <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div className="space-y-0.5">
                                    <p className="text-xs font-semibold text-zinc-500">KDV Oranı</p>
                                    <p className="text-sm font-bold text-zinc-900 tabular-nums">
                                        {taxRateStatus === 'loading' ? '—' : `%${taxRate}`}
                                    </p>
                                    <p className="text-xs text-zinc-500">
                                        KDV oranı Mağaza Ayarları &gt; Vergi bölümünden tek merkezden yönetilir.
                                    </p>
                                </div>
                                <Link
                                    to="/settings/general#vergi-ayarlari"
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-900 hover:text-zinc-700 underline underline-offset-4 shrink-0"
                                >
                                    KDV Ayarına Git
                                    <ArrowUpRight className="w-3.5 h-3.5" />
                                </Link>
                            </div>

                            <Input
                                label="Altbilgi Metni"
                                value={footerText}
                                onChange={(e) => setFooterText(e.target.value)}
                            />

                            <label
                                htmlFor="showLogo"
                                className="min-h-11 inline-flex items-center gap-2.5 text-sm font-medium text-zinc-700 cursor-pointer select-none"
                            >
                                <input
                                    type="checkbox"
                                    id="showLogo"
                                    checked={showLogo}
                                    onChange={(e) => setShowLogo(e.target.checked)}
                                    className="h-4 w-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900"
                                />
                                Logoyu Göster
                            </label>
                        </div>

                        <div className="px-4 sm:px-6 py-4 bg-zinc-50 border-t border-zinc-200/80 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 [&>button]:w-full sm:[&>button]:w-auto">
                            <Button
                                variant="secondary"
                                icon={<Printer className="w-4 h-4" />}
                                onClick={handlePrint}
                            >
                                Test Yazdır
                            </Button>
                            <Button
                                icon={<Save className="w-4 h-4" />}
                                onClick={handleSave}
                                loading={saving}
                            >
                                Değişiklikleri Kaydet
                            </Button>
                        </div>
                    </div>

                    {/* Live Preview - POS'ta gerçekte basılan fiş bileşeninin aynısı */}
                    <div className="bg-zinc-100 rounded-2xl border border-zinc-200/80 p-4 sm:p-6 min-w-0 space-y-3">
                        <div className="flex items-center justify-between">
                            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                                Canlı Önizleme
                            </h3>
                            <span className="text-xs text-zinc-500 font-mono">58mm Termal</span>
                        </div>
                        {taxRateStatus === 'error' && (
                            <div
                                role="status"
                                className="flex items-center justify-between gap-2 rounded-lg border border-amber-200/80 bg-amber-50/90 px-2.5 py-1.5 text-[11px] text-amber-800"
                            >
                                <span className="flex items-center gap-1.5 min-w-0 leading-snug">
                                    <AlertTriangle
                                        className="h-3.5 w-3.5 shrink-0 text-amber-600"
                                        aria-hidden="true"
                                    />
                                    <span>
                                        KDV oranı alınamadı, varsayılan %{DEFAULT_TAX_RATE} gösteriliyor
                                    </span>
                                </span>
                                <button
                                    type="button"
                                    onClick={() => void retryTaxRate()}
                                    className="shrink-0 font-semibold text-amber-900 underline underline-offset-2 hover:text-amber-700 cursor-pointer"
                                >
                                    Tekrar dene
                                </button>
                            </div>
                        )}
                        <div className="overflow-x-auto py-2 flex justify-center">
                            <div className="theme-light-surface rounded-lg shadow-md border border-zinc-200 overflow-hidden shrink-0">
                                <Receipt {...receiptProps} />
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Gerçek "Test Yazdır" çıktısı: #print-root'a portallanır */}
            {!loading &&
                createPortal(
                    <>
                        <PrintPageStyle page="receipt-58mm" />
                        <Receipt {...receiptProps} />
                    </>,
                    document.getElementById('print-root') ?? document.body,
                )}
        </div>
    );
};
