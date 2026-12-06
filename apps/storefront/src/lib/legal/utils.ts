import type { LegalDocument, LegalInline, LegalSlug } from "./types";

export function formatLegalVersionDate(version?: string | null): string {
  if (!version) return "";
  const trimmed = version.trim();
  if (!trimmed) return "";

  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    const [, year, month, day] = isoMatch;
    return `${day}.${month}.${year}`;
  }

  return trimmed;
}

export function formatDateTimeTr(isoDate?: string | null): string {
  if (!isoDate) return "";
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleString("tr-TR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function isSafeLegalHref(href: string): boolean {
  const trimmed = href.trim();
  if (!trimmed || trimmed.includes("\\")) return false;
  if (
    trimmed.startsWith("/") &&
    !trimmed.startsWith("//") &&
    !trimmed.startsWith("/\\")
  ) {
    return !/[\s<>"']/.test(trimmed);
  }
  if (/^mailto:[^\s<>"'\\]+$/i.test(trimmed)) {
    return true;
  }
  if (/^tel:[+\d]+$/i.test(trimmed)) {
    return true;
  }
  return false;
}

export function isInternalLegalHref(href: string): boolean {
  const trimmed = href.trim();
  return (
    !trimmed.includes("\\") &&
    trimmed.startsWith("/") &&
    !trimmed.startsWith("//") &&
    !trimmed.startsWith("/\\") &&
    !/[\s<>"']/.test(trimmed)
  );
}

export function legalInlinesToPlainText(inlines: LegalInline[]): string {
  return inlines
    .map((inline) => {
      switch (inline.type) {
        case "text":
        case "strong":
          return inline.value;
        case "link":
          return inline.label;
        case "placeholder":
          return `[${inline.label}]`;
      }
    })
    .join("");
}

export function buildFaqJsonLdFromDocument(
  document: LegalDocument,
): Record<string, unknown> | null {
  const entities: Array<Record<string, unknown>> = [];

  for (const section of document.sections) {
    for (const block of section.blocks) {
      if (block.type !== "faq") continue;
      for (const item of block.items) {
        const question = item.question.trim();
        const answerText = legalInlinesToPlainText(item.answer).trim();
        if (!question || !answerText) continue;

        entities.push({
          "@type": "Question",
          name: question,
          acceptedAnswer: {
            "@type": "Answer",
            text: answerText,
          },
        });
      }
    }
  }

  if (entities.length === 0) return null;

  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: entities,
  };
}

export function getLegalRoutePath(slug: LegalSlug): string {
  return `/${slug}`;
}
