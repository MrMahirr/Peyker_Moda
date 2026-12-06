import type { ReactNode } from "react";
import { getLegalDocument } from "@/lib/api/legalService";
import type { LegalSlug } from "@/lib/legal";
import { LegalDocument } from "./LegalDocument";
import { LegalPageLayout } from "./LegalPageLayout";
import { LegalUnavailableState } from "./LegalUnavailableState";

interface LegalDocumentPageViewProps {
  slug: LegalSlug;
  fallbackTitle: string;
  fallbackEyebrow?: string;
  fallbackDescription?: string;
  currentPath: string;
  showEffectiveDate?: boolean;
  showPrintButton?: boolean;
  showToc?: boolean;
  headerActions?: ReactNode;
  afterContent?: ReactNode;
}

export async function LegalDocumentPageView({
  slug,
  fallbackTitle,
  fallbackEyebrow = "Yasal Bilgilendirme",
  fallbackDescription,
  currentPath,
  showEffectiveDate = true,
  showPrintButton = true,
  showToc = true,
  headerActions,
  afterContent,
}: LegalDocumentPageViewProps) {
  const document = await getLegalDocument(slug);

  if (!document) {
    return (
      <LegalPageLayout
        title={fallbackTitle}
        subtitle={fallbackDescription}
        eyebrow={fallbackEyebrow}
        currentPath={currentPath}
        showEffectiveDate={false}
        showPrintButton={false}
        headerActions={headerActions}
      >
        <LegalUnavailableState />
      </LegalPageLayout>
    );
  }

  const tocItems = showToc
    ? document.sections.map((section) => ({
        id: section.id,
        title: section.title,
      }))
    : [];

  return (
    <LegalPageLayout
      title={document.title}
      subtitle={document.description}
      eyebrow={document.eyebrow || fallbackEyebrow}
      legalVersion={document.version}
      currentPath={currentPath}
      tocItems={tocItems}
      relatedSlugs={document.related}
      showEffectiveDate={showEffectiveDate}
      showPrintButton={showPrintButton}
      headerActions={headerActions}
    >
      <LegalDocument document={document} />
      {afterContent}
    </LegalPageLayout>
  );
}
