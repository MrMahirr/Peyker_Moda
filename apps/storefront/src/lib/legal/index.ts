export {
  LEGAL_SLUGS,
  isLegalSlug,
} from "./types";
export type {
  LegalBlock,
  LegalCheckoutDocuments,
  LegalCheckoutPreviewPayload,
  LegalCheckoutPreviewResponse,
  LegalCheckoutPreviewShippingAddress,
  LegalDocument,
  LegalFaqItem,
  LegalInline,
  LegalSection,
  LegalSlug,
  OrderContractResponse,
} from "./types";
export {
  buildFaqJsonLdFromDocument,
  formatDateTimeTr,
  formatLegalVersionDate,
  getLegalRoutePath,
  isInternalLegalHref,
  isSafeLegalHref,
  legalInlinesToPlainText,
} from "./utils";
