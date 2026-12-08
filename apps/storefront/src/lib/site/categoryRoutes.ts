export function getCategoryHref(slug: string): string {
  const normalized = slug.trim().toLowerCase();
  if (normalized === "giyim") return "/giyim";
  if (normalized === "aksesuar") return "/aksesuar";
  return `/giyim?kategori=${encodeURIComponent(slug.trim())}`;
}

export function getCollectionHref(slug: string): string {
  return `/koleksiyonlar/${encodeURIComponent(slug.trim())}`;
}
