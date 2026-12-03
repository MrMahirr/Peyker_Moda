export const buildVariantName = (color?: string | null, size?: string | null, fallback = ''): string => {
    const c = (color ?? '').trim();
    const s = (size ?? '').trim();
    if (c && s) return `${c} / ${s}`;
    if (c) return c;
    if (s) return s;
    return fallback;
};

export const variantKey = (color?: string | null, size?: string | null): string =>
    `${(color ?? '').trim().toLocaleLowerCase('tr')}|${(size ?? '').trim().toLocaleLowerCase('tr')}`;
