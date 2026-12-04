import api from '../../../lib/axios';

export interface Invoice {
    id: string;
    invoiceNumber: string;
    type: 'SALES' | 'PURCHASE';
    customerId?: string;
    customer?: {
        firstName: string;
        lastName: string;
        phone: string;
    };
    customerName?: string;
    orderId?: string;
    subtotal: number;
    tax: number;
    total: number;
    status: 'DRAFT' | 'ISSUED' | 'PAID' | 'CANCELLED';
    dueDate?: string;
    notes?: string;
    createdAt: string;
    updatedAt: string;
}

export interface InvoiceLineItem {
    name: string;
    variant?: string;
    quantity: number;
    unitPrice: number;
    taxRate?: number;
    total: number;
}

export interface InvoiceDetail {
    id: string;
    invoiceNumber: string;
    status: Invoice['status'];
    customerName: string;
    customerPhone?: string;
    customerEmail?: string;
    taxId?: string;
    taxOffice?: string;
    orderId?: string;
    orderNumber?: string;
    issueDate: string;
    createdAt: string;
    taxRate?: number;
    subtotal: number;
    tax: number;
    total: number;
    lines: InvoiceLineItem[];
}

interface RawManualInvoiceItem {
    productName?: string;
    quantity?: number | string;
    unitPrice?: number | string;
    taxRate?: number | string;
}

interface RawOrderInvoiceItem {
    quantity?: number | string;
    unitPrice?: number | string;
    total?: number | string;
    variant?: {
        size?: string | null;
        color?: string | null;
        product?: {
            name?: string | null;
        } | null;
    } | null;
}

interface RawInvoiceDetailResponse {
    id: string;
    invoiceNo?: string;
    invoiceNumber?: string;
    status: Invoice['status'];
    customerName?: string | null;
    taxId?: string | null;
    taxOffice?: string | null;
    orderId?: string | null;
    amount?: number | string;
    total?: number | string;
    taxAmount?: number | string;
    tax?: number | string;
    taxRate?: number | string;
    issueDate?: string;
    createdAt: string;
    items?: RawManualInvoiceItem[] | null;
    order?: {
        orderNumber?: string;
        customer?: {
            firstName?: string | null;
            lastName?: string | null;
            phone?: string | null;
            email?: string | null;
        } | null;
        items?: RawOrderInvoiceItem[] | null;
    } | null;
}

function deriveTaxRate(
    rawTaxRate: number | string | undefined,
    subtotal: number,
    tax: number,
    hasExplicitTax: boolean,
): number | undefined {
    if (rawTaxRate !== undefined && rawTaxRate !== null && rawTaxRate !== '') {
        const parsed = Number(rawTaxRate);
        if (Number.isFinite(parsed)) {
            return parsed;
        }
    }

    if (hasExplicitTax && subtotal > 0 && Number.isFinite(tax) && tax >= 0) {
        return Math.round((tax / subtotal) * 10000) / 100;
    }

    return undefined;
}

