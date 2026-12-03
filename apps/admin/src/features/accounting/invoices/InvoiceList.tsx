import { useEffect, useState, useCallback, useMemo } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Search, Plus, Loader2, AlertCircle, RefreshCcw } from 'lucide-react';
import { toast } from 'sonner';
import { swal } from '@/utils/swal';
import {
    invoicesService,
    type Invoice,
    downloadInvoicePdf,
} from '../services/invoices.service';
import { InvoiceModal } from './InvoiceModal';
import { InvoiceDetailModal } from './InvoiceDetailModal';
import { InvoiceTable } from './InvoiceTable';

export const InvoiceList = () => {
    const [invoices, setInvoices] = useState<Invoice[]>([]);
    const [loading, setLoading] = useState(true);
    const [hasError, setHasError] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [downloading, setDownloading] = useState<string | null>(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);

    const loadInvoices = useCallback(async () => {
        try {
            const data = await invoicesService.getAll({ limit: 50 });
            setInvoices(data || []);
            setHasError(false);
        } catch (err) {
            console.error('Invoices fetch error:', err);
            setHasError(true);
            toast.error('Faturalar yüklenemedi');
        } finally {
            setLoading(false);
        }
    }, []);

    const refreshInvoices = useCallback(() => {
        setLoading(true);
        setHasError(false);
        void loadInvoices();
    }, [loadInvoices]);

    useEffect(() => {
        void loadInvoices();
    }, [loadInvoices]);

    const handleDownload = useCallback(async (invoice: Invoice) => {
        setDownloading(invoice.id);
        try {
            await downloadInvoicePdf(invoice.id, invoice.invoiceNumber);
            toast.success('Fatura PDF olarak indirildi');
        } catch {
            toast.error('PDF indirilemedi');
        } finally {
            setDownloading(null);
        }
    }, []);

    const handleMarkPaid = useCallback(
        async (id: string) => {
            try {
                await invoicesService.markAsPaid(id);
                toast.success('Fatura tahsil edildi');
                refreshInvoices();
            } catch {
                toast.error('İşlem başarısız');
            }
        },
        [refreshInvoices],
    );

    const handleDelete = useCallback(
        async (id: string) => {
            const result = await swal.fire({
                title: 'Faturayı Sil',
                text: 'Bu işlemi (faturayı) silmek/iptal etmek istediğinize emin misiniz? Bu işlem geri alınamaz!',
                icon: 'warning',
                showCancelButton: true,
                confirmButtonText: 'Evet, Sil',
                cancelButtonText: 'Vazgeç',
                customClass: {
                    popup: 'rounded-xl shadow-xl border border-zinc-200 bg-white text-zinc-900',
                    title: 'text-zinc-900 font-bold',
                    htmlContainer: 'text-zinc-500',
                    confirmButton:
                        'bg-red-600 text-white font-medium px-4 py-2 rounded-lg hover:bg-red-700 focus:ring-4 focus:ring-red-100 motion-safe:transition-all mx-2',
                    cancelButton:
                        'bg-zinc-100 text-zinc-600 font-medium px-4 py-2 rounded-lg hover:bg-zinc-200 focus:ring-4 focus:ring-zinc-100 motion-safe:transition-all mx-2',
                },
            });

            if (result.isConfirmed) {
                try {
                    await invoicesService.cancel(id);
                    toast.success('Fatura silindi/iptal edildi');
                    refreshInvoices();
                } catch {
                    toast.error('Silme işlemi başarısız');
                }
            }
        },
        [refreshInvoices],
    );

    const filteredData = useMemo(
        () =>
            invoices.filter((i) => {
                const query = searchTerm.toLowerCase();
                return (
                    i.invoiceNumber.toLowerCase().includes(query) ||
                    (i.customer &&
                        `${i.customer.firstName} ${i.customer.lastName}`
                            .toLowerCase()
                            .includes(query)) ||
                    (i.customerName && i.customerName.toLowerCase().includes(query))
                );
            }),
        [invoices, searchTerm],
    );

    if (loading && invoices.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center h-64 gap-3 p-6">
                <Loader2 className="w-8 h-8 animate-spin text-zinc-900" />
                <p className="text-sm font-medium text-zinc-500">Faturalar yükleniyor...</p>
            </div>
        );
    }

    return (
        <div className="p-4 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                <h3 className="font-semibold text-base sm:text-lg text-zinc-900 tracking-tight">
                    Fatura Listesi
                </h3>
                <Button
                    type="button"
                    variant="primary"
                    icon={<Plus className="w-4 h-4" />}
                    onClick={() => setIsModalOpen(true)}
                    className="w-full sm:w-auto"
                >
                    Yeni Fatura Kes
                </Button>
            </div>

            <div className="bg-zinc-50 p-2.5 sm:p-3 rounded-xl border border-zinc-200/80">
                <div className="w-full sm:max-w-md">
                    <Input
                        icon={<Search className="h-4 w-4" />}
                        placeholder="Fatura no veya müşteri ara..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        aria-label="Fatura no veya müşteri ara"
                    />
                </div>
            </div>

            {hasError && invoices.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 py-12 px-4 text-center rounded-xl border border-red-200 bg-red-50/50">
                    <AlertCircle className="h-6 w-6 text-red-600" />
                    <p className="text-sm font-semibold text-red-700">Faturalar yüklenemedi.</p>
                    <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={refreshInvoices}
                        icon={<RefreshCcw className="h-4 w-4" />}
                    >
                        Tekrar Dene
                    </Button>
                </div>
            ) : (
                <InvoiceTable
                    data={filteredData}
                    downloadingId={downloading}
                    onView={setSelectedInvoice}
                    onDownload={(inv) => void handleDownload(inv)}
                    onMarkPaid={(id) => void handleMarkPaid(id)}
                    onDelete={(id) => void handleDelete(id)}
                />
            )}

            <InvoiceDetailModal
                invoice={selectedInvoice}
                isOpen={selectedInvoice !== null}
                isDownloading={selectedInvoice ? downloading === selectedInvoice.id : false}
                onClose={() => setSelectedInvoice(null)}
                onDownload={(inv) => void handleDownload(inv)}
            />

            <InvoiceModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onSuccess={refreshInvoices}
            />
        </div>
    );
};
