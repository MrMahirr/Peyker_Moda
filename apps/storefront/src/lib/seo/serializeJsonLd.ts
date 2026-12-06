/**
 * Serializes structured data safely for embedding inside a
 * `<script type="application/ld+json">` tag.
 *
 * Escapes `<`, `>`, `&`, and Unicode line/paragraph separators so user- or
 * API-sourced strings can never break out of the script element.
 */
export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
