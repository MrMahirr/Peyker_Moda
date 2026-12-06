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
    taxAmount?: number;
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
    taxRate?: number | string | null;
    taxAmount?: number | string | null;
    total?: number | string | null;
}

interface RawOrderInvoiceItem {
    quantity?: number | string;
    unitPrice?: number | string;
    total?: number | string | null;
    taxRate?: number | string | null;
    taxAmount?: number | string | null;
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

function parseFiniteNumber(value: number | string | null | undefined): number | undefined {
    if (value === undefined || value === null || value === '') {
        return undefined;
    }
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
}

function normalizeLabel(value?: string | null): string {
    return (value ?? '').trim().toLocaleLowerCase('tr-TR');
}

function isSameMoney(a: number, b: number): boolean {
    return Math.abs(a - b) < 0.005;
}

function isExtraInvoiceLine(item: InvoiceLineItem): boolean {
    if (item.total < 0 || item.unitPrice < 0) {
        return true;
    }
    const normalized = normalizeLabel(item.name);
    return (
        normalized === 'kargo bedeli' ||
        normalized === 'indirim' ||
        normalized.startsWith('indirim ')
    );
}

function mapRawInvoiceItem(item: RawManualInvoiceItem): InvoiceLineItem {
    const quantity = parseFiniteNumber(item.quantity) ?? 1;
    const unitPrice = parseFiniteNumber(item.unitPrice) ?? 0;
    const explicitTotal = parseFiniteNumber(item.total);
    const total = explicitTotal ?? quantity * unitPrice;
    const taxRate = parseFiniteNumber(item.taxRate);
    const taxAmount = parseFiniteNumber(item.taxAmount);

    return {
        name: item.productName || 'Ürün',
        quantity,
        unitPrice,
        taxRate,
        taxAmount,
        total,
    };
}

function buildOrderInvoiceLines(
    orderItems: RawOrderInvoiceItem[],
    rawItems?: RawManualInvoiceItem[] | null,
): InvoiceLineItem[] {
    const orderLines: InvoiceLineItem[] = orderItems.map((item) => {
        const quantity = parseFiniteNumber(item.quantity) ?? 1;
        const unitPrice = parseFiniteNumber(item.unitPrice) ?? 0;
        const explicitTotal = parseFiniteNumber(item.total);
        const lineTotal = explicitTotal ?? quantity * unitPrice;
        const taxRate = parseFiniteNumber(item.taxRate);
        const taxAmount = parseFiniteNumber(item.taxAmount);
        const variantParts = [item.variant?.color, item.variant?.size].filter(Boolean);

        return {
            name: item.variant?.product?.name || 'Ürün',
            variant: variantParts.length > 0 ? variantParts.join(' / ') : undefined,
            quantity,
            unitPrice,
            taxRate,
            taxAmount,
            total: lineTotal,
        };
    });

    if (!Array.isArray(rawItems) || rawItems.length === 0) {
        return orderLines;
    }

    const mappedRawItems = rawItems.map(mapRawInvoiceItem);
    const matchedRawIndices = new Set<number>();
    const matchedOrderIndices = new Set<number>();

    const consumeMatchingRawItem = (
        orderLine: InvoiceLineItem,
        orderIdx: number,
        matchName: boolean,
    ) => {
        const matchIdx = mappedRawItems.findIndex(
            (rawLine, rawIdx) =>
                !matchedRawIndices.has(rawIdx) &&
                !isExtraInvoiceLine(rawLine) &&
                (!matchName || normalizeLabel(rawLine.name) === normalizeLabel(orderLine.name)) &&
                rawLine.quantity === orderLine.quantity &&
                isSameMoney(rawLine.unitPrice, orderLine.unitPrice) &&
                isSameMoney(rawLine.total, orderLine.total),
        );
        if (matchIdx !== -1) {
            matchedRawIndices.add(matchIdx);
            matchedOrderIndices.add(orderIdx);
            const matchedRaw = mappedRawItems[matchIdx];
            if (matchedRaw.taxRate !== undefined) {
                orderLine.taxRate = matchedRaw.taxRate;
            }
            if (matchedRaw.taxAmount !== undefined) {
                orderLine.taxAmount = matchedRaw.taxAmount;
            }
        }
    };

    orderLines.forEach((orderLine, orderIdx) => consumeMatchingRawItem(orderLine, orderIdx, true));
    orderLines.forEach((orderLine, orderIdx) => {
        if (!matchedOrderIndices.has(orderIdx)) {
            consumeMatchingRawItem(orderLine, orderIdx, false);
        }
    });

    const extraLines = mappedRawItems.filter((_, rawIdx) => !matchedRawIndices.has(rawIdx));
    return [...orderLines, ...extraLines];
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

    const hasOrderItems = Array.isArray(raw.order?.items) && raw.order.items.length > 0;
    const lines: InvoiceLineItem[] = hasOrderItems
        ? buildOrderInvoiceLines(raw.order!.items!, raw.items)
        : Array.isArray(raw.items) && raw.items.length > 0
          ? raw.items.map(mapRawInvoiceItem)
          : [];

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
