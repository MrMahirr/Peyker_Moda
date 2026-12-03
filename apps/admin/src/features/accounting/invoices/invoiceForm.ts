import * as z from 'zod';

export const invoiceItemSchema = z.object({
    productName: z.string().min(1, 'Ürün adı zorunludur'),
    quantity: z.number().min(1, 'En az 1 olmalı'),
    unitPrice: z.number().min(0, 'Geçersiz fiyat'),
    taxRate: z.number().min(0, 'Geçersiz KDV').max(100, 'KDV en fazla %100 olabilir'),
});

export const invoiceSchema = z.object({
    type: z.enum(['SALES', 'PURCHASE']),
    customerName: z.string().min(1, 'Müşteri/Cari adı zorunludur'),
    invoiceNumber: z.string().min(1, 'Fatura numarası zorunludur'),
    items: z.array(invoiceItemSchema).min(1, 'En az bir kalem eklemelisiniz'),
    notes: z.string().optional(),
    status: z.enum(['DRAFT', 'ISSUED']),
});

export type InvoiceFormValues = z.infer<typeof invoiceSchema>;

export interface InvoiceTotals {
    subtotal: number;
    tax: number;
    total: number;
}

export type InvoiceItemInput = Partial<InvoiceFormValues['items'][number]>;

const toSafeNumber = (value: unknown): number => {
    const num = Number(value);
    return Number.isFinite(num) ? num : 0;
};

export const calculateInvoiceLineTotal = (item?: InvoiceItemInput): number => {
    const quantity = toSafeNumber(item?.quantity);
    const unitPrice = toSafeNumber(item?.unitPrice);
    const taxRate = toSafeNumber(item?.taxRate);
    return Number((quantity * unitPrice * (1 + taxRate / 100)).toFixed(2));
};

export const calculateInvoiceTotals = (
    items?: readonly (InvoiceItemInput | undefined)[],
): InvoiceTotals => {
    if (!items || items.length === 0) {
        return { subtotal: 0, tax: 0, total: 0 };
    }

    let rawSubtotal = 0;
    let rawTax = 0;

    for (const item of items) {
        const quantity = toSafeNumber(item?.quantity);
        const unitPrice = toSafeNumber(item?.unitPrice);
        const taxRate = toSafeNumber(item?.taxRate);
        const lineSubtotal = quantity * unitPrice;
        rawSubtotal += lineSubtotal;
        rawTax += lineSubtotal * (taxRate / 100);
    }

    const subtotal = Number(rawSubtotal.toFixed(2));
    const tax = Number(rawTax.toFixed(2));

    return {
        subtotal,
        tax,
        total: Number((subtotal + tax).toFixed(2)),
    };
};

export const INVOICE_STATUS_OPTIONS = [
    { value: 'ISSUED', label: 'Kesildi' },
    { value: 'DRAFT', label: 'Taslak' },
];
