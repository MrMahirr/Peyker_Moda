import { SITE_URL } from "@/lib/site/siteConfig";

/**
 * Resolves a relative path or absolute URL into a canonical absolute URL
 * anchored at `SITE_URL`.
 */
export function toAbsoluteUrl(pathOrUrl: string): string {
  const trimmed = pathOrUrl.trim();
  if (!trimmed) {
    return SITE_URL;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith("//")) {
    return `https:${trimmed}`;
  }
  const normalizedPath = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return `${SITE_URL}${normalizedPath}`;
}

/**
 * Strips HTML tags and collapses consecutive whitespace into single spaces.
 */
export function stripHtmlAndNormalizeWhitespace(
  input: string | null | undefined,
): string {
  if (!input) {
    return "";
  }
  return input
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Produces a clean plain-text meta description capped at `maxLength`
 * characters (default 155), falling back when the source is empty.
 */
export function buildMetaDescription(
  rawText: string | null | undefined,
  fallback: string,
  maxLength = 155,
): string {
  const cleaned = stripHtmlAndNormalizeWhitespace(rawText);
  if (!cleaned) {
    return fallback;
  }
  if (cleaned.length <= maxLength) {
    return cleaned;
  }

  const sliced = cleaned.slice(0, maxLength - 1);
  const lastSpaceIndex = sliced.lastIndexOf(" ");
  const truncated =
    lastSpaceIndex > Math.floor(maxLength * 0.6)
      ? sliced.slice(0, lastSpaceIndex)
      : sliced;

  return `${truncated.trimEnd()}…`;
}
