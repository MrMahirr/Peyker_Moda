export interface OrderedMediaResult<T extends { id: string }> {
  ordered: T[];
  missingIds: string[];
}

/**
 * Veritabanından dönen medya kayıtlarını istenen `mediaIds` sırasına göre dizer.
 * - `mediaIds` sırasını korur.
 * - Tekrarlanan id'leri tekilleştirir (ilk geçen konum korunur).
 * - Veritabanında bulunamayan id'leri atlar ve `missingIds` içinde döndürür.
 */
export function orderMediaByIds<T extends { id: string }>(
  mediaIds: readonly string[],
  mediaRows: readonly T[],
): OrderedMediaResult<T> {
  if (mediaIds.length === 0) {
    return { ordered: [], missingIds: [] };
  }

  const mediaById = new Map<string, T>();
  for (const row of mediaRows) {
    mediaById.set(row.id, row);
  }

  const seen = new Set<string>();
  const ordered: T[] = [];
  const missingIds: string[] = [];

  for (const id of mediaIds) {
    if (seen.has(id)) {
      continue;
    }
    seen.add(id);

    const media = mediaById.get(id);
    if (media) {
      ordered.push(media);
    } else {
      missingIds.push(id);
    }
  }

  return { ordered, missingIds };
}
