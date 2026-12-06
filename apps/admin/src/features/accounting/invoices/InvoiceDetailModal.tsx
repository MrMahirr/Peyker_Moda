import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
    AlertCircle,
    Building2,
    Calendar,
    Download,
    FileText,
    Hash,
    Loader2,
    Phone,
    RefreshCcw,
    User,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatCurrency } from '@/utils/formatters';
import {
    invoicesService,
    type Invoice,
    type InvoiceDetail,
} from '../services/invoices.service';
import { INVOICE_STATUS_MAP, formatInvoiceDate } from './invoiceConstants';

interface InvoiceDetailModalProps {
    invoice: Invoice | null;
    isOpen: boolean;
    isDownloading: boolean;
    onClose: () => void;
    onDownload: (invoice: Invoice) => void;
}

export const InvoiceDetailModal = ({
    invoice,
    isOpen,
    isDownloading,
    onClose,
    onDownload,
}: InvoiceDetailModalProps) => {
    const [detail, setDetail] = useState<InvoiceDetail | null>(null);
    const [loading, setLoading] = useState(false);
    const [hasError, setHasError] = useState(false);
    const requestIdRef = useRef(0);

    const loadDetail = useCallback(async (invoiceId: string) => {
        const requestId = ++requestIdRef.current;
        setLoading(true);
        setHasError(false);
        try {
            const data = await invoicesService.getById(invoiceId);
            if (requestIdRef.current !== requestId) {
                return;
            }
            setDetail(data);
        } catch (err) {
            if (requestIdRef.current !== requestId) {
                return;
            }
            console.error('Invoice detail fetch error:', err);
            setHasError(true);
            toast.error('Fatura detayı yüklenemedi');
        } finally {
            if (requestIdRef.current === requestId) {
                setLoading(false);
            }
        }
    }, []);

    const invoiceId = invoice?.id;

    useEffect(() => {
        if (!isOpen || !invoiceId) {
            requestIdRef.current += 1;
            setDetail(null);
            setLoading(false);
            setHasError(false);
            return;
        }
        setDetail(null);
        void loadDetail(invoiceId);
        return () => {
            requestIdRef.current += 1;
        };
    }, [isOpen, invoiceId, loadDetail]);

    const statusInfo = detail
        ? INVOICE_STATUS_MAP[detail.status] || {
              label: detail.status,
              variant: 'neutral' as const,
          }
        : invoice
          ? INVOICE_STATUS_MAP[invoice.status] || {
                label: invoice.status,
                variant: 'neutral' as const,
            }
          : null;

    const modalFooter = (
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3">
            <Button
                type="button"
                variant="secondary"
                onClick={onClose}
                className="w-full sm:w-auto sm:px-6"
            >
                Kapat
            </Button>
            {invoice && (
                <Button
                    type="button"
                    variant="primary"
                    onClick={() => onDownload(invoice)}
                    disabled={isDownloading}
                    icon={
                        isDownloading ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                            <Download className="h-4 w-4" />
                        )
                    }
                    className="w-full sm:w-auto sm:px-6"
                >
                    PDF İndir
                </Button>
            )}
        </div>
    );

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={
                invoice
                    ? `Fatura Detayı — ${detail?.invoiceNumber ?? invoice.invoiceNumber}`
                    : 'Fatura Detayı'
            }
            description="Fatura başlık bilgileri, kalemler ve toplam özet."
            size="xl"
            footer={modalFooter}
        >
            {loading && !detail ? (
                <div className="flex flex-col items-center justify-center py-14 gap-3">
                    <Loader2 className="w-7 h-7 animate-spin text-zinc-900" />
                    <p className="text-sm font-medium text-zinc-500">Fatura detayı yükleniyor...</p>
                </div>
            ) : hasError && !detail ? (
                <div className="flex flex-col items-center justify-center py-12 gap-3 text-center">
                    <div className="p-3 rounded-full bg-red-50 text-red-600">
                        <AlertCircle className="w-6 h-6" />
                    </div>
                    <p className="text-sm font-semibold text-zinc-900">Fatura detayı yüklenemedi</p>
                    {invoice && (
                        <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => void loadDetail(invoice.id)}
                            icon={<RefreshCcw className="w-4 h-4" />}
                        >
                            Tekrar Dene
                        </Button>
                    )}
                </div>
            ) : detail ? (
                <div className="space-y-6">
                    {/* Header Info */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-zinc-50 rounded-2xl border border-zinc-200/70">
                        <div className="space-y-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-zinc-900 bg-white px-2.5 py-1 rounded-md border border-zinc-200/80">
                                    <Hash className="w-3.5 h-3.5 text-zinc-400" />
                                    {detail.invoiceNumber}
                                </span>
                                {statusInfo && (
                                    <Badge variant={statusInfo.variant} dot>
                                        {statusInfo.label}
                                    </Badge>
                                )}
                            </div>
                            <div className="flex items-center gap-2 text-xs sm:text-sm text-zinc-600">
                                <Calendar className="w-4 h-4 text-zinc-400 shrink-0" />
                                <span>Fatura Tarihi: {formatInvoiceDate(detail.issueDate)}</span>
                            </div>
                            {detail.orderNumber && (
                                <div className="flex items-center gap-2 text-xs sm:text-sm text-zinc-600">
                                    <FileText className="w-4 h-4 text-zinc-400 shrink-0" />
                                    <span>
                                        Sipariş No:{' '}
                                        <span className="font-mono font-semibold text-zinc-800">
                                            {detail.orderNumber}
                                        </span>
                                    </span>
                                </div>
                            )}
                        </div>

                        <div className="space-y-2 sm:border-l sm:border-zinc-200/80 sm:pl-4">
                            <div className="flex items-start gap-2">
                                <User className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
                                <div className="min-w-0">
                                    <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
                                        Müşteri / Cari
                                    </p>
                                    <p className="text-sm font-bold text-zinc-900 break-words">
                                        {detail.customerName}
                                    </p>
                                </div>
                            </div>
                            {detail.customerPhone && (
                                <div className="flex items-center gap-2 text-xs text-zinc-600">
                                    <Phone className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                                    <span>{detail.customerPhone}</span>
                                </div>
                            )}
                            {(detail.taxOffice || detail.taxId) && (
                                <div className="flex items-start gap-2 text-xs text-zinc-600">
                                    <Building2 className="w-3.5 h-3.5 text-zinc-400 shrink-0 mt-0.5" />
                                    <div className="space-y-0.5">
                                        {detail.taxOffice && <p>Vergi Dairesi: {detail.taxOffice}</p>}
                                        {detail.taxId && <p>VKN / TCKN: {detail.taxId}</p>}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Invoice Lines */}
                    <div className="space-y-2.5">
                        <h4 className="text-sm font-bold text-zinc-900">Fatura Kalemleri</h4>
                        {detail.lines.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50/50 py-8 px-4 text-center">
                                <p className="text-sm text-zinc-500">
                                    Bu faturaya ait satır kalemi bulunmuyor.
                                </p>
                            </div>
                        ) : (
                            <div className="overflow-x-auto rounded-xl border border-zinc-200/80">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="bg-zinc-50 border-b border-zinc-200/80 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                                            <th className="py-2.5 px-3 sm:px-4">Ürün / Hizmet</th>
                                            <th className="py-2.5 px-3 text-center">Miktar</th>
                                            <th className="py-2.5 px-3 text-right">Birim Fiyat</th>
                                            <th className="py-2.5 px-3 sm:px-4 text-right">Toplam</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-zinc-100 text-sm">
                                        {detail.lines.map((line, index) => {
                                            const isNegative = line.total < 0;
                                            const displayUnitPrice =
                                                isNegative && line.unitPrice > 0
                                                    ? -line.unitPrice
                                                    : line.unitPrice;
                                            return (
                                                <tr key={`${line.name}-${index}`} className="bg-white">
                                                    <td className="py-3 px-3 sm:px-4">
                                                        <p
                                                            className={
                                                                isNegative
                                                                    ? 'font-semibold text-emerald-600'
                                                                    : 'font-semibold text-zinc-900'
                                                            }
                                                        >
                                                            {line.name}
                                                        </p>
                                                        {(line.variant || line.taxRate !== undefined) && (
                                                            <p className="text-xs text-zinc-500 mt-0.5">
                                                                {[
                                                                    line.variant,
                                                                    line.taxRate !== undefined
                                                                        ? `KDV %${line.taxRate}`
                                                                        : null,
                                                                ]
                                                                    .filter(Boolean)
                                                                    .join(' • ')}
                                                            </p>
                                                        )}
                                                    </td>
                                                    <td className="py-3 px-3 text-center font-mono text-xs sm:text-sm font-semibold text-zinc-700 tabular-nums whitespace-nowrap">
                                                        {line.quantity}
                                                    </td>
                                                    <td
                                                        className={`py-3 px-3 text-right font-mono text-xs sm:text-sm tabular-nums whitespace-nowrap ${
                                                            isNegative
                                                                ? 'text-emerald-600'
                                                                : 'text-zinc-600'
                                                        }`}
                                                    >
                                                        {formatCurrency(displayUnitPrice)}
                                                    </td>
                                                    <td
                                                        className={`py-3 px-3 sm:px-4 text-right font-mono text-xs sm:text-sm font-bold tabular-nums whitespace-nowrap ${
                                                            isNegative
                                                                ? 'text-emerald-600'
                                                                : 'text-zinc-900'
                                                        }`}
                                                    >
                                                        {formatCurrency(line.total)}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>

                    {/* Totals */}
                    <div className="flex justify-end">
                        <div className="w-full sm:w-72 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-4 space-y-2.5">
                            <div className="flex items-center justify-between text-sm">
                                <span className="text-zinc-500 font-medium">Ara Toplam</span>
                                <span className="font-mono font-semibold text-zinc-800 tabular-nums">
                                    {formatCurrency(detail.subtotal)}
                                </span>
                            </div>
                            <div className="flex items-center justify-between text-sm">
                                <span className="text-zinc-500 font-medium">
                                    KDV ({detail.taxRate !== undefined ? `%${detail.taxRate}` : '-'})
                                </span>
                                <span className="font-mono font-semibold text-zinc-800 tabular-nums">
                                    {formatCurrency(detail.tax)}
                                </span>
                            </div>
                            <div className="flex items-center justify-between pt-2.5 border-t border-zinc-200 text-base">
                                <span className="font-bold text-zinc-900">Genel Toplam</span>
                                <span className="font-mono font-black text-zinc-900 tabular-nums">
                                    {formatCurrency(detail.total)}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            ) : null}
        </Modal>
    );
};