function normalizeInvoiceDetail(raw: RawInvoiceDetailResponse): InvoiceDetail {
    const total = Number(raw.amount ?? raw.total ?? 0);
    const hasExplicitTax = raw.taxAmount != null || raw.tax != null;
    const tax = Number(raw.taxAmount ?? raw.tax ?? 0);
    const subtotal = Math.max(0, total - tax);
    const taxRate = deriveTaxRate(raw.taxRate, subtotal, tax, hasExplicitTax);

    const customerFromOrder = raw.order?.customer
        ? `${raw.order.customer.firstName ?? ''} ${raw.order.customer.lastName ?? ''}`.trim()
        : '';

    const lines: InvoiceLineItem[] = [];
    if (Array.isArray(raw.items) && raw.items.length > 0) {
        for (const item of raw.items) {
            const quantity = Number(item.quantity ?? 1);
            const unitPrice = Number(item.unitPrice ?? 0);
            const itemTaxRate = item.taxRate !== undefined ? Number(item.taxRate) : undefined;
            lines.push({
                name: item.productName || 'Ürün',
                quantity,
                unitPrice,
                taxRate: itemTaxRate,
                total: quantity * unitPrice,
            });
        }
    } else if (Array.isArray(raw.order?.items) && raw.order.items.length > 0) {
        for (const item of raw.order.items) {
            const quantity = Number(item.quantity ?? 1);
            const unitPrice = Number(item.unitPrice ?? 0);
            const lineTotal =
                item.total !== undefined ? Number(item.total) : quantity * unitPrice;
            const variantParts = [item.variant?.color, item.variant?.size].filter(Boolean);
            lines.push({
                name: item.variant?.product?.name || 'Ürün',
                variant: variantParts.length > 0 ? variantParts.join(' / ') : undefined,
                quantity,
                unitPrice,
                total: lineTotal,
            });
        }
    }

    return {
        id: raw.id,
        invoiceNumber: raw.invoiceNo || raw.invoiceNumber || '-',
        status: raw.status,
        customerName: customerFromOrder || raw.customerName || 'Müşteri belirtilmemiş',
        customerPhone: raw.order?.customer?.phone ?? undefined,
        customerEmail: raw.order?.customer?.email ?? undefined,
        taxId: raw.taxId ?? undefined,
        taxOffice: raw.taxOffice ?? undefined,
        orderId: raw.orderId ?? undefined,
        orderNumber: raw.order?.orderNumber ?? undefined,
        issueDate: raw.issueDate || raw.createdAt,
        createdAt: raw.createdAt,
        taxRate,
        subtotal,
        tax,
        total,
        lines,
    };
}

export interface CreateInvoicePayload {
    orderId?: string;
    type?: 'SALES' | 'PURCHASE';
    customerName?: string;
    invoiceNumber?: string;
    taxId?: string;
    taxOffice?: string;
    notes?: string;
    status?: 'DRAFT' | 'ISSUED' | 'PAID' | 'CANCELLED';
    items?: Array<{
        productName: string;
        quantity: number;
        unitPrice: number;
        taxRate: number;
    }>;
}

export interface InvoiceQueryParams {
    page?: number;
    limit?: number;
    type?: 'SALES' | 'PURCHASE';
    status?: string;
    startDate?: string;
    endDate?: string;
}

export const invoicesService = {
    async getAll(params?: InvoiceQueryParams): Promise<Invoice[]> {
        const queryParams = new URLSearchParams();
        if (params?.page) queryParams.append('page', String(params.page));
        if (params?.limit) queryParams.append('limit', String(params.limit));
        if (params?.type) queryParams.append('type', params.type);
        if (params?.status) queryParams.append('status', params.status);

        const response = await api.get(`/invoices?${queryParams}`);
        return response.data.data;
    },

    async getById(id: string): Promise<InvoiceDetail> {
        const response = await api.get(`/invoices/${id}`);
        const raw = (response.data?.data ?? response.data) as RawInvoiceDetailResponse;
        return normalizeInvoiceDetail(raw);
    },

    async downloadPdf(id: string): Promise<Blob> {
        const response = await api.get(`/invoices/${id}/pdf`, {
            responseType: 'blob'
        });
        return response.data;
    },

    async markAsPaid(id: string): Promise<Invoice> {
        const response = await api.patch(`/invoices/${id}`, { status: 'PAID' });
        return response.data.data;
    },

    async create(data: CreateInvoicePayload): Promise<Invoice> {
        const response = await api.post('/invoices', data);
        return response.data.data;
    },

    async cancel(id: string): Promise<Invoice> {
        const response = await api.patch(`/invoices/${id}`, { status: 'CANCELLED' });
        return response.data.data;
    }
};

// Helper function to trigger PDF download
export const downloadInvoicePdf = async (invoiceId: string, invoiceNumber: string) => {
    try {
        const blob = await invoicesService.downloadPdf(invoiceId);
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${invoiceNumber}.pdf`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(url);
    } catch (error) {
        console.error('PDF download error:', error);
        throw error;
    }
};
