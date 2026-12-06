import type { LegalDocument as LegalDocumentType } from "@/lib/legal";
import { LegalSection } from "./LegalSection";

interface LegalDocumentProps {
  document: LegalDocumentType;
  compact?: boolean;
}

export function LegalDocument({
  document,
  compact = false,
}: LegalDocumentProps) {
  return (
    <article className={compact ? "space-y-6" : "space-y-10"}>
      <div
        className={
          compact
            ? "space-y-6 divide-y divide-stone-100 [&>section]:pt-5 [&>section:first-child]:pt-0"
            : "space-y-10 divide-y divide-stone-200/70 [&>section]:pt-8 [&>section:first-child]:pt-0"
        }
      >
        {document.sections.map((section) => (
          <LegalSection key={section.id} section={section} compact={compact} />
        ))}
      </div>
    </article>
  );
}
