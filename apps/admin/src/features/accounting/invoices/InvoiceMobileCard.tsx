import { CheckCircle, Download, Eye, Loader2, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/utils/formatters';
import type { Invoice } from '../services/invoices.service';
import { INVOICE_STATUS_MAP, formatInvoiceDate } from './invoiceConstants';

interface InvoiceMobileCardProps {
    invoice: Invoice;
    isDownloading: boolean;
    onView: (invoice: Invoice) => void;
    onDownload: (invoice: Invoice) => void;
    onMarkPaid: (id: string) => void;
    onDelete: (id: string) => void;
}

export const InvoiceMobileCard = ({
    invoice,
    isDownloading,
    onView,
    onDownload,
    onMarkPaid,
    onDelete,
}: InvoiceMobileCardProps) => {
    const statusInfo = INVOICE_STATUS_MAP[invoice.status] || {
        label: invoice.status,
        variant: 'neutral' as const,
    };

    const customerDisplay = invoice.customer
        ? `${invoice.customer.firstName} ${invoice.customer.lastName}`
        : invoice.customerName || 'Müşteri belirtilmemiş';

    return (
        <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-zinc-900 bg-zinc-100 px-2 py-0.5 rounded-md border border-zinc-200/70">
                            {invoice.invoiceNumber}
                        </span>
                        <Badge variant={statusInfo.variant} dot>
                            {statusInfo.label}
                        </Badge>
                    </div>
                    <p className="text-sm font-semibold text-zinc-900 truncate">
                        {customerDisplay}
                    </p>
                    {invoice.customer?.phone && (
                        <p className="text-xs text-zinc-500">{invoice.customer.phone}</p>
                    )}
                </div>

                <span className="font-mono text-base font-bold text-zinc-900 tabular-nums shrink-0">
                    {formatCurrency(invoice.total)}
                </span>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-zinc-100">
                <span className="text-xs font-medium text-zinc-500">
                    {formatInvoiceDate(invoice.createdAt)}
                </span>

                <div className="flex items-center gap-1 shrink-0">
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="min-h-11 min-w-11 text-zinc-500 hover:text-blue-600 hover:bg-blue-50"
                        onClick={() => onView(invoice)}
                        title="Detay Görüntüle"
                        aria-label="Fatura detayını görüntüle"
                    >
                        <Eye className="h-4 w-4" />
                    </Button>
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="min-h-11 min-w-11 text-zinc-500 hover:text-indigo-600 hover:bg-indigo-50"
                        onClick={() => onDownload(invoice)}
                        disabled={isDownloading}
                        title="PDF İndir"
                        aria-label="Faturayı PDF olarak indir"
                    >
                        {isDownloading ? (
                            <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                        ) : (
                            <Download className="h-4 w-4" />
                        )}
                    </Button>
                    {invoice.status === 'ISSUED' && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="min-h-11 min-w-11 text-zinc-500 hover:text-emerald-600 hover:bg-emerald-50"
                            onClick={() => onMarkPaid(invoice.id)}
                            title="Tahsil Edildi İşaretle"
                            aria-label="Faturayı tahsil edildi olarak işaretle"
                        >
                            <CheckCircle className="h-4 w-4" />
                        </Button>
                    )}
                    {invoice.status !== 'CANCELLED' && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="min-h-11 min-w-11 text-zinc-500 hover:text-red-600 hover:bg-red-50"
                            onClick={() => onDelete(invoice.id)}
                            title="Faturayı İptal Et"
                            aria-label="Faturayı sil veya iptal et"
                        >
                            <Trash2 className="h-4 w-4" />
                        </Button>
                    )}
                </div>
            </div>
        </div>
    );
};
