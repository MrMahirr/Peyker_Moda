import type { CompanyInfoFields } from '../settings/company-info.service';

export const LEGAL_SLUGS = [
  'mesafeli-satis-sozlesmesi',
  'on-bilgilendirme-formu',
  'iade-ve-degisim',
  'teslimat-ve-kargo',
  'kvkk-aydinlatma-metni',
  'cerez-politikasi',
  'gizlilik-politikasi',
  'kullanim-kosullari',
  'hakkimizda',
  'sss',
] as const;

export type LegalSlug = (typeof LEGAL_SLUGS)[number];

const LEGAL_SLUG_SET: ReadonlySet<string> = new Set(LEGAL_SLUGS);

export function isLegalSlug(value: string): value is LegalSlug {
  return LEGAL_SLUG_SET.has(value);
}

export type LegalInline =
  | { type: 'text'; value: string }
  | { type: 'placeholder'; label: string }
  | { type: 'link'; label: string; href: string }
  | { type: 'strong'; value: string };

export type LegalBlock =
  | { type: 'paragraph'; content: LegalInline[] }
  | { type: 'list'; ordered: boolean; items: LegalInline[][] }
  | {
      type: 'table';
      caption?: string;
      rows: Array<{ label: string; value: LegalInline[] }>;
    }
  | {
      type: 'itemsTable';
      columns: string[];
      rows: string[][];
      footer: Array<{ label: string; value: string }>;
    }
  | { type: 'note'; content: LegalInline[] }
  | {
      type: 'faq';
      items: Array<{ question: string; answer: LegalInline[] }>;
    };

export interface LegalSection {
  id: string;
  title: string;
  blocks: LegalBlock[];
}

export interface LegalDocument {
  slug: LegalSlug;
  title: string;
  eyebrow?: string;
  description?: string;
  version: string;
  sections: LegalSection[];
  related: LegalSlug[];
}

export interface LegalCheckoutDocuments {
  preInformation: LegalDocument;
  distanceSales: LegalDocument;
}

export interface LegalShippingSummary {
  shippingCost: number;
  freeShippingThreshold: number;
}

export interface LegalContractOrderItem {
  name: string;
  variant?: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface LegalContractBuyerInput {
  fullName?: string;
  email?: string | null;
  phone?: string;
  address?: string;
  billingAddress?: string;
}

export interface LegalContractOrderContext {
  orderNumber?: string;
  acceptedAt?: string;
  version?: string;
  buyer: LegalContractBuyerInput;
  items: LegalContractOrderItem[];
  subtotal: number;
  discountAmount: number;
  shippingCost: number;
  totalAmount: number;
  taxAmount?: number;
  paymentMethod?: string;
  installment?: number;
  deliveryEstimate?: string;
}

export interface OrderContractSnapshotItem {
  name: string;
  variant: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface OrderContractSnapshotBuyer {
  fullName: string;
  email: string | null;
  phone: string;
  address: string;
  billingAddress: string;
}

export interface OrderContractVariables {
  orderNumber?: string;
  seller: CompanyInfoFields;
  buyer: OrderContractSnapshotBuyer;
  items: OrderContractSnapshotItem[];
  subtotal: number;
  discountAmount: number;
  shippingCost: number;
  totalAmount: number;
  taxAmount: number;
  paymentMethod: string;
  installment?: number;
  deliveryEstimate: string;
}

export interface FrozenOrderContractSnapshot {
  version: string;
  acceptedAt: string;
  variables: OrderContractVariables;
  documents: LegalCheckoutDocuments;
}

function isLegalDocumentShape(value: unknown): value is LegalDocument {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const doc = value as Record<string, unknown>;
  return (
    typeof doc.slug === 'string' &&
    isLegalSlug(doc.slug) &&
    typeof doc.title === 'string' &&
    typeof doc.version === 'string' &&
    Array.isArray(doc.sections) &&
    Array.isArray(doc.related)
  );
}

/**
 * Siparişin `contractSnapshot` JSON alanından dondurulmuş sözleşme belgelerini güvenli biçimde ayrıştırır.
 */
export function parseFrozenContractSnapshot(
  raw: unknown,
): FrozenOrderContractSnapshot | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const record = raw as Record<string, unknown>;
  if (
    typeof record.version !== 'string' ||
    !record.version.trim() ||
    typeof record.acceptedAt !== 'string' ||
    !record.acceptedAt.trim() ||
    !record.documents ||
    typeof record.documents !== 'object' ||
    Array.isArray(record.documents)
  ) {
    return null;
  }

  const docs = record.documents as Record<string, unknown>;
  if (
    !isLegalDocumentShape(docs.preInformation) ||
    !isLegalDocumentShape(docs.distanceSales)
  ) {
    return null;
  }

  return record as unknown as FrozenOrderContractSnapshot;
}

export function hasFrozenContractDocuments(raw: unknown): boolean {
  return parseFrozenContractSnapshot(raw) !== null;
}
