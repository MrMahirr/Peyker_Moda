import { useMemo } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { CheckCircle, Download, Eye, Loader2, Trash2 } from 'lucide-react';
import { DataGrid } from '@/components/shared/DataGrid';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/utils/formatters';
import type { Invoice } from '../services/invoices.service';
import { INVOICE_STATUS_MAP, formatInvoiceDate } from './invoiceConstants';
import { InvoiceMobileCard } from './InvoiceMobileCard';

interface InvoiceTableProps {
    data: Invoice[];
    downloadingId: string | null;
    onView: (invoice: Invoice) => void;
    onDownload: (invoice: Invoice) => void;
    onMarkPaid: (id: string) => void;
    onDelete: (id: string) => void;
}

export const InvoiceTable = ({
    data,
    downloadingId,
    onView,
    onDownload,
    onMarkPaid,
    onDelete,
}: InvoiceTableProps) => {
    const columns = useMemo<ColumnDef<Invoice>[]>(
        () => [
            {
                header: 'Fatura No',
                accessorKey: 'invoiceNumber',
                cell: ({ row }) => (
                    <span className="font-mono text-xs font-bold text-zinc-900 bg-zinc-100 px-2 py-1 rounded-md border border-zinc-200/70 whitespace-nowrap">
                        {row.original.invoiceNumber}
                    </span>
                ),
            },
            {
                header: 'Tarih',
                accessorKey: 'createdAt',
                meta: { hideBelow: 'md' },
                cell: ({ row }) => (
                    <span className="text-zinc-500 text-xs font-medium whitespace-nowrap">
                        {formatInvoiceDate(row.original.createdAt)}
                    </span>
                ),
            },
            {
                header: 'Müşteri / Cari',
                accessorKey: 'customerName',
                cell: ({ row }) => {
                    const { customer, customerName } = row.original;
                    return customer || customerName ? (
                        <div className="flex flex-col">
                            <span className="font-semibold text-sm text-zinc-900">
                                {customer
                                    ? `${customer.firstName} ${customer.lastName}`
                                    : customerName}
                            </span>
                            {customer?.phone && (
                                <span className="text-xs font-medium text-zinc-500">
                                    {customer.phone}
                                </span>
                            )}
                        </div>
                    ) : (
                        <span className="text-zinc-400 font-medium">-</span>
                    );
                },
            },
            {
                header: 'Tutar',
                accessorKey: 'total',
                cell: ({ row }) => (
                    <span className="font-bold text-sm font-mono text-zinc-900 tabular-nums whitespace-nowrap">
                        {formatCurrency(row.original.total)}
                    </span>
                ),
            },
            {
                header: 'Durum',
                accessorKey: 'status',
                meta: { hideBelow: 'sm' },
                cell: ({ row }) => {
                    const statusInfo = INVOICE_STATUS_MAP[row.original.status] || {
                        label: row.original.status,
                        variant: 'neutral' as const,
                    };
                    return (
                        <Badge variant={statusInfo.variant} dot>
                            {statusInfo.label}
                        </Badge>
                    );
                },
            },
            {
                header: 'İşlemler',
                id: 'actions',
                enableSorting: false,
                cell: ({ row }) => {
                    const invoice = row.original;
                    return (
                        <div className="flex justify-end items-center gap-1">
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="text-zinc-500 hover:text-blue-600 hover:bg-blue-50"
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
                                className="text-zinc-500 hover:text-indigo-600 hover:bg-indigo-50"
                                onClick={() => onDownload(invoice)}
                                disabled={downloadingId === invoice.id}
                                title="PDF İndir"
                                aria-label="Faturayı PDF olarak indir"
                            >
                                {downloadingId === invoice.id ? (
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
                                    className="text-zinc-500 hover:text-emerald-600 hover:bg-emerald-50"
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
                                    className="text-zinc-500 hover:text-red-600 hover:bg-red-50"
                                    onClick={() => onDelete(invoice.id)}
                                    title="Faturayı Sil"
                                    aria-label="Faturayı sil veya iptal et"
                                >
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                            )}
                        </div>
                    );
                },
            },
        ],
        [downloadingId, onDelete, onDownload, onMarkPaid, onView],
    );

    return (
        <DataGrid
            data={data}
            columns={columns}
            renderMobileCard={(invoice) => (
                <InvoiceMobileCard
                    invoice={invoice}
                    isDownloading={downloadingId === invoice.id}
                    onView={onView}
                    onDownload={onDownload}
                    onMarkPaid={onMarkPaid}
                    onDelete={onDelete}
                />
            )}
        />
    );
};
