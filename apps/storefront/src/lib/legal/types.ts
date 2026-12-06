export const LEGAL_SLUGS = [
  "mesafeli-satis-sozlesmesi",
  "on-bilgilendirme-formu",
  "iade-ve-degisim",
  "teslimat-ve-kargo",
  "kvkk-aydinlatma-metni",
  "cerez-politikasi",
  "gizlilik-politikasi",
  "kullanim-kosullari",
  "hakkimizda",
  "sss",
] as const;

export type LegalSlug = (typeof LEGAL_SLUGS)[number];

const LEGAL_SLUG_SET: ReadonlySet<string> = new Set(LEGAL_SLUGS);

export function isLegalSlug(value: string): value is LegalSlug {
  return LEGAL_SLUG_SET.has(value);
}

export type LegalInline =
  | { type: "text"; value: string }
  | { type: "placeholder"; label: string }
  | { type: "link"; label: string; href: string }
  | { type: "strong"; value: string };

export interface LegalFaqItem {
  question: string;
  answer: LegalInline[];
}

export type LegalBlock =
  | { type: "paragraph"; content: LegalInline[] }
  | { type: "list"; ordered: boolean; items: LegalInline[][] }
  | {
      type: "table";
      caption?: string;
      rows: Array<{ label: string; value: LegalInline[] }>;
    }
  | {
      type: "itemsTable";
      columns: string[];
      rows: string[][];
      footer: Array<{ label: string; value: string }>;
    }
  | { type: "note"; content: LegalInline[] }
  | { type: "faq"; items: LegalFaqItem[] };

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

export interface LegalCheckoutPreviewShippingAddress {
  fullName?: string;
  phone?: string;
  email?: string;
  address?: string;
  city?: string;
  district?: string;
  postalCode?: string;
}

export interface LegalCheckoutPreviewPayload {
  items: Array<{ variantId: string; quantity: number }>;
  shippingAddress?: LegalCheckoutPreviewShippingAddress;
  paymentMethod?: "CASH" | "CREDIT_CARD" | "BANK_TRANSFER";
  couponCode?: string;
  installment?: number;
}

export interface LegalCheckoutPreviewResponse {
  version: string;
  documents: LegalCheckoutDocuments;
}

export interface OrderContractResponse {
  orderNumber: string;
  createdAt: string;
  version: string;
  acceptedAt: string;
  documents: LegalCheckoutDocuments;
}
